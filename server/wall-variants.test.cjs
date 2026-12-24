// Check the optional furnishing modules actually appear in reachable natural-wall blueprints.
// node server/wall-variants.test.cjs ENGINE_CHECKOUT
'use strict'
const assert = require('node:assert/strict'), path = require('node:path')
const {open} = require('./saved-room.cjs'), engine = process.argv[2], game = path.join(__dirname, '..')
assert(engine, 'usage: node server/wall-variants.test.cjs ENGINE_CHECKOUT')
const w = open(engine, game), {blueprint} = w.from('mason'), {shapeOf} = w.from('survey'), t = w.data.towns, set = t.tilesets.town
const names = ['postern-stores', 'postern-watch', 'postern-rest', 'rampart-signal', 'rampart-lookout']
const variants = names.map(name => { const v = set.tiles.find(t => t.name === name); assert.ok(v, name); return v })
const hits = Object.fromEntries(names.map(name => [name, 0])), moves = {}
for (const name of ['sentry', 'bulwark', 'rampart']) for (let seed = 1; seed <= 48; seed++) {
  const plan = t.structures[name], b = blueprint(set, plan, seed, shapeOf)
  assert.ok(b, `${name} ${seed} has a reachable blueprint`)
  // Non-rotating variants have four distinct furnishing cells, with central walking lanes free.
  for (const v of variants) for (let level = 0; level < plan.levels.length; level++) {
    if (!plan.levels[level].groups.includes(v.group)) continue
    for (let tx = 0; tx < plan.width; tx++) for (let tz = 0; tz < plan.depth; tz++) {
      const matches = v.rows.every((row, r) => [...row].every((c, x) => c === '.' ||
        b.cubes.some(p => p.id === set.legend[c].id && p.x === tx * 6 + x && p.z === tz * 6 + 5 - r && p.y === level * set.storeyHeight)))
      if (matches) hits[v.name]++
    }
  }
  for (const m of b.ways) moves[m.kind] = (moves[m.kind] ?? 0) + 1
}
assert.ok(Object.values(hits).every(n => n > 0), 'all five variants occur')
for (const kind of ['spiral', 'stairs', 'ladder']) assert.ok(moves[kind] > 0, `${kind} still occurs`)
console.log('PASS 144 reachable natural-wall layouts:', hits, 'connectors:', moves)
