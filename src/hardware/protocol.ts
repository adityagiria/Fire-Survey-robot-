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
