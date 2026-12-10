import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'

const source = await readFile(new URL('../src/sim/model.ts', import.meta.url), 'utf8')
const js = ts.transpile(source, { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 })
const model = await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`)

const first = model.makeScenario(12345)
assert.deepEqual(model.makeScenario(12345), first, 'seeded worlds are reproducible')
assert.equal(first.length, 18, 'scenario contains the documented number of objects')
assert(first.every(t => Math.hypot(t.x - 500, t.y - 500) >= model.ROVER_RADIUS + 72), 'spawn area is clear')
for (let i=0;i<first.length;i++) for (let j=i+1;j<first.length;j++) {
  const a=first[i], b=first[j]
  assert(Math.abs(a.x-b.x)>=(a.w+b.w)/2+12 || Math.abs(a.y-b.y)>=(a.h+b.h)/2+12, 'scenario objects do not overlap')
}

const wall={id:1,kind:'wall',x:600,y:500,w:80,h:80}
const fire={id:2,kind:'fire',x:600,y:500,w:80,h:80}
assert.equal(model.collides(540,500,[wall]),true,'rover footprint collides with wall edge')
assert.equal(model.collides(540,500,[fire]),false,'fire tiles remain traversable')
assert.equal(model.collides(22,500,[]),false,'rover can touch the platform edge')
assert.equal(model.collides(21,500,[]),true,'rover footprint cannot cross platform boundary')
assert.equal(model.castRay(500,500,0,[wall],300),60,'ultrasonic ray reports first wall surface')
assert.equal(model.castRay(500,500,0,[],300),300,'ultrasonic ray respects maximum range')
assert.equal(model.visible({x:500,y:500,heading:0}, {x:600,y:500,w:40,h:40}, 150),true,'forward targets are visible')
assert.equal(model.visible({x:500,y:500,heading:0}, {x:400,y:500,w:40,h:40}, 150),false,'targets behind rover are not visible')
assert.equal(model.thermalAt({x:500,y:500,heading:0},[fire]).label,'FIRE ZONE','thermal estimate derives from fire in the world')

console.log('Simulation model checks passed.')
