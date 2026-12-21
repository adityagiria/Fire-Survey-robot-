import { encodeDrive, parseDeviceLine, type CommandFormat, type RobotTelemetry } from './protocol'

/** What the dashboard needs from a robot link, whether it is Web Serial or the Bluetooth bridge. */
export interface RobotLink {
  readonly connected: boolean
  connect(baudRate: number, onTelemetry: (sample: RobotTelemetry) => void, onClose: () => void): Promise<void>
  sendDrive(leftPct: number, rightPct: number, enabled?: boolean): Promise<void>
  disconnect(): Promise<void>
}

type BrowserSerialPort = {
  readable: ReadableStream<Uint8Array> | null
  writable: WritableStream<Uint8Array> | null
  open(options: { baudRate: number }): Promise<void>
  close(): Promise<void>
}

type BrowserSerial = { requestPort(): Promise<BrowserSerialPort> }

declare global {
  interface Navigator {
    serial?: BrowserSerial
  }
}

export class RobotSerialLink implements RobotLink {
  private port: BrowserSerialPort | null = null
  private reader: ReadableStreamDefaultReader<Uint8Array> | null = null
  private writer: WritableStreamDefaultWriter<Uint8Array> | null = null
  private readTask: Promise<void> | null = null
  private writeQueue: Promise<void> = Promise.resolve()
  private sequence = 0
  private closing = false

  constructor(private readonly format: CommandFormat = 'json') {}

  get connected() {
    return this.port !== null
  }

  async connect(baudRate: number, onTelemetry: (sample: RobotTelemetry) => void, onClose: () => void) {
    if (!navigator.serial) throw new Error('Web Serial is unavailable. Use Chrome or Edge on localhost or HTTPS.')
    const port = await navigator.serial.requestPort()
    await port.open({ baudRate })
    if (!port.readable || !port.writable) {
      await port.close()
      throw new Error('The selected serial port is not readable and writable.')
    }

    this.port = port
    this.closing = false
    this.reader = port.readable.getReader()
    this.writer = port.writable.getWriter()
    this.readTask = this.readLines(onTelemetry, onClose)
  }

  sendDrive(leftPct: number, rightPct: number, enabled = true) {
    if (!this.writer) return Promise.reject(new Error('Robot serial link is closed.'))
    const line = encodeDrive(this.format, leftPct, rightPct, enabled, ++this.sequence)
    const writer = this.writer
    const write = this.writeQueue.then(() => writer.write(new TextEncoder().encode(line)))
    this.writeQueue = write.catch(() => undefined)
    return write
  }

  async disconnect() {
    const port = this.port
    if (!port) return
    this.closing = true
    try {
      await this.sendDrive(0, 0, false)
    } catch {
      // A disappearing Bluetooth link cannot receive the stop command.
    }
    try {
      await this.reader?.cancel()
    } catch {
      // The port may already have disconnected.
    }
    await this.readTask?.catch(() => undefined)
    try {
      this.writer?.releaseLock()
    } catch {
      // The writer is already released after a port failure.
    }
    this.writer = null
    this.reader = null
    this.port = null
    try {
      await port.close()
    } catch {
      // The port may already have disconnected.
    }
  }

  private async readLines(onTelemetry: (sample: RobotTelemetry) => void, onClose: () => void) {
    let buffer = ''
    try {
      while (this.reader) {
        const { value, done } = await this.reader.read()
        if (done) break
        buffer += new TextDecoder().decode(value, { stream: true })
        if (buffer.length > 16_384) buffer = buffer.slice(-4096)
        let newline = buffer.indexOf('\n')
        while (newline >= 0) {
          const line = buffer.slice(0, newline).trim()
          buffer = buffer.slice(newline + 1)
          const sample = parseDeviceLine(line)
          if (sample) onTelemetry(sample)
          newline = buffer.indexOf('\n')
        }
      }
    } finally {
      try {
        this.reader?.releaseLock()
      } catch {
        // A reader can be invalidated by a physical disconnect.
      }
      this.reader = null
      if (!this.closing) {
        this.port = null
        try {
          this.writer?.releaseLock()
        } catch {
          // The device has already gone away.
        }
        this.writer = null
        onClose()
      }
    }
  }
}
