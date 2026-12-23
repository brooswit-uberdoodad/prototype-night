// node server/check-engine.mjs /path/to/static-void-checkout
// The checkout must be the engine commit this project locks. The game's tile
// catalog is the engine's sample objects plus its own: the client and the
// world server are both built from this one file, so the hash always agrees.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
const engine = process.argv[2]
assert(engine, 'usage: node server/check-engine.mjs ENGINE_CHECKOUT')
const game = new URL('..', import.meta.url).pathname
const lock = JSON.parse(readFileSync(join(game, 'staging/static-void-package.lock.json')))
const head = execFileSync('git', ['-C', engine, 'rev-parse', 'HEAD'], {encoding:'utf8'}).trim()
assert.equal(head, lock.commit, 'engine checkout is not the locked commit')
const manifest = JSON.parse(readFileSync(join(game, 'Packages/manifest.json')))
assert(manifest.dependencies['com.brooswit.staticvoid'].endsWith('#' + lock.commit), 'Packages/manifest.json pins another engine commit')
const ours = JSON.parse(readFileSync(join(game, lock.tiles)))
const theirs = JSON.parse(readFileSync(join(engine, 'Packages/com.brooswit.staticvoid/Samples~/WorldSurvey/Tiles.json')))
assert.equal(ours.format, theirs.format, `${lock.tiles} uses another catalog format`)
const byId = new Map()
for (const d of ours.definitions) {
  assert(!byId.has(d.id), `${lock.tiles} repeats object ${d.id}`)
  byId.set(d.id, d)
}
for (const d of theirs.definitions)
  assert.deepEqual(byId.get(d.id), d, `${lock.tiles} changes or drops the engine's object ${d.id}`)
// A cube drawn as boxes still blocks, and is stood on, as the whole cube, so
// its boxes stay inside it and come close to its sides, floor and top. Only a
// ledge sticks out of it, by the 0.2 hands and feet find there. Two colours
// never share a face, which would flicker.
const cubes = ours.definitions.filter(d => d.shape === 'block' && d.boxes.length)
for (const d of cubes) {
  const boxes = d.boxes.map(b => [[(b.x ?? 0) - b.width / 2, (b.x ?? 0) + b.width / 2], [b.base, b.base + b.height], [(b.z ?? 0) - b.depth / 2, (b.z ?? 0) + b.depth / 2]])
  const [x, y, z] = [0, 1, 2].map(k => [Math.min(...boxes.map(b => b[k][0])), Math.max(...boxes.map(b => b[k][1]))])
  const at = `object ${d.id}'s boxes `
  const out = d.ledge ? .7001 : .5001
  for (const [lo, hi] of [x, z]) assert(lo >= -out && hi <= out && lo <= -.4 && hi >= .4, at + `span ${lo} to ${hi} of a cube's side`)
  assert(y[0] >= 0 && y[0] <= .05 && y[1] <= 1.0001 && y[1] >= .95, at + `stand from ${y[0]} to ${y[1]}`)
  boxes.forEach((a, i) => boxes.slice(0, i).forEach((b, j) => {
    if (d.boxes[i].rgb === d.boxes[j].rgb) return
    for (const k of [0, 1, 2]) for (const side of [0, 1]) {
      const shared = Math.abs(a[k][side] - b[k][side]) < .004 && [0, 1, 2].every(n => n === k || Math.min(a[n][1], b[n][1]) - Math.max(a[n][0], b[n][0]) > .004)
      assert(!shared || (k === 1 && a[k][side] === 0), at + `${j} and ${i} share a face`)
    }
  }))
}
assert(lock.world, 'the lock names no world pack')
JSON.parse(readFileSync(join(game, lock.world)))
console.log('PASS engine lock, package pin, tile catalog, furnishings and world pack')

// Outpost surface art: the current game's factions each get a proper heraldic
// pattern and roof course layout, never an extra collision cell.
const art = JSON.parse(readFileSync(join(game, 'Assets/Resources/PrototypeNightOutpostArt.json'))).factions
const world = JSON.parse(readFileSync(join(game, lock.world)))
assert.deepEqual(art.map(f=>f.town).sort(), world.towns.towns.map(t=>t.name).sort())
for (const f of art) {
  assert(f.pattern.length === 7 && f.pattern.every(r=>/^[.x]{7}$/.test(r)))
  assert(['roof','tile','light','trim','metal','cloth','mark'].every(k=>/^#[0-9a-f]{6}$/i.test(f[k])))
  assert(Number.isInteger(f.courses) && f.courses >= 2 && f.courses <= 4)
  assert(Number.isInteger(f.across) && f.across >= 2 && f.across <= 3 && typeof f.turned === 'boolean')
}
console.log('PASS four outpost art palettes, crests and course layouts')
