// Ground too steep to stand on (server/world.json terrain.steep) cuts no place
// off, in any of this game's worlds: from where people start, every current town
// and lodge within R cells is reached and left again, nobody who can get
// somewhere is stuck there, and on the coast worlds the snow is still reached.
// It goes by the pinned engine's own ground, solid cells and slope rule.
// node server/steep.test.cjs ENGINE_CHECKOUT [SEED]
'use strict'
const assert = require('node:assert/strict')
const {execFile} = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const engine = path.resolve(process.argv[2] || '')
const world = path.join(engine, 'network/world')
assert(fs.existsSync(path.join(world, 'stage.cjs')), 'usage: node server/steep.test.cjs ENGINE_CHECKOUT [SEED]')
const game = path.join(__dirname, '..')
const lock = JSON.parse(fs.readFileSync(path.join(game, 'staging/static-void-package.lock.json'), 'utf8'))
const pack = JSON.parse(fs.readFileSync(path.join(game, lock.world), 'utf8'))
assert(pack.terrain.steep > 0, 'the world pack says how steep ground may be')
const coasts = pack.terrain.profile.seeds

if (!process.argv[3]) {
  // A process for each world, three at a time.
  const left = [...pack.seeds]
  const next = () => {
    const seed = left.shift()
    if (seed !== undefined) execFile(process.execPath, [__filename, engine, String(seed)], (error, said, wrong) => {
      if (error) { console.error(wrong); process.exit(1) }
      process.stdout.write(said)
      next()
    })
  }
  for (let i = 0; i < 3; i++) next()
  return
}

const seed = +process.argv[3], ts = require(path.join(world, 'node_modules/typescript'))
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pn-steep-'))
process.on('exit', () => fs.rmSync(out, {recursive:true, force:true}))
require(path.join(world, 'stage.cjs')).stage(out, {rules:path.join(game, lock.rules),
  world:path.join(game, lock.world), catalog:path.join(game, lock.tiles)})
ts.createProgram([out + '/src/survey.ts', out + '/src/walk.ts'],
  {skipLibCheck:true, target:ts.ScriptTarget.ES2020, module:ts.ModuleKind.CommonJS, outDir:out + '/check'}).emit()
const survey = require(out + '/check/survey.js'), {bars} = require(out + '/check/walk.js')

const {size} = survey, chunks = 14, R = chunks * size, N = 2 * R // R: 448 cells, past the first snow
const at = (x, z) => (z + R) * N + x + R, inside = (x, z) => x >= -R && x < R && z >= -R && z < R
const height = new Float32Array(N * N), steep = new Uint8Array(N * N), blocked = new Uint8Array(N * N), places = []
for (let cz = -chunks; cz < chunks; cz++) for (let cx = -chunks; cx < chunks; cx++) {
  const payload = survey.materialize('alpha', seed, cx, cz), ground = survey.surfaceOf(payload), solid = survey.solidCells(payload)
  for (const r of JSON.parse(payload).regions)
    if (Math.floor(r.minX / size) === cx && Math.floor(r.minZ / size) === cz) places.push(r)
  for (let z = cz * size; z < (cz + 1) * size; z++) for (let x = cx * size; x < (cx + 1) * size; x++) {
    const g = survey.gradeAt(ground, x, z)
    height[at(x, z)] = g.y; steep[at(x, z)] = g.steep ? 1 : 0; blocked[at(x, z)] = solid.has(x + ',' + z) ? 1 : 0
  }
}

const solid = (x, z) => !inside(x, z) || !!blocked[at(x, z)], columns = () => undefined
const slopes = (x, z) => inside(x, z) ? {y:height[at(x, z)], steep:!!steep[at(x, z)]} : undefined
let start
for (let r = 0; !start; r++) for (let x = -r; x <= r && !start; x++) for (let z = -r; z <= r && !start; z++)
  if (!solid(x, z) && !steep[at(x, z)]) start = [x, z]
// Every cell with a way from the start by the rule (back: to the start), or by the walls alone.
const spread = (rule, back) => {
  const seen = new Uint8Array(N * N), queue = [start]
  seen[at(...start)] = 1
  for (const [x, z] of queue) for (const [a, b] of [[x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]]) {
    if (solid(a, b) || seen[at(a, b)]) continue
    if (rule && (back ? bars(slopes, columns, solid, 0, a, b, x, z) : bars(slopes, columns, solid, 0, x, z, a, b))) continue
    seen[at(a, b)] = 1
    queue.push([a, b])
  }
  return seen
}
const walls = spread(false), there = spread(true), back = spread(true, true)

let reached = 0; const destinations = new Set()
for (const p of places) {
  let open = 0, both = 0
  for (let z = p.minZ - 2; z <= p.maxZ + 2; z++) for (let x = p.minX - 2; x <= p.maxX + 2; x++)
    if (inside(x, z) && walls[at(x, z)]) { open++; if (there[at(x, z)] && back[at(x, z)]) both++ }
  if (!open) continue // cut by the edge of what is looked at
  assert(both, `seed ${seed}: ${p.name} at ${p.minX},${p.minZ} can't be reached and left`)
  reached++; destinations.add(p.name)
}
for (const name of [...pack.towns.towns.map(t => t.name), ...pack.structures.filter(t => t.tower && !t.groundOnly).map(t => t.name)])
  assert(destinations.has(name), `seed ${seed}: required current destination ${name} is absent or unreachable`)
let snow = Infinity, cells = 0, cliffs = 0
for (let z = -R; z < R; z++) for (let x = -R; x < R; x++) {
  const i = at(x, z)
  if (!walls[i]) continue
  cells++; cliffs += steep[i]
  assert(!there[i] || back[i], `seed ${seed}: somebody at ${x},${z} can't get away`)
  if (there[i] && !steep[i] && coasts.includes(seed) && survey.landAt(seed, x, z).biome === 'snow') snow = Math.min(snow, Math.hypot(x, z))
}
if (coasts.includes(seed)) assert(snow < 260, `seed ${seed}: no snow to stand on near by`)
console.log(`PASS steep ground: seed ${seed}: ${reached} places reached and left, nobody stuck, ${(100 * cliffs / cells).toFixed(1)}% too steep` +
  (coasts.includes(seed) ? `, snow ${Math.round(snow)} cells away` : ''))
