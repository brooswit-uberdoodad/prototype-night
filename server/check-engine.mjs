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
assert(lock.world, 'the lock names no world pack')
JSON.parse(readFileSync(join(game, lock.world)))
console.log('PASS engine lock, package pin, tile catalog and world pack')
