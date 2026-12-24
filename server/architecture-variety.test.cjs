// Actual themed plans must be reachable and structurally supported on every tested seed.
'use strict'
const assert = require('node:assert/strict'), path = require('node:path')
const {open} = require('./saved-room.cjs')
const engine = process.argv[2], game = path.join(__dirname, '..')
assert(engine, 'usage: node server/architecture-variety.test.cjs ENGINE_CHECKOUT')
const w = open(engine, game), {blueprint} = w.from('mason'), {shapeOf,spanOf} = w.from('survey')
const {Support} = w.from('support'), {blockOf} = w.from('towns'), towns = w.data.towns, set = towns.tilesets.town
const results = {}
let iron = 0, timber = 0
for (const [name, plan] of Object.entries(towns.structures)) {
  const unique = new Set(); let ledges = 0, bars = 0
  for (let seed = 1; seed <= 8; seed++) {
    const b = blueprint(set, plan, seed, shapeOf)
    assert(b, `${name} seed ${seed} has reachable rooms and connectors`)
    unique.add(JSON.stringify(b.cubes))
    const map = new Map(), key = (x,z) => x+','+z
    const parts = b.cubes.map(c => ({...c,...spanOf(c),...blockOf(towns,0,c.id),there:true}))
    for (const c of parts) { const k = key(c.x,c.z), a = map.get(k) ?? []; a.push(c); map.set(k,a) }
    const support = new Support((x,z) => map.get(key(x,z)) ?? [], () => 0)
    assert(parts.every(c => support.stands(c)), `${name} seed ${seed} unsupported block`)
    ledges += b.cubes.filter(c => shapeOf(c.id).ledge).length
    bars += b.cubes.filter(c => shapeOf(c.id).beam).length
    iron += b.cubes.filter(c => c.id>=900 && c.id<=904).length
    timber += b.cubes.filter(c => c.id>=784 && c.id<=788).length
  }
  assert(ledges>0, `${name} provides real ledge tiles`)
  results[name] = {layouts:unique.size, ledges, bars}
}
assert(iron>0 && timber>0, 'the seeded layouts contain both kinds of overhead traversal')
console.log('PASS architecture: 176 supported reachable blueprints', results, {iron,timber})
