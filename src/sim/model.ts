export type Kind = 'fire' | 'wall' | 'person' | 'pet'
export type Posture = 'standing' | 'lying'
export type PetType = 'dog' | 'cat'
export type ObstacleShape = 'rect' | 'circle'
export type Thing = { id: number; kind: Kind; x: number; y: number; w: number; h: number; severity?: number; posture?: Posture; petType?: PetType; shape?: ObstacleShape }
export type Pose = { x: number; y: number; heading: number }
export type EventItem = { id: number; time: string; type: 'FIRE' | 'HUMAN' | 'RANGE' | 'SYSTEM'; text: string }
export type MotorCommand = { throttle: number; steering: number; enabled: boolean }
export type RoverTelemetry = Pose & { speed: number; motor: MotorCommand; battery: number }
export type CameraStatus = { connected: boolean; frame: number }
export type ThermalSample = { intensity: number; label: string }
export type UltrasonicSample = { angle: number; distance: number }
export const SIZE = 1000
export const ROVER_RADIUS = 22 * 0.7
const COLLISION_HITBOX_SCALE = 0.8

export function makeScenario(seed = Date.now()): Thing[] {
  let state = (seed >>> 0) || 1
  const random = () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296 }
  const things: Thing[] = []; let id = 1
  for (const [kind, count] of [['wall', 10], ['fire', 16], ['person', 4], ['pet', 2]] as const) {
    let placed = 0, attempts = 0
    while (placed < count && attempts++ < 1200) {
      const posture=kind==='person'?(placed%2===0?'lying':'standing'):undefined
      const shape=kind==='wall'?(random()<.35?'circle':'rect'):undefined
      const diameter=shape==='circle'?46+Math.floor(random()*58):undefined
      const w=kind==='wall'?(shape==='circle'?diameter!:48+Math.floor(random()*81)):kind==='fire'?48+Math.floor(random()*57):kind==='person'?(posture==='lying'?74:64):50
      const h=kind==='wall'?(shape==='circle'?diameter!:46+Math.floor(random()*73)):kind==='fire'?w:kind==='person'?(posture==='lying'?34:60):38
      const x=30+w/2+Math.floor(random()*(SIZE-w-60)), y=30+h/2+Math.floor(random()*(SIZE-h-60))
      if (Math.hypot(x - 500, y - 500) < ROVER_RADIUS + 72) continue
      const candidate: Thing = { id: id++, kind, x, y, w, h, shape, posture:kind==='person'?posture:undefined, petType:kind==='pet'?(placed%2===0?'dog':'cat'):undefined, severity: kind === 'fire' ? Math.round(35 + random() * 65) : undefined }
      if (things.every(t => separated(candidate, t, 12))) { things.push(candidate); placed++ }
    }
  }
  const expected=32
  if(things.length!==expected) throw new Error(`Scenario generation exhausted placement attempts (${things.length}/${expected} objects placed for seed ${seed}).`)
  return things
}
function separated(a: Thing, b: Thing, gap: number) { return Math.abs(a.x-b.x) >= (a.w+b.w)/2+gap || Math.abs(a.y-b.y) >= (a.h+b.h)/2+gap }
export function collides(x: number, y: number, things: Thing[], radius = ROVER_RADIUS) {
  if (x - radius < 0 || y - radius < 0 || x + radius > SIZE || y + radius > SIZE) return true
  return things.some(t => {
    if (t.kind === 'wall' && t.shape === 'circle') return Math.hypot(x-t.x,y-t.y) < radius+t.w*COLLISION_HITBOX_SCALE/2
    if (t.kind === 'wall') return circleRect(x,y,radius,t,t.w*COLLISION_HITBOX_SCALE,t.h*COLLISION_HITBOX_SCALE)
    if (t.kind === 'person') return circleRect(x,y,radius,t,42*COLLISION_HITBOX_SCALE,(t.posture === 'lying' ? 84 : 18)*COLLISION_HITBOX_SCALE)
    if (t.kind === 'pet') return circleRect(x,y,radius,t,(t.petType === 'dog' ? 32 : 20)*COLLISION_HITBOX_SCALE,(t.petType === 'dog' ? 45 : 39)*COLLISION_HITBOX_SCALE)
    return false
  })
}
function circleRect(x: number, y: number, radius: number, t: Thing, width=t.w, height=t.h) {
  const dx = Math.max(Math.abs(x-t.x)-width/2, 0), dy = Math.max(Math.abs(y-t.y)-height/2, 0)
  return dx*dx + dy*dy < radius*radius
}
export function castRay(x: number, y: number, angle: number, things: Thing[], max = 300) {
  const dx = Math.cos(angle), dy = Math.sin(angle)
  // Analytic intersection keeps the first hit correct even for narrow obstacles.
  let closest = max
  const tx = dx > 0 ? (SIZE-x)/dx : dx < 0 ? -x/dx : Infinity
  const ty = dy > 0 ? (SIZE-y)/dy : dy < 0 ? -y/dy : Infinity
  closest = Math.min(closest, tx > 0 ? tx : Infinity, ty > 0 ? ty : Infinity)
  for (const t of things) if (t.kind === 'wall'&&t.shape==='circle') {
    const ox=x-t.x,oy=y-t.y,b=2*(ox*dx+oy*dy),c=ox*ox+oy*oy-(t.w/2)**2,disc=b*b-4*c
    if(disc>=0){const root=Math.sqrt(disc);for(const hit of [(-b-root)/2,(-b+root)/2])if(hit>0)closest=Math.min(closest,hit)}
  } else if(t.kind==='wall') {
    const left=t.x-t.w/2, right=t.x+t.w/2, top=t.y-t.h/2, bottom=t.y+t.h/2
    let lo=0, hi=closest
    for (const [p,q] of [[-dx,x-left],[dx,right-x],[-dy,y-top],[dy,bottom-y]] as const) {
      if (Math.abs(p)<1e-9) { if(q<0){lo=Infinity;break} }
      else { const r=q/p; if(p<0)lo=Math.max(lo,r); else hi=Math.min(hi,r) }
    }
    if (lo<=hi && lo>0) closest=Math.min(closest,lo)
  }
  return Math.max(0, closest)
}
export function visible(p: Pose, t: Thing, range = 290, halfAngle = 0.72, world:Thing[] = [t]) {
  const dx=t.x-p.x, dy=t.y-p.y, d=Math.hypot(dx,dy), a=Math.atan2(Math.sin(Math.atan2(dy,dx)-p.heading),Math.cos(Math.atan2(dy,dx)-p.heading))
  return d <= range && Math.abs(a) <= halfAngle && hasLineOfSight(p.x,p.y,t.x,t.y,world)
}
export function hasLineOfSight(x1:number,y1:number,x2:number,y2:number,things:Thing[]) {
  const d=Math.hypot(x2-x1,y2-y1)
  if(d===0)return true
  const angle=Math.atan2(y2-y1,x2-x1)
  return castRay(x1,y1,angle,things,d+0.001)>=d-0.001
}
export function thermalAt(p: Pose, things: Thing[]): ThermalSample {
  let best = { intensity: 0.08, label: 'COOL FLOOR' }
  for (const t of things) {
    const d = Math.hypot(t.x-p.x,t.y-p.y)
    if (d > 300 || !visible(p,t,300,0.95,things)) continue
    const strength = (t.kind === 'fire' ? 0.96 : t.kind === 'person' ? 0.52 : t.kind === 'pet' ? 0.4 : 0.12) * (1-d/420)
    if (strength > best.intensity) best={intensity:strength,label:t.kind==='fire'?'FIRE ZONE':t.kind==='person'?(t.posture==='lying'?'SIMULATED LYING PERSON':'WARM PRESENCE'):t.kind==='pet'?'WARM PET':'COOL FLOOR'}
  }
  return best
}
export function stamp() { return new Date().toLocaleTimeString([], { hour12: false }) }
