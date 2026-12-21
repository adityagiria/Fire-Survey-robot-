import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './ui/App'
import PhoneCamera from './ui/PhoneCamera'
import { sessionIdFromLocation } from './hardware/phoneLink'
import './ui/styles.css'

// Opened from the dashboard QR code (?cam=<session>): show the phone camera page instead of the dashboard.
const phoneSession = sessionIdFromLocation()

createRoot(document.getElementById('root')!).render(<React.StrictMode>{phoneSession ? <PhoneCamera hostId={phoneSession} /> : <App />}</React.StrictMode>)
