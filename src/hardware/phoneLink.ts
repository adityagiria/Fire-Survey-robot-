// Helpers for pairing a phone camera with the dashboard over WebRTC (PeerJS).
// Video flows peer-to-peer; the public PeerJS broker only brokers the connection.

const ID_PATTERN = /^fsr-[a-z0-9]{12}$/

/** Public URL the phone opens. A localhost dashboard is not reachable from a phone, so fall back to the deployed site. */
const DEPLOYED_PHONE_BASE = 'https://fire-survey-robot.vercel.app'

export function newSessionId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12))
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789'
  return 'fsr-' + Array.from(bytes, byte => alphabet[byte % alphabet.length]).join('')
}

export function isValidSessionId(value: string | null | undefined): value is string {
  return typeof value === 'string' && ID_PATTERN.test(value)
}

export function phoneBaseUrl(): string {
  const override = import.meta.env.VITE_PHONE_BASE as string | undefined
  if (override) return override.replace(/\/$/, '')
  const { hostname, origin } = window.location
  const local = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]' || /^(10|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(hostname)
  return local ? DEPLOYED_PHONE_BASE : origin
}

export function phonePageUrl(sessionId: string): string {
  return `${phoneBaseUrl()}/?cam=${sessionId}`
}

/** The session id in the current page URL, if this page was opened from a QR code. */
export function sessionIdFromLocation(): string | null {
  const value = new URLSearchParams(window.location.search).get('cam')
  return isValidSessionId(value) ? value : null
}
