// Build the authoritative grid from this game's serialized settings, never engine defaults.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {join, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'

if (process.argv.length !== 4) throw Error('usage: node tools/build-hosted.mjs ENGINE_ROOT NEW_OUTPUT')
const game = fileURLToPath(new URL('../', import.meta.url))
const engine = resolve(process.argv[2]), out = resolve(process.argv[3])
const read = path => readFileSync(join(game, path), 'utf8')
const generator = 'Packages/com.brooswit.staticvoid/Runtime/SeededDungeonGenerator.cs'
assert.equal(read(generator), readFileSync(join(engine, generator), 'utf8'))
const guid = read('Assets/Scripts/PrototypeNightBootstrap.cs.meta').match(/^guid: ([a-f0-9]{32})$/m)[1]
const blocks = read('Assets/Scenes/PrototypeNight.unity').split(/^--- /m)
  .filter(block => block.startsWith('!u!114 ') && block.includes('guid: ' + guid + ','))
assert.equal(blocks.length, 1, 'expected one scene bootstrap')
const parameters = ['seed', 'width', 'height', 'roomCount'].map(name => {
  const lines = blocks[0].split('\n').filter(line => line.startsWith('  ' + name + ':'))
  assert.equal(lines.length, 1, 'missing or duplicate ' + name)
  const value = lines[0].split(':')[1].trim()
  assert.match(value, /^(0|[1-9][0-9]*)$/)
  return value
})
execFileSync('bash', [join(engine, 'network/hosted/build.sh'), out, ...parameters, join(game, 'network/encounter.ts')], {stdio:'inherit'})
const grid = createRequire(import.meta.url)(join(out, 'grid-check/grid.js'))
assert.equal(grid.seed, Number(parameters[0]))
assert.deepEqual(grid.spawn, {x:7, y:5})
assert.equal(grid.step(grid.spawn, -1, 0), undefined)
console.log('Game scene and hosted grid match')
