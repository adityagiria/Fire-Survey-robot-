import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'

const source = await readFile(new URL('../src/sim/model.ts', import.meta.url), 'utf8')
const js = ts.transpile(source, { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 })
const model = await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`)

const first = model.makeScenario(12345)
assert.deepEqual(model.makeScenario(12345), first, 'seeded worlds are reproducible')
assert.equal(first.length, 32, 'scenario contains the documented number of objects')
assert(first.every(t => Math.hypot(t.x - 500, t.y - 500) >= model.ROVER_RADIUS + 72), 'spawn area is clear')
for (let i=0;i<first.length;i++) for (let j=i+1;j<first.length;j++) {
  const a=first[i], b=first[j]
  assert(Math.abs(a.x-b.x)>=(a.w+b.w)/2+12 || Math.abs(a.y-b.y)>=(a.h+b.h)/2+12, 'scenario objects do not overlap')
}
for(let seed=0;seed<500;seed++) {
  const world=model.makeScenario(seed)
  assert.equal(world.length,32,`seed ${seed} places every scenario object`)
  assert(world.every(t=>t.x-t.w/2>=0&&t.x+t.w/2<=model.SIZE&&t.y-t.h/2>=0&&t.y+t.h/2<=model.SIZE),`seed ${seed} keeps objects in bounds`)
  assert(world.every(t=>Math.hypot(t.x-500,t.y-500)>=model.ROVER_RADIUS+72),`seed ${seed} keeps spawn clear`)
  for(let i=0;i<world.length;i++)for(let j=i+1;j<world.length;j++) {
    const a=world[i],b=world[j]
    assert(Math.abs(a.x-b.x)>=(a.w+b.w)/2+12||Math.abs(a.y-b.y)>=(a.h+b.h)/2+12,`seed ${seed} has no overlapping objects`)
  }
}

const wall={id:1,kind:'wall',x:600,y:500,w:80,h:80}
const fire={id:2,kind:'fire',x:600,y:500,w:80,h:80}
assert.equal(model.collides(550,500,[wall]),false,'reduced wall hitbox leaves the rover room to pass')
assert.equal(model.collides(554,500,[wall]),true,'rover footprint collides inside reduced wall bounds')
assert.equal(model.collides(540,500,[fire]),false,'fire tiles remain traversable')
const standingPerson={id:3,kind:'person',x:600,y:500,w:64,h:60,posture:'standing'}
const lyingPerson={id:4,kind:'person',x:600,y:500,w:74,h:34,posture:'lying'}
const pet={id:5,kind:'pet',petType:'dog',x:600,y:500,w:50,h:38}
assert.equal(model.collides(565,500,[standingPerson]),false,'reduced standing-person hitbox leaves more clearance')
assert.equal(model.collides(568,500,[standingPerson]),true,'rover footprint still collides inside standing-person hitbox')
assert.equal(model.collides(565,500,[lyingPerson]),false,'reduced lying-person hitbox leaves more clearance')
assert.equal(model.collides(568,500,[lyingPerson]),true,'rover footprint still collides inside lying-person hitbox')
assert.equal(model.collides(570,500,[pet]),false,'reduced dog hitbox leaves more clearance')
assert.equal(model.collides(573,500,[pet]),true,'rover footprint still collides inside dog hitbox')
const cat={id:6,kind:'pet',petType:'cat',x:600,y:500,w:50,h:38}
assert.equal(model.collides(575,500,[cat]),false,'reduced cat hitbox leaves more clearance')
assert.equal(model.collides(577,500,[cat]),true,'rover footprint still collides inside cat hitbox')
const peopleGap=[{...standingPerson,y:500},{...standingPerson,id:7,y:572}]
assert.equal(model.collides(500,536,peopleGap),false,'rover can travel through a visible gap between standing people')
assert.equal(model.collides(model.ROVER_RADIUS,500,[]),false,'rover can touch the platform edge')
assert.equal(model.collides(model.ROVER_RADIUS-1,500,[]),true,'rover footprint cannot cross platform boundary')
assert.equal(model.castRay(500,500,0,[wall],300),60,'ultrasonic ray reports first wall surface')
assert.equal(model.castRay(500,500,0,[],300),300,'ultrasonic ray respects maximum range')
assert.equal(model.visible({x:500,y:500,heading:0}, {x:600,y:500,w:40,h:40}, 150),true,'forward targets are visible')
assert.equal(model.visible({x:500,y:500,heading:0}, {x:400,y:500,w:40,h:40}, 150),false,'targets behind rover are not visible')
const blocked=[{id:3,kind:'wall',x:550,y:500,w:30,h:100},{id:4,kind:'fire',x:620,y:500,w:30,h:30}]
assert.equal(model.visible({x:500,y:500,heading:0},blocked[1],200,.8,blocked),false,'wall blocks target visibility')
assert.equal(model.visible({x:500,y:500,heading:0},blocked[1],200,.8,[blocked[1]]),true,'unblocked target remains visible')
assert.equal(model.hasLineOfSight(500,500,620,500,blocked),false,'shared line of sight detects intervening wall')
assert.equal(model.thermalAt({x:500,y:500,heading:0},blocked).label,'COOL FLOOR','thermal sample excludes occluded heat')
assert(model.makeScenario(123).some(t=>t.kind==='pet'),'scenario includes simulated pet markers')
assert(model.makeScenario(123).some(t=>t.kind==='person'&&t.posture==='lying'),'scenario includes explicitly simulated lying people')
const varied=model.makeScenario(9876)
const fireSizes=new Set(varied.filter(t=>t.kind==='fire').map(t=>t.w))
assert(fireSizes.size>1,'fire zone dimensions vary between markers')
assert(varied.filter(t=>t.kind==='fire').every(t=>t.w>=48&&t.w<=104&&t.h===t.w),'fire sizes remain within configured bounds')
assert(varied.filter(t=>t.kind==='person').every(t=>t.w>58&&t.h>30),'human models use enlarged footprints')
assert(varied.some(t=>t.kind==='pet'&&t.petType==='dog')&&varied.some(t=>t.kind==='pet'&&t.petType==='cat'),'scenario contains distinct dog and cat markers')
assert(new Set(varied.filter(t=>t.kind==='wall').map(t=>t.shape)).size>1,'scenario varies rectangular and circular obstacles')
assert(varied.filter(t=>t.kind==='wall').some(t=>t.w!==t.h),'scenario includes varied rectangular obstacle dimensions')
const circleWall={id:90,kind:'wall',shape:'circle',x:600,y:500,w:80,h:80}
assert.equal(model.collides(550,500,[circleWall]),false,'reduced circular-obstacle hitbox leaves more clearance')
assert.equal(model.collides(553,500,[circleWall]),true,'rover footprint collides inside reduced circular-obstacle bounds')
assert.equal(model.castRay(500,500,0,[circleWall],300),60,'ultrasonic ray reports the circular obstacle surface')
assert.equal(model.thermalAt({x:500,y:500,heading:0},[fire]).label,'FIRE ZONE','thermal estimate derives from fire in the world')

const camSource = await readFile(new URL('../src/hardware/ipWebcam.ts', import.meta.url), 'utf8')
const camJs = ts.transpile(camSource, { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 })
const cam = await import(`data:text/javascript;base64,${Buffer.from(camJs).toString('base64')}`)
const streamOf = text => { const r = cam.ipWebcamStreamUrl(text); assert(r.ok, `${text} is accepted`); return r.url }
assert.equal(streamOf('192.168.1.20'), 'http://192.168.1.20:8080/video', 'bare IP gets IP Webcam port and path')
assert.equal(streamOf('192.168.1.20:8080'), 'http://192.168.1.20:8080/video', 'host:port gets the video path')
assert.equal(streamOf('  http://192.168.1.20:8080/ '), 'http://192.168.1.20:8080/video', 'trimmed URL with trailing slash')
assert.equal(streamOf('http://192.168.1.20:8080/videofeed'), 'http://192.168.1.20:8080/videofeed', 'explicit stream path is kept')
assert.equal(streamOf('192.168.1.20:9000/video'), 'http://192.168.1.20:9000/video', 'custom port and path are kept')
for (const bad of ['', '   ', 'ftp://192.168.1.20', 'javascript://x', 'http://', 'http://user:pw@192.168.1.20:8080'])
  assert.equal(cam.ipWebcamStreamUrl(bad).ok, false, `${JSON.stringify(bad)} is rejected`)

const protoSource = await readFile(new URL('../src/hardware/protocol.ts', import.meta.url), 'utf8')
const protoJs = ts.transpile(protoSource, { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 })
const proto = await import(`data:text/javascript;base64,${Buffer.from(protoJs).toString('base64')}`)
assert.deepEqual(proto.parseDeviceLine('Angle: 45 | Distance: 6.36 cm'), { type: 'telemetry', servoDeg: -45, distanceCm: 6.36 }, 'legacy sweep line with echo')
assert.deepEqual(proto.parseDeviceLine('Angle: 90 | Distance: 120.62 cm\r'), { type: 'telemetry', servoDeg: 0, distanceCm: 120.62 }, 'legacy sweep centered, CR tolerated')
assert.deepEqual(proto.parseDeviceLine('Angle: 50 | Distance: NO ECHO'), { type: 'telemetry', servoDeg: -40, distanceCm: undefined }, 'NO ECHO keeps angle only')
for (const bad of ['Angle: A5 | Distance: 6 cm', 'Angle: 200 | Distance: 6 cm', 'hello', '', 'Angle: 45'])
  assert.equal(proto.parseDeviceLine(bad), null, `${JSON.stringify(bad)} is ignored`)
assert.deepEqual(proto.parseDeviceLine('Angle: 45 | Distance: 99999 cm'), { type: 'telemetry', servoDeg: -45, distanceCm: undefined }, 'out-of-range distance is dropped, angle kept')
assert.equal(proto.parseDeviceLine('{"type":"telemetry","temperatureC":31.4}').temperatureC, 31.4, 'JSON telemetry still parses')

const enc = (f, l, r, e = true) => proto.encodeDrive(f, l, r, e, 7)
assert.equal(enc('letters', 35, 35), 'F', 'letters: forward')
assert.equal(enc('letters', -35, -35), 'B', 'letters: backward')
assert.equal(enc('letters', -35, 35), 'L', 'letters: left')
assert.equal(enc('letters', 35, -35), 'R', 'letters: right')
assert.equal(enc('letters', 0, 0), ' ', 'letters: zero is the space stop character')
assert.equal(enc('letters', 70, 70, false), ' ', 'letters: disabled always stops, whatever the speeds')
assert.equal(enc('letters', 35, 0), ' ', 'letters: ambiguous one-sided motion stops')
assert(!enc('letters', 35, 35).includes('\n'), 'letters: no newline is appended')
assert.deepEqual(JSON.parse(enc('json', 35, -35)), { type: 'command', leftPct: 35, rightPct: -35, enabled: true, seq: 7 }, 'json: command object')
assert(enc('json', 0, 0, false).endsWith('\n') && JSON.parse(enc('json', 90, 90, false)).leftPct === 0, 'json: newline terminated, disabled zeroes outputs')

console.log('Simulation model checks passed.')
