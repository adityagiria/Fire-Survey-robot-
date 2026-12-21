export type RobotTelemetry = {
  type: 'telemetry'
  temperatureC?: number
  irObstacle?: boolean
  obstacleCm?: number
  distanceCm?: number
  servoDeg?: number
  batteryV?: number
  batteryPct?: number
  speedCmS?: number
  headingDeg?: number
}

export type DriveCommand = {
  type: 'command'
  leftPct: number
  rightPct: number
  enabled: boolean
  seq: number
}

const finiteInRange = (value: unknown, min: number, max: number): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max ? value : undefined

export function parseTelemetryLine(line: string): RobotTelemetry | null {
  let value: unknown
  try {
    value = JSON.parse(line)
  } catch {
    return null
  }
  if (!value || typeof value !== 'object' || (value as { type?: unknown }).type !== 'telemetry') return null
  const data = value as Record<string, unknown>
  return {
    type: 'telemetry',
    temperatureC: finiteInRange(data.temperatureC, -100, 250),
    irObstacle: typeof data.irObstacle === 'boolean' ? data.irObstacle : undefined,
    obstacleCm: finiteInRange(data.obstacleCm, 0, 1000),
    distanceCm: finiteInRange(data.distanceCm, 0, 1000),
    servoDeg: finiteInRange(data.servoDeg, -180, 180),
    batteryV: finiteInRange(data.batteryV, 0, 60),
    batteryPct: finiteInRange(data.batteryPct, 0, 100),
    speedCmS: finiteInRange(data.speedCmS, -1000, 1000),
    headingDeg: finiteInRange(data.headingDeg, 0, 360),
  }
}

const LEGACY_SWEEP = /^Angle:\s*(-?\d+(?:\.\d+)?)\s*\|\s*Distance:\s*(?:(\d+(?:\.\d+)?)\s*cm|NO ECHO)\s*$/i

/**
 * Plain-text sweep lines printed by the simple ultrasonic sketch, e.g. `Angle: 45 | Distance: 6.36 cm`
 * or `Angle: 50 | Distance: NO ECHO`. The servo angle is 0..180 with 90 straight ahead, so it is
 * reported as -90..90 degrees (0 = forward) to match `servoDeg`. NO ECHO carries the angle only.
 */
export function parseLegacySweepLine(line: string): RobotTelemetry | null {
  const match = LEGACY_SWEEP.exec(line.trim())
  if (!match) return null
  const angle = finiteInRange(Number(match[1]), 0, 180)
  if (angle === undefined) return null
  const distance = match[2] === undefined ? undefined : finiteInRange(Number(match[2]), 0, 1000)
  return { type: 'telemetry', servoDeg: angle - 90, distanceCm: distance }
}

/** Parse one line from the robot: the JSON telemetry protocol, or the legacy sweep text. */
export function parseDeviceLine(line: string): RobotTelemetry | null {
  return parseTelemetryLine(line) ?? parseLegacySweepLine(line)
}

/**
 * How drive commands are written to the robot:
 *  - `letters`: one character per command for simple sketches: F forward, B backward, L left, R right,
 *    and a space to stop. No newline is sent.
 *  - `json`: one JSON object per line (see HARDWARE_CONTROL.md), used by firmware/rover/rover.ino.
 */
export type CommandFormat = 'letters' | 'json'

export const LETTER_FORWARD = 'F'
export const LETTER_BACKWARD = 'B'
export const LETTER_LEFT = 'L'
export const LETTER_RIGHT = 'R'
export const LETTER_STOP = ' '

export function encodeDrive(format: CommandFormat, leftPct: number, rightPct: number, enabled: boolean, seq: number): string {
  if (format === 'json') return `${JSON.stringify(makeDriveCommand(leftPct, rightPct, enabled, seq))}\n`
  const left = enabled ? Math.round(leftPct) : 0
  const right = enabled ? Math.round(rightPct) : 0
  if (left > 0 && right > 0) return LETTER_FORWARD
  if (left < 0 && right < 0) return LETTER_BACKWARD
  if (left < 0 && right > 0) return LETTER_LEFT
  if (left > 0 && right < 0) return LETTER_RIGHT
  return LETTER_STOP
}

export function makeDriveCommand(leftPct: number, rightPct: number, enabled: boolean, seq: number): DriveCommand {
  const bounded = (value: number) => Math.max(-100, Math.min(100, Math.round(value)))
  return {
    type: 'command',
    leftPct: enabled ? bounded(leftPct) : 0,
    rightPct: enabled ? bounded(rightPct) : 0,
    enabled,
    seq,
  }
}
