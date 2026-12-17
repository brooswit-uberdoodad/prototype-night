// Build the authoritative grid from this game's serialized settings, never engine defaults.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdtempSync, readFileSync, rmdirSync, unlinkSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {createRequire} from 'node:module'
import {join, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'

const profile = process.env.PROTOTYPE_NIGHT_PRIVATE_LAYOUT
if (profile !== undefined && (profile !== 'split-gallery' || process.env.PROTOTYPE_NIGHT_CHANNEL !== 'private-lan'))
  throw Error('Unknown or incompatible private dungeon layout')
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
if (profile) {
  assert.deepEqual(parameters, ['20261214', '24', '24', '6'])
  assert.deepEqual(blocks[0].split('\n').filter(line => line.startsWith('  tileSize:')), ['  tileSize: 2'])
  const seeds = [...read('Assets/Scripts/PrototypeNightBootstrap.cs')
    .matchAll(/^ +private const int SplitGallerySeed = ([1-9][0-9]*);$/gm)]
  assert.equal(seeds.length, 1)
  parameters[0] = seeds[0][1]
}
function compile(rules) {
  const mode = profile ? ['--private-lan-objective'] : []
  execFileSync('bash', [join(engine, 'network/hosted/build.sh'), out, ...parameters, rules, ...mode], {stdio:'inherit'})
}
if (profile) {
  // Swap only the authored landmark and replay trigger in this private copy.
  // Keep the original seed's source (including its inline source map) intact.
  let galleryRules = read('network/encounter.ts')
  function project(before,after) {
    assert.equal(galleryRules.split(before).length,2,'unexpected encounter source')
    galleryRules = galleryRules.replace(before,()=>after)
  }
  project(`const plinth = {x:18,y:5};
const hasPlinth = seed === 20261214 && safe(plinth.x,plinth.y);`,
    `const plinth = {x:19,y:8};
const hasPlinth = seed === 20262426 && safe(plinth.x,plinth.y);`)
  project('const eastCourt = (p:Tile) => p.x >= 15 && p.x <= 22 && p.y >= 2 && p.y <= 8;', '')
  project(`export function nextEntity(origin:Tile, requester:Tile, occupied:Tile[]) {
  if (hasPlinth && eastCourt(requester) && !occupied.some(sentinel))
    return {...plinth,health:5};`,
    'function nextSlime(origin:Tile, requester:Tile, occupied:Tile[]) {')
  const dir = mkdtempSync(join(tmpdir(),'pn-gallery-'))
  const file = join(dir,'encounter.ts')
  writeFileSync(file, galleryRules + '\n' + read('network/gallery-objective.ts'), {flag:'wx'})
  try { compile(file) } finally { unlinkSync(file); rmdirSync(dir) }
} else {
  compile(join(game, 'network/encounter.ts'))
}
const grid = createRequire(import.meta.url)(join(out, 'grid-check/grid.js'))
assert.equal(grid.seed, Number(parameters[0]))
if (profile) {
  assert.equal(grid.seed, 20262426)
  for (let y=8;y<=11;y++) assert(grid.safe(19,y))
  for (let x=9;x<=19;x++) assert(grid.safe(x,17))
  for (let y=11;y<=17;y++) assert(grid.safe(9,y) && grid.safe(19,y))
  assert.deepEqual(grid.spawn, {x:9, y:11})
  assert.deepEqual(grid.step(grid.spawn, 1, 0), {x:10, y:11})
} else {
  assert.deepEqual(grid.spawn, {x:7, y:5})
  assert.equal(grid.step(grid.spawn, -1, 0), undefined)
}
console.log('Game scene and hosted grid match')
