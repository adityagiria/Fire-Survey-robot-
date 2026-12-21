import { useEffect, useRef, useState } from 'react'
import Peer, { type MediaConnection } from 'peerjs'
import { newSessionId } from '../hardware/phoneLink'

type Status = 'idle' | 'starting' | 'live' | 'error'

/** Page opened on the phone from the dashboard QR code. Streams the phone camera to the dashboard. */
export default function PhoneCamera({ hostId }: { hostId: string }) {
  const [status, setStatus] = useState<Status>('idle')
  const [message, setMessage] = useState('Tap Start camera, then allow camera access.')
  const [facing, setFacing] = useState<'environment' | 'user'>('environment')
  const video = useRef<HTMLVideoElement>(null)
  const peerRef = useRef<Peer | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const callRef = useRef<MediaConnection | null>(null)
  const wakeRef = useRef<{ release: () => Promise<void> } | null>(null)

  const stop = (next: Status = 'idle', text = 'Camera stopped.') => {
    callRef.current?.close()
    callRef.current = null
    peerRef.current?.destroy()
    peerRef.current = null
    streamRef.current?.getTracks().forEach(track => track.stop())
    streamRef.current = null
    void wakeRef.current?.release().catch(() => undefined)
    wakeRef.current = null
    if (video.current) video.current.srcObject = null
    setStatus(next)
    setMessage(text)
  }

  useEffect(() => () => stop('idle', ''), [])

  const start = async (mode: 'environment' | 'user' = facing) => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus('error')
      setMessage('This browser cannot access the camera. Open the page over https in Chrome or Safari.')
      return
    }
    stop('starting', 'Requesting camera…')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: mode, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 24 } }, audio: false })
      streamRef.current = stream
      if (video.current) { video.current.srcObject = stream; void video.current.play().catch(() => undefined) }
      setMessage('Connecting to the dashboard…')
      const peer = new Peer(newSessionId())
      peerRef.current = peer
      peer.on('open', () => {
        const call = peer.call(hostId, stream)
        callRef.current = call
        // The dashboard answers the call; once the media connection is up the call is live.
        call.on('close', () => stop('error', 'Dashboard closed the connection. Scan the QR code again.'))
        call.on('error', () => stop('error', 'Connection to the dashboard failed. Scan the QR code again.'))
        call.peerConnection?.addEventListener('connectionstatechange', () => {
          const state = call.peerConnection.connectionState
          if (state === 'connected') { setStatus('live'); setMessage('Streaming to the dashboard.') }
          if (state === 'failed') stop('error', 'Could not reach the dashboard directly. Try both devices on the same Wi-Fi.')
        })
        setTimeout(() => {
          const pc = call.peerConnection
          if (pc && pc.connectionState === 'connected') { setStatus('live'); setMessage('Streaming to the dashboard.') }
        }, 4000)
      })
      peer.on('error', error => {
        const missing = (error as { type?: string }).type === 'peer-unavailable'
        stop('error', missing ? 'Dashboard not found. Make sure “Pair phone with QR” is still active, then rescan.' : `Connection problem: ${error.message}`)
      })
      const wake = (navigator as Navigator & { wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock
      void wake?.request('screen').then(lock => { wakeRef.current = lock }).catch(() => undefined)
    } catch (cause) {
      const denied = cause instanceof DOMException && (cause.name === 'NotAllowedError' || cause.name === 'SecurityError')
      stop('error', denied ? 'Camera permission was denied. Allow camera access for this site and try again.' : cause instanceof Error ? cause.message : 'Could not start the camera.')
    }
  }

  const running = status === 'starting' || status === 'live'
  return <main className="phone-page">
    <span className="eyebrow">FIRE RECONNAISSANCE AND SURVEY ROVER</span>
    <h1>Phone camera</h1>
    <div className={`phone-preview ${status === 'live' ? 'is-live' : ''}`}>
      <video ref={video} autoPlay playsInline muted />
      {!running && <div className="phone-preview-empty">Camera preview</div>}
      {status === 'live' && <span className="phone-badge">LIVE</span>}
    </div>
    <p className={`phone-status ${status === 'error' ? 'is-error' : ''}`} role="status">{message}</p>
    <div className="phone-actions">
      {running ? <button className="secondary-btn" onClick={() => stop()}>Stop camera</button> : <button className="primary-btn" onClick={() => void start()}>Start camera</button>}
      <button className="secondary-btn" onClick={() => { const next = facing === 'environment' ? 'user' : 'environment'; setFacing(next); if (running) void start(next) }}>{facing === 'environment' ? 'Use front camera' : 'Use back camera'}</button>
    </div>
    <p className="phone-note">Video goes directly to the dashboard on your computer and is not recorded or stored. Keep this page open while driving.</p>
  </main>
}
