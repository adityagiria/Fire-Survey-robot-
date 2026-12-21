import { useEffect, useRef, useState } from 'react'
import { RobotSerialLink, type RobotLink } from '../hardware/robotSerial'
import { BRIDGE_URL, RobotBridgeLink } from '../hardware/robotBridge'
import { detectPeople, loadPersonDetector, type PersonBox } from '../hardware/personDetector'
import { blackFraction, MIN_FRACTION } from '../hardware/blackHair'
import type { CommandFormat } from '../hardware/protocol'
import { ipWebcamStreamUrl } from '../hardware/ipWebcam'
import type { RobotTelemetry } from '../hardware/protocol'

type Drive = 'forward' | 'reverse' | 'left' | 'right'
type ScanPoint = { angle: number; distance: number; id: number }

const emptyMotion = { left: 0, right: 0 }
const CAMERA_KEY = 'fsr.ipwebcam.address'
const savedAddress = () => { try { return window.localStorage.getItem(CAMERA_KEY) ?? '' } catch { return '' } }
const display = (value: number | undefined, suffix: string, digits = 0) =>
  value === undefined ? '—' : `${value.toFixed(digits)}${suffix}`

export default function HardwareConsole({ onSimulation }: { onSimulation: () => void }) {
  const [, setLink] = useState<RobotLink | null>(null)
  const linkRef = useRef<RobotLink | null>(null)
  const [transport, setTransport] = useState<'bridge' | 'serial'>('bridge')
  const [commandFormat, setCommandFormat] = useState<CommandFormat>('letters')
  const [connected, setConnected] = useState(false)
  const [baudRate, setBaudRate] = useState(9600)
  const [serialStatus, setSerialStatus] = useState('No robot connected')
  const [error, setError] = useState('')
  const [telemetry, setTelemetry] = useState<RobotTelemetry | null>(null)
  const [receivedAt, setReceivedAt] = useState(0)
  const [clock, setClock] = useState(Date.now())
  const receivedAtRef = useRef(0)
  const [power, setPower] = useState(35)
  const [motion, setMotion] = useState(emptyMotion)
  const motionRef = useRef(emptyMotion)
  const [estop, setEstop] = useState(true)
  const estopRef = useRef(true)
  const [scan, setScan] = useState<ScanPoint[]>([])
  const scanId = useRef(0)

  const [cameraBase, setCameraBase] = useState(savedAddress)
  const [cameraWatching, setCameraWatching] = useState(false)
  const [cameraLoaded, setCameraLoaded] = useState(false)
  const [cameraError, setCameraError] = useState('')
  const [detectOn, setDetectOn] = useState(false)
  const [detectStatus, setDetectStatus] = useState('')
  const [people, setPeople] = useState<PersonBox[]>([])
  const [darkShare, setDarkShare] = useState<number | null>(null)
  const [hairError, setHairError] = useState('')
  const [frameSize, setFrameSize] = useState({ w: 4, h: 3 })
  const feedRef = useRef<HTMLDivElement>(null)

  receivedAtRef.current = receivedAt
  estopRef.current = estop
  motionRef.current = motion
  const telemetryFresh = connected && receivedAt > 0 && clock - receivedAt < 2500
  // Why the drive pad is locked, shown next to it so the operator knows what to do.
  const lockReason = !connected ? 'Connect the robot first.'
    : estop ? 'Driving is locked. Press the red RELEASE STOP button to enable the controls.'
      : !telemetryFresh ? 'Waiting for fresh data from the robot. The pad unlocks when readings arrive.'
        : ''
  const linkLabel = !connected ? 'DISCONNECTED' : telemetryFresh ? 'LIVE TELEMETRY' : 'WAITING FOR TELEMETRY'

  const sendStop = (enabled = false) => {
    motionRef.current = emptyMotion
    setMotion(emptyMotion)
    void linkRef.current?.sendDrive(0, 0, enabled).catch(() => setError('Command write failed. Check the Bluetooth serial link.'))
  }

  const handleTelemetry = (sample: RobotTelemetry) => {
    const now = Date.now()
    setTelemetry(sample)
    setReceivedAt(now)
    if (sample.distanceCm !== undefined && sample.servoDeg !== undefined) {
      setScan(previous => [...previous, { angle: sample.servoDeg!, distance: sample.distanceCm!, id: ++scanId.current }].slice(-220))
    }
  }

  const connect = async () => {
    setError('')
    setSerialStatus(transport === 'bridge' ? 'Connecting to the Bluetooth bridge…' : 'Choose the paired Bluetooth serial port…')
    const nextLink: RobotLink = transport === 'bridge' ? new RobotBridgeLink(commandFormat) : new RobotSerialLink(commandFormat)
    try {
      await nextLink.connect(baudRate, handleTelemetry, () => {
        linkRef.current = null
        setLink(null)
        setConnected(false)
        setSerialStatus('Robot disconnected')
        setError('The serial link closed. Drive output was stopped in the dashboard; confirm the Arduino watchdog also stopped the motors.')
        motionRef.current = emptyMotion
        setMotion(emptyMotion)
      })
      linkRef.current = nextLink
      setLink(nextLink)
      setConnected(true)
      setTelemetry(null)
      setReceivedAt(0)
      setSerialStatus(transport === 'bridge' ? 'Bridge connected · waiting for Arduino data' : 'Port open · waiting for Arduino telemetry')
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Could not open the serial port.'
      setSerialStatus('Connection failed')
      setError(message)
    }
  }

  const disconnect = async () => {
    const current = linkRef.current
    sendStop(false)
    linkRef.current = null
    setLink(null)
    setConnected(false)
    setSerialStatus('Disconnecting…')
    await current?.disconnect()
    setSerialStatus('No robot connected')
  }

  const setDrive = (direction: Drive | null) => {
    if (!direction) {
      sendStop(true)
      return
    }
    const now = Date.now()
    if (!linkRef.current || !receivedAtRef.current || now - receivedAtRef.current >= 2500 || estopRef.current) {
      setError('Drive is locked. Connect the Arduino, wait for fresh telemetry, and release the software stop.')
      return
    }
    const amount = power
    const next = direction === 'forward' ? { left: amount, right: amount }
      : direction === 'reverse' ? { left: -amount, right: -amount }
        : direction === 'left' ? { left: -amount, right: amount }
          : { left: amount, right: -amount }
    motionRef.current = next
    setMotion(next)
    void linkRef.current.sendDrive(next.left, next.right).catch(() => setError('Command write failed. Check the Bluetooth serial link.'))
  }

  const engageStop = () => {
    estopRef.current = true
    setEstop(true)
    sendStop(false)
    setSerialStatus('Software stop engaged')
  }

  const releaseStop = () => {
    estopRef.current = false
    setEstop(false)
    sendStop(true)
    setError('')
  }

  useEffect(() => {
    const timer = window.setInterval(() => {
      setClock(Date.now())
      const current = motionRef.current
      if (current.left === 0 && current.right === 0) return
      const fresh = receivedAtRef.current > 0 && Date.now() - receivedAtRef.current < 2500
      if (!fresh || estopRef.current || !linkRef.current) {
        motionRef.current = emptyMotion
        setMotion(emptyMotion)
        void linkRef.current?.sendDrive(0, 0, false).catch(() => undefined)
        setError('Drive command stopped because telemetry became stale or the link closed.')
        return
      }
      void linkRef.current.sendDrive(current.left, current.right).catch(() => setError('Command write failed.'))
    }, 180)
    const onBlur = () => {
      if (motionRef.current.left !== 0 || motionRef.current.right !== 0) sendStop(true)
    }
    window.addEventListener('blur', onBlur)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('blur', onBlur)
      void linkRef.current?.disconnect()
    }
  }, [])

  useEffect(() => {
    const commands: Record<string, Drive> = { w: 'forward', arrowup: 'forward', s: 'reverse', arrowdown: 'reverse', a: 'left', arrowleft: 'left', d: 'right', arrowright: 'right' }
    const down = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      // Text entry swallows keys, but the power slider must not: Space (stop) and WASD still work after using it.
      const onRange = target instanceof HTMLInputElement && target.type === 'range'
      if (target?.isContentEditable || (!onRange && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target?.tagName || ''))) return
      if (onRange && event.key.startsWith('Arrow')) return  // arrows adjust the slider
      const key = event.key.toLowerCase()
      if (key === ' ') {
        event.preventDefault()
        if (!event.repeat) engageStop()
        return
      }
      const direction = commands[key]
      if (!direction) return
      event.preventDefault()
      const fresh = receivedAtRef.current > 0 && Date.now() - receivedAtRef.current < 2500
      if (event.repeat || !fresh || estopRef.current || !linkRef.current) return
      const amount = power
      const next = direction === 'forward' ? { left: amount, right: amount }
        : direction === 'reverse' ? { left: -amount, right: -amount }
          : direction === 'left' ? { left: -amount, right: amount }
            : { left: amount, right: -amount }
      motionRef.current = next
      setMotion(next)
      void linkRef.current.sendDrive(next.left, next.right).catch(() => setError('Command write failed.'))
    }
    const up = (event: KeyboardEvent) => {
      if (commands[event.key.toLowerCase()]) sendStop(true)
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [power])

  const address = ipWebcamStreamUrl(cameraBase)
  const streamUrl = address.ok ? address.url : ''
  const mixedContent = streamUrl.startsWith('http://') && window.location.protocol === 'https:'

  // Person detection: grab IP Webcam snapshots through the local bridge (IP Webcam sends no CORS headers,
  // so the browser cannot read pixels from the stream itself) and run COCO-SSD on them.
  const cameraHost = streamUrl ? new URL(streamUrl).host : ''
  useEffect(() => {
    if (!detectOn || !cameraWatching || !cameraHost) { setPeople([]); return }
    let active = true
    const run = async () => {
      setDetectStatus('Loading the detection model (first time: a few MB)…')
      try {
        await loadPersonDetector()
      } catch {
        if (active) setDetectStatus('Could not load the detection model. Check the internet connection and try again.')
        return
      }
      while (active) {
        const started = Date.now()
        try {
          const response = await fetch(`${BRIDGE_URL}/snapshot?host=${encodeURIComponent(cameraHost)}`, { cache: 'no-store' })
          if (!response.ok) throw new Error(response.status === 400 ? 'Detection needs a private network camera address (192.168…).' : 'Bridge could not get a frame from the phone.')
          const frame = await createImageBitmap(await response.blob())
          const found = await detectPeople(frame)
          if (!active) { frame.close(); break }
          setFrameSize({ w: frame.width, h: frame.height })
          frame.close()
          setPeople(found)
          setDetectStatus(found.length ? `Human detected · ${found.length} · ${Math.round(Math.max(...found.map(p => p.score)) * 100)}%` : 'Watching for humans')
        } catch (cause) {
          if (!active) break
          setPeople([])
          setDetectStatus(cause instanceof TypeError ? 'Detection needs the Bluetooth bridge running (python3 tools/bt-bridge.py).' : cause instanceof Error ? cause.message : 'Detection failed.')
          await new Promise(resolve => setTimeout(resolve, 2000))
        }
        await new Promise(resolve => setTimeout(resolve, Math.max(0, 500 - (Date.now() - started))))
      }
    }
    void run()
    return () => { active = false }
  }, [detectOn, cameraWatching, cameraHost])

  // Hard-coded black-hair check: runs whenever the camera is connected, no model needed.
  useEffect(() => {
    if (!cameraWatching || !cameraHost) { setDarkShare(null); setHairError(''); return }
    let active = true
    const run = async () => {
      while (active) {
        try {
          const response = await fetch(`${BRIDGE_URL}/snapshot?host=${encodeURIComponent(cameraHost)}`, { cache: 'no-store' })
          if (!response.ok) throw new Error(response.status === 400 ? 'Needs a private network camera address (192.168… / 10.…).' : 'Bridge could not get a frame from the phone.')
          const frame = await createImageBitmap(await response.blob())
          const share = blackFraction(frame)
          frame.close()
          if (!active) break
          setDarkShare(share)
          setHairError('')
        } catch (cause) {
          if (!active) break
          setDarkShare(null)
          setHairError(cause instanceof TypeError ? 'Start the bridge: python3 tools/bt-bridge.py' : cause instanceof Error ? cause.message : 'Check failed.')
        }
        await new Promise(resolve => setTimeout(resolve, 400))
      }
    }
    void run()
    return () => { active = false }
  }, [cameraWatching, cameraHost])
  const blackHair = cameraWatching && darkShare !== null && darkShare >= MIN_FRACTION

  const humanDetected = detectOn && cameraWatching && people.length > 0
  // Where the frame sits inside the feed box (object-fit: contain), so boxes line up with the picture.
  const box = (() => {
    const el = feedRef.current
    const W = el?.clientWidth || 1, H = el?.clientHeight || 1
    const scale = Math.min(W / frameSize.w, H / frameSize.h)
    return { W, H, w: frameSize.w * scale, h: frameSize.h * scale }
  })()

  const toggleCamera = () => {
    if (cameraWatching) { setCameraWatching(false); setCameraLoaded(false); setCameraError(''); return }
    if (!address.ok) { setCameraError(address.error); return }
    try { window.localStorage.setItem(CAMERA_KEY, cameraBase.trim()) } catch { /* storage unavailable */ }
    setCameraLoaded(false)
    setCameraError('')
    setCameraWatching(true)
  }

  return <main className="main hardware-main">
    <header className="topbar hardware-topbar">
      <div className="crumb">FIRE RECONNAISSANCE AND SURVEY ROVER <span>/</span><b>ROBOT CONTROL</b></div>
      <div className="top-right">{blackHair && <span className="hair-alert" role="status"><i />BLACK HAIR</span>}{humanDetected && <span className="human-alert" role="status"><i />HUMAN DETECTED</span>}<span className={`hardware-live ${telemetryFresh ? 'is-live' : ''}`}><i />{linkLabel}</span></div>
    </header>
    <div className="hardware-content">
      <div className="hardware-title">
        <div><span className="eyebrow">HARDWARE MODE</span><h1>Robot control</h1><p>Arduino drive and sensors · IP Webcam phone camera stream</p></div>
        <button className="secondary-btn" onClick={onSimulation}>Return to simulation</button>
      </div>

      <section className="panel connection-panel">
        <div className="connection-copy"><span className={`connection-indicator ${telemetryFresh ? 'is-live' : connected ? 'is-waiting' : ''}`} /><div><h2>Arduino Bluetooth serial</h2><p>{connected && telemetryFresh ? 'Connected · receiving live data from the robot' : serialStatus}</p></div></div>
        <div className="connection-actions">
          <label className="baud-select">Link <select value={transport} disabled={connected} onChange={event => setTransport(event.target.value as 'bridge' | 'serial')}><option value="bridge">Bluetooth bridge</option><option value="serial">Serial port</option></select></label>
          <label className="baud-select">Commands <select value={commandFormat} disabled={connected} onChange={event => setCommandFormat(event.target.value as CommandFormat)}><option value="letters">Letters F B L R</option><option value="json">JSON (rover.ino)</option></select></label>
          {transport === 'serial' && <label className="baud-select">Baud <select value={baudRate} disabled={connected} onChange={event => setBaudRate(Number(event.target.value))}><option value={9600}>9600</option><option value={19200}>19200</option><option value={38400}>38400</option><option value={57600}>57600</option><option value={115200}>115200</option></select></label>}
          {connected ? <button className="secondary-btn" onClick={() => void disconnect()}>Disconnect</button> : <button className="primary-btn" onClick={() => void connect()}>Connect robot</button>}
        </div>
        {error && <p className="hardware-error" role="status">{error}</p>}
        <p className="hardware-hint">{transport === 'bridge' ? 'Pair the HC-05 in your computer settings once, then run python3 tools/bt-bridge.py in the project folder. The bridge keeps the Bluetooth link; no root access or Web Serial needed.' : 'Pair the Bluetooth module in your computer settings first. The browser connects to its serial port (on Linux this needs /dev/rfcomm0); BLE GATT modules need a different adapter.'}</p>
      </section>

      <section className="hardware-grid">
        <div className="panel hardware-camera-panel">
          <div className="panel-head compact"><div><h2>Phone camera</h2><span className="panel-subtitle">Live view from the IP Webcam app</span></div><span className={`camera-state ${cameraWatching && cameraLoaded ? 'is-live' : ''}`}><i />{cameraWatching ? cameraLoaded ? 'LIVE' : 'CONNECTING' : 'NOT CONNECTED'}</span></div>
          <div className="camera-config"><label htmlFor="camera-address">Phone address</label><input id="camera-address" inputMode="url" autoComplete="off" spellCheck={false} placeholder="192.168.1.20:8080" value={cameraBase} disabled={cameraWatching} onChange={event => { setCameraBase(event.target.value); setCameraLoaded(false); setCameraError('') }} onKeyDown={event => { if (event.key === 'Enter') toggleCamera() }} /><button className="secondary-btn" onClick={toggleCamera}>{cameraWatching ? 'Stop camera' : 'Connect camera'}</button></div>
          <div className={`hardware-feed ${humanDetected ? 'human-detected' : ''}`} ref={feedRef}>
            {cameraWatching && streamUrl && <img src={streamUrl} alt="IP Webcam live stream" onLoad={() => { setCameraLoaded(true); setCameraError('') }} onError={() => { setCameraLoaded(false); setCameraError(mixedContent ? 'Blocked by the browser: this https page cannot load the phone’s http:// stream. Allow insecure content for this site (lock icon → Site settings → Insecure content → Allow), then reconnect.' : 'Cannot reach the stream. In IP Webcam press “Start server”, keep the phone and computer on the same Wi-Fi, and check the address.') }} />}
            {!cameraLoaded && <div className="hardware-feed-empty"><span className="camera-reticle">+</span><b>{cameraWatching ? 'Waiting for camera stream' : 'Camera preview'}</b><small>{cameraError || (cameraWatching ? streamUrl : 'Start IP Webcam on the phone, then enter the address it shows')}</small></div>}
            {humanDetected && cameraLoaded && people.map((p, n) => <span key={n} className="human-box" style={{ left: (box.W - box.w) / 2 + p.x * box.w, top: (box.H - box.h) / 2 + p.y * box.h, width: p.w * box.w, height: p.h * box.h }}><b>{Math.round(p.score * 100)}%</b></span>)}
            {humanDetected && <span className="human-badge">HUMAN DETECTED{people.length > 1 ? ` · ${people.length}` : ''}</span>}
          </div>
          <div className="detection-summary hair-row"><span className={`hair-light ${blackHair ? 'on' : ''}`} aria-label={blackHair ? 'Black hair detected' : 'No black hair'} /><b>{blackHair ? 'BLACK HAIR DETECTED' : 'Black hair'}</b><span>{!cameraWatching ? 'Connect the camera' : hairError || (darkShare === null ? 'Checking…' : `${Math.round(darkShare * 100)}% of the frame is black (green at ${Math.round(MIN_FRACTION * 100)}%)`)}</span></div>
          <div className="detection-summary"><label className="detect-toggle"><input type="checkbox" checked={detectOn} onChange={event => setDetectOn(event.target.checked)} /> Detect humans</label>{detectOn && <span className={humanDetected ? 'human-text' : ''}>{cameraWatching ? detectStatus : 'Connect the camera to start detection'}</span>}</div>
          <div className="detection-summary"><span className={mixedContent ? 'camera-error' : ''}>{mixedContent ? 'Opened over https: the browser blocks the phone’s http:// stream unless you allow insecure content for this site (lock icon → Site settings → Insecure content → Allow), or open the dashboard from http://localhost:5173.' : cameraWatching && streamUrl ? `Streaming from ${streamUrl}` : 'Same Wi-Fi as the computer · IP Webcam → Start server · login off'}</span></div>
        </div>

        <div className="panel hardware-map-panel">
          <div className="panel-head compact"><div><h2>Ultrasonic sweep</h2><span className="panel-subtitle">Recent servo-angle returns · local view</span></div><span className="panel-label">{telemetry?.servoDeg === undefined ? '—°' : `${Math.round(telemetry.servoDeg)}°`}</span></div>
          <div className="scan-view">
            <svg viewBox="0 0 400 230" role="img" aria-label="Recent ultrasonic sweep points around the rover">
              {[50, 100, 150].map(radius => <path key={radius} className="scan-ring" d={`M ${200 - radius} 190 A ${radius} ${radius} 0 0 1 ${200 + radius} 190`} />)}
              <path className="scan-axis" d="M 200 190 L 200 28 M 50 190 L 350 190" />
              <path className="scan-fan" d="M 50 190 A 150 150 0 0 1 350 190 L 200 190 Z" />
              {scan.map(point => {
                const angle = point.angle * Math.PI / 180
                const distance = Math.min(point.distance, 300) * .5
                return <circle key={point.id} className="scan-return" cx={200 + Math.sin(angle) * distance} cy={190 - Math.cos(angle) * distance} r="2.1" />
              })}
              <path className="scan-rover" d="M 200 179 L 194 193 L 206 193 Z" />
            </svg>
            <div className="scan-readout"><span>RANGE <b>{display(telemetry?.distanceCm, ' cm')}</b></span><span>RETURNS <b>{scan.length}</b></span></div>
          </div>
          <p className="hardware-hint scan-note">This is a local sonar sweep. It does not create a persistent map without odometry and SLAM.</p>
        </div>

        <div className="panel hardware-sensors-panel">
          <div className="panel-head compact"><div><h2>Sensor telemetry</h2><span className="panel-subtitle">Values from the Arduino link</span></div><span className={`sensor-age ${telemetryFresh ? 'is-live' : ''}`}>{receivedAt ? `UPDATED ${new Date(receivedAt).toLocaleTimeString([], { hour12: false })}` : 'NO DATA'}</span></div>
          <div className="hardware-metrics">
            <HardwareMetric label="TEMPERATURE" value={display(telemetry?.temperatureC, ' °C', 1)} />
            <HardwareMetric label="IR OBSTACLE" value={telemetry?.irObstacle === undefined ? '—' : telemetry.irObstacle ? 'BLOCKED' : 'CLEAR'} alert={telemetry?.irObstacle} />
            <HardwareMetric label="IR RANGE" value={display(telemetry?.obstacleCm, ' cm')} />
            <HardwareMetric label="ULTRASONIC" value={display(telemetry?.distanceCm, ' cm')} />
            <HardwareMetric label="BATTERY" value={telemetry?.batteryPct === undefined ? display(telemetry?.batteryV, ' V', 2) : `${Math.round(telemetry.batteryPct)}%`} />
            <HardwareMetric label="SPEED" value={display(telemetry?.speedCmS, ' cm/s')} />
            <HardwareMetric label="HEADING" value={display(telemetry?.headingDeg, '°')} />
            <HardwareMetric label="MOTOR OUTPUT" value={motion.left === 0 && motion.right === 0 ? '0 / 0%' : `${motion.left} / ${motion.right}%`} />
          </div>
        </div>

        <div className="panel hardware-controls-panel">
          <div className="panel-head compact"><div><h2>Drive controls</h2><span className="panel-subtitle">Hold a direction to move</span></div><span className="hardware-lock">{telemetryFresh && !estop ? 'READY' : 'LOCKED'}</span></div>
          {lockReason && <p className="hardware-lock-reason" role="status">{lockReason}</p>}
          {commandFormat === 'letters' ? <div className="power-control"><label>Speed <b>set by the sketch</b></label><small>Letter commands carry no speed. Hold a control to move; release stops (space).</small></div> : <div className="power-control"><label htmlFor="motor-power">Motor power <b>{power}%</b></label><input id="motor-power" type="range" min="15" max="70" step="5" value={power} onPointerUp={event => event.currentTarget.blur()} onChange={event => setPower(Number(event.target.value))} /></div>}
          <div className="hardware-controls-body">
            <div className="dpad hardware-dpad">
              <button aria-label="Drive forward" className="dir up" disabled={!telemetryFresh || estop} onPointerDown={() => setDrive('forward')} onPointerUp={() => setDrive(null)} onPointerLeave={() => setDrive(null)} onPointerCancel={() => setDrive(null)}>▲</button>
              <button aria-label="Turn left" className="dir left" disabled={!telemetryFresh || estop} onPointerDown={() => setDrive('left')} onPointerUp={() => setDrive(null)} onPointerLeave={() => setDrive(null)} onPointerCancel={() => setDrive(null)}>◀</button>
              <button aria-label="Drive reverse" className="dir down" disabled={!telemetryFresh || estop} onPointerDown={() => setDrive('reverse')} onPointerUp={() => setDrive(null)} onPointerLeave={() => setDrive(null)} onPointerCancel={() => setDrive(null)}>▼</button>
              <button aria-label="Turn right" className="dir right" disabled={!telemetryFresh || estop} onPointerDown={() => setDrive('right')} onPointerUp={() => setDrive(null)} onPointerLeave={() => setDrive(null)} onPointerCancel={() => setDrive(null)}>▶</button>
            </div>
            <div className="hardware-stop-wrap"><button className={`estop hardware-estop ${estop ? 'engaged' : ''}`} onClick={estop ? releaseStop : engageStop}><span>{estop ? 'RELEASE STOP' : 'EMERGENCY STOP'}</span></button><small>{estop ? 'Software stop is engaged' : 'Press Space or click to stop'}</small></div>
          </div>
          <p className="hardware-safety">Software stop sends zero motor output. Keep a physical emergency stop and a firmware communication watchdog in the robot.</p>
        </div>
      </section>
      <footer className="hardware-footer"><span>LOCAL CONTROL LINK · WEB SERIAL</span><span>NO ROBOT TELEMETRY IS SIMULATED IN HARDWARE MODE</span></footer>
    </div>
  </main>
}

function HardwareMetric({ label, value, alert = false }: { label: string; value: string; alert?: boolean }) {
  return <div className="hardware-metric"><span>{label}</span><b className={alert ? 'metric-alert' : ''}>{value}</b></div>
}
