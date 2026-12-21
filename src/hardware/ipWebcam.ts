// Helpers for the "IP Webcam" Android app (https://play.google.com/store/apps/details?id=com.pas.webcam).
// The app serves an MJPEG stream at http://<phone-ip>:8080/video once "Start server" is pressed.

export const IP_WEBCAM_DEFAULT_PORT = '8080'
export const IP_WEBCAM_VIDEO_PATH = '/video'

export type StreamAddress = { ok: true; url: string } | { ok: false; error: string }

/**
 * Turn what the operator typed into an MJPEG stream URL.
 * Accepts `192.168.1.20`, `192.168.1.20:8080`, `http://192.168.1.20:8080` or a full `.../video` URL.
 * A bare address gets IP Webcam's default port (8080) and `/video` path.
 */
export function ipWebcamStreamUrl(input: string): StreamAddress {
  const text = input.trim()
  if (!text) return { ok: false, error: 'Enter the phone address shown in IP Webcam, for example 192.168.1.20:8080.' }
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(text) && !/^https?:\/\//i.test(text)) {
    return { ok: false, error: 'Only http:// and https:// addresses are supported.' }
  }
  let parsed: URL
  try {
    parsed = new URL(/^https?:\/\//i.test(text) ? text : `http://${text}`)
  } catch {
    return { ok: false, error: 'That does not look like an address. Use the one IP Webcam shows, for example 192.168.1.20:8080.' }
  }
  if (!parsed.hostname) return { ok: false, error: 'The address is missing a host.' }
  if (parsed.username || parsed.password) {
    return { ok: false, error: 'Browsers block addresses with a login in them. Turn off the login in IP Webcam (Local broadcasting → Login/password) or use the app without one.' }
  }
  const root = parsed.pathname === '/' || parsed.pathname === ''
  if (root) {
    parsed.pathname = IP_WEBCAM_VIDEO_PATH
    if (!parsed.port && parsed.protocol === 'http:') parsed.port = IP_WEBCAM_DEFAULT_PORT
  }
  return { ok: true, url: parsed.toString() }
}
