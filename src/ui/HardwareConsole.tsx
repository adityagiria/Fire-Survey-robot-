import { useEffect, useRef, useState } from 'react'
import Peer from 'peerjs'
import QRCode from 'qrcode'
import { RobotSerialLink } from '../hardware/robotSerial'
import { newSessionId, phonePageUrl } from '../hardware/phoneLink'
import type { RobotTelemetry } from '../hardware/protocol'

type Drive = 'forward' | 'reverse' | 'left' | 'right'
type ScanPoint = { angle: number; distance: number; id: number }

const emptyMotion = { left: 0, right: 0 }
const display = (value: number | undefined, suffix: string, digits = 0) =>
  value === undefined ? '—' : `${value.toFixed(digits)}${suffix}`

export default function HardwareConsole({ onSimulation }: { onSimulation: () => void }) {
  const [, setLink] = useState<RobotSerialLink | null>(null)
  const linkRef = useRef<RobotSerialLink | null>(null)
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

  const [cameraBase, setCameraBase] = useState('')
  const [cameraWatching, setCameraWatching] = useState(false)
  const [cameraLoaded, setCameraLoaded] = useState(false)
  const [cameraError, setCameraError] = useState('')
  const [pairing, setPairing] = useState(false)
  const [pairStatus, setPairStatus] = useState('')
  const [pairQr, setPairQr] = useState('')
  const [pairUrl, setPairUrl] = useState('')
  const [phoneStream, setPhoneStream] = useState<MediaStream | null>(null)
  const peerRef = useRef<Peer | null>(null)
  const phoneVideo = useRef<HTMLVideoElement>(null)

  receivedAtRef.current = receivedAt
  estopRef.current = estop
  motionRef.current = motion
  const telemetryFresh = connected && receivedAt > 0 && clock - receivedAt < 2500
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
    setSerialStatus('Choose the paired Bluetooth serial port…')
    const nextLink = new RobotSerialLink()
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
      setSerialStatus('Port open · waiting for Arduino telemetry')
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
      if (target?.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target?.tagName || '')) return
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

  const stopPairing = () => {
    peerRef.current?.destroy()
    peerRef.current = null
    setPairing(false)
    setPairQr('')
    setPairUrl('')
    setPairStatus('')
    setPhoneStream(null)
  }

  const startPairing = () => {
    stopPairing()
    setCameraWatching(false)
    setCameraLoaded(false)
    setCameraError('')
    const id = newSessionId()
    const url = phonePageUrl(id)
    setPairing(true)
    setPairStatus('Connecting to the pairing service…')
    const peer = new Peer(id)
    peerRef.current = peer
    peer.on('open', () => {
      setPairUrl(url)
      setPairStatus('Waiting for the phone to scan')
      QRCode.toDataURL(url, { margin: 1, width: 360, errorCorrectionLevel: 'M' }).then(setPairQr, () => setPairStatus('Could not draw the QR code. Open the link below on the phone.'))
    })
    peer.on('call', call => {
      call.answer()
      call.on('stream', stream => { setPhoneStream(stream); setPairStatus('Phone connected') })
      call.on('close', () => { setPhoneStream(null); setPairStatus('Phone disconnected. Scan again to reconnect.') })
      call.on('error', () => { setPhoneStream(null); setPairStatus('Phone connection failed. Scan again.') })
    })
    peer.on('error', error => setPairStatus(`Pairing problem: ${error.message}`))
    peer.on('disconnected', () => setPairStatus(value => value === 'Phone connected' ? value : 'Pairing service disconnected. Stop and pair again.'))
  }

  useEffect(() => {
    if (phoneVideo.current) {
      phoneVideo.current.srcObject = phoneStream
      if (phoneStream) void phoneVideo.current.play().catch(() => undefined)
    }
  }, [phoneStream])

  useEffect(() => () => { peerRef.current?.destroy() }, [])

  const rawCamera = cameraBase.trim()
  const streamUrl = rawCamera ? (/^https?:\/\//i.test(rawCamera) ? rawCamera : `http://${rawCamera}`) : ''
  const mixedContent = streamUrl.startsWith('http://') && window.location.protocol === 'https:'

  return <main className="main hardware-main">
    <header className="topbar hardware-topbar">
      <div className="crumb">FIRE RECONNAISSANCE AND SURVEY ROVER <span>/</span><b>ROBOT CONTROL</b></div>
      <div className="top-right"><span className={`hardware-live ${telemetryFresh ? 'is-live' : ''}`}><i />{linkLabel}</span></div>
    </header>
    <div className="hardware-content">
      <div className="hardware-title">
        <div><span className="eyebrow">HARDWARE MODE</span><h1>Robot control</h1><p>Arduino drive and sensors · phone camera</p></div>
        <button className="secondary-btn" onClick={onSimulation}>Return to simulation</button>
      </div>

      <section className="panel connection-panel">
        <div className="connection-copy"><span className={`connection-indicator ${telemetryFresh ? 'is-live' : connected ? 'is-waiting' : ''}`} /><div><h2>Arduino Bluetooth serial</h2><p>{serialStatus}</p></div></div>
        <div className="connection-actions">
          <label className="baud-select">Baud <select value={baudRate} disabled={connected} onChange={event => setBaudRate(Number(event.target.value))}><option value={9600}>9600</option><option value={19200}>19200</option><option value={38400}>38400</option><option value={57600}>57600</option><option value={115200}>115200</option></select></label>
          {connected ? <button className="secondary-btn" onClick={() => void disconnect()}>Disconnect</button> : <button className="primary-btn" onClick={() => void connect()}>Connect serial robot</button>}
        </div>
        {error && <p className="hardware-error" role="status">{error}</p>}
        <p className="hardware-hint">Pair the Bluetooth module in your computer settings first. The browser connects to its serial port; BLE GATT modules need a different adapter.</p>
      </section>

      <section className="hardware-grid">
        <div className="panel hardware-camera-panel">
          <div className="panel-head compact"><div><h2>Phone camera</h2><span className="panel-subtitle">Scan the QR code with your phone to stream its camera here</span></div><span className={`camera-state ${phoneStream || cameraWatching ? 'is-live' : ''}`}><i />{phoneStream ? 'PHONE LIVE' : pairing ? 'PAIRING' : cameraWatching ? 'VIEWING' : 'NOT CONNECTED'}</span></div>
          <div className="phone-pair-bar">
            {pairing ? <button className="secondary-btn" onClick={stopPairing}>Stop pairing</button> : <button className="primary-btn" onClick={startPairing}>Pair phone with QR</button>}
            <span className="phone-pair-status">{pairing ? pairStatus : 'Phone and computer need internet access; same Wi-Fi works best.'}</span>
          </div>
          <div className="hardware-feed">
            {phoneStream && <video ref={phoneVideo} autoPlay playsInline muted aria-label="Phone camera live view" />}
            {!phoneStream && pairing && pairQr && <div className="phone-qr"><img src={pairQr} alt="QR code that opens the phone camera page" /><small>Scan with your phone's camera app</small></div>}
            {!phoneStream && !(pairing && pairQr) && cameraWatching && streamUrl && !mixedContent && <img src={streamUrl} alt="Phone camera live stream" onLoad={() => setCameraLoaded(true)} onError={() => { setCameraLoaded(false); setCameraError('Stream unavailable. Check the URL, that the phone and computer share a network, and that the phone app is streaming.') }} />}
            {!phoneStream && !(pairing && pairQr) && !cameraLoaded && <div className="hardware-feed-empty"><span className="camera-reticle">+</span><b>{pairing ? 'Preparing QR code' : cameraWatching ? 'Waiting for camera stream' : 'Camera preview'}</b><small>{cameraError || (pairing ? pairStatus : cameraWatching ? 'MJPEG stream expected' : 'Press “Pair phone with QR” and scan it with your phone')}</small></div>}
          </div>
          {pairing && pairUrl && !phoneStream && <div className="detection-summary"><span className="phone-link">Or open: {pairUrl}</span></div>}
          <details className="camera-advanced">
            <summary>Use a stream URL instead</summary>
            <div className="camera-config"><label htmlFor="camera-address">Stream URL</label><input id="camera-address" inputMode="url" placeholder="http://192.168.1.20:8080/video" value={cameraBase} onChange={event => { setCameraBase(event.target.value); setCameraLoaded(false); setCameraError('') }} /><button className="secondary-btn" onClick={() => { if (!cameraWatching && !rawCamera) { setCameraError('Enter the phone stream URL first.'); return } if (!cameraWatching) stopPairing(); setCameraWatching(value => !value); setCameraLoaded(false); setCameraError('') }}>{cameraWatching ? 'Stop camera' : 'Connect camera'}</button></div>
            <div className="detection-summary"><span className={mixedContent ? 'camera-error' : ''}>{mixedContent ? 'This page is https, so the browser blocks an http:// phone stream. Run the dashboard locally with npm run dev, or use the QR option.' : 'For MJPEG apps such as IP Webcam (Android): http://<phone-ip>:8080/video'}</span></div>
          </details>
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
          <div className="power-control"><label htmlFor="motor-power">Motor power <b>{power}%</b></label><input id="motor-power" type="range" min="15" max="70" step="5" value={power} onChange={event => setPower(Number(event.target.value))} /></div>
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
