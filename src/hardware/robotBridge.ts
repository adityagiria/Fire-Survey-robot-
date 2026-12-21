import { encodeDrive, parseDeviceLine, type CommandFormat, type RobotTelemetry } from './protocol'
import type { RobotLink } from './robotSerial'

export const BRIDGE_URL = 'http://127.0.0.1:8765'
const BRIDGE_COMMAND = 'python3 tools/bt-bridge.py'

/**
 * Talks to a local Bluetooth bridge (tools/bt-bridge.py) over HTTP. The bridge holds the HC-05 RFCOMM
 * connection as a normal user, so no /dev/rfcomm device, root access or Web Serial is needed.
 */
export class RobotBridgeLink implements RobotLink {
  private events: EventSource | null = null
  private sequence = 0
  private closing = false

  constructor(private readonly format: CommandFormat = 'json') {}

  get connected() {
    return this.events !== null
  }

  async connect(_baudRate: number, onTelemetry: (sample: RobotTelemetry) => void, onClose: () => void) {
    let status: { device?: boolean }
    try {
      const response = await fetch(`${BRIDGE_URL}/status`, { cache: 'no-store' })
      if (!response.ok) throw new Error(`status ${response.status}`)
      status = await response.json()
    } catch {
      throw new Error(`The Bluetooth bridge is not running. Start it on this computer with: ${BRIDGE_COMMAND}`)
    }
    if (!status.device) throw new Error('The bridge is running but cannot reach the HC-05. Power the module, keep it in range and retry.')

    const events = new EventSource(`${BRIDGE_URL}/events`)
    await new Promise<void>((resolve, reject) => {
      events.onopen = () => resolve()
      events.onerror = () => reject(new Error('Could not open the bridge event stream.'))
    }).catch(error => { events.close(); throw error })

    this.events = events
    this.closing = false
    const lose = () => {
      if (this.closing || this.events !== events) return
      events.close()
      this.events = null
      onClose()
    }
    events.onerror = lose
    events.addEventListener('status', event => { if ((event as MessageEvent<string>).data === 'disconnected') lose() })
    events.onmessage = event => {
      const sample = parseDeviceLine(String(event.data))
      if (sample) onTelemetry(sample)
    }
  }

  async sendDrive(leftPct: number, rightPct: number, enabled = true) {
    if (!this.events) throw new Error('Robot bridge link is closed.')
    const line = encodeDrive(this.format, leftPct, rightPct, enabled, ++this.sequence)
    const response = await fetch(`${BRIDGE_URL}/write`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: line })
    if (!response.ok) throw new Error(`Bridge write failed (${response.status}).`)
  }

  async disconnect() {
    if (!this.events) return
    this.closing = true
    try {
      await this.sendDrive(0, 0, false)
    } catch {
      // A disappearing Bluetooth link cannot receive the stop command.
    }
    this.events?.close()
    this.events = null
  }
}
