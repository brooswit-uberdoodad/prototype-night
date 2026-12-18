// node server/check-engine.mjs /path/to/static-void-checkout
// The Unity client and the world server must use the same tile catalog, and the
// checkout must be the engine commit this project locks.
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
const ours = readFileSync(join(game, lock.tiles))
const theirs = readFileSync(join(engine, 'Packages/com.brooswit.staticvoid/Samples~/WorldSurvey/Tiles.json'))
assert(ours.equals(theirs), `${lock.tiles} differs from the engine's Tiles.json`)
console.log('PASS engine lock, package pin and tile catalog agree')
