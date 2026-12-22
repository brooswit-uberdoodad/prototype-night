// Tagged climbing on the tower's outside, with the engine's own survey and
// walking code over this game's world and catalog.
// node server/climb.test.cjs ENGINE_CHECKOUT
// The checkout is the engine commit staging/static-void-package.lock.json
// locks, with network/world/node_modules (ci/engine.sh). Every outer wall of the tower carries the same run of faces, so a
// ladder, vines or a brick face goes from the ground to the top of the tower:
// a climbable wall taller than three cubes, with a plain wall right beside it
// that only jumps and mantles. The stairs inside stay the way up. A climbable
// face's top is a ledge hang: letting go of Space there keeps hanging from the
// top edge, and holding it again climbs over.
'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const engine = path.resolve(process.argv[2] || '')
const engineWorld = path.join(engine, 'network/world')
assert(fs.existsSync(path.join(engineWorld, 'stage.cjs')), 'usage: node server/climb.test.cjs ENGINE_CHECKOUT')
const ts = require(path.join(engineWorld, 'node_modules/typescript'))
const game = path.join(__dirname, '..')
const lock = JSON.parse(fs.readFileSync(path.join(game, 'staging/static-void-package.lock.json'), 'utf8'))
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pn-climb-'))
require(path.join(engineWorld, 'stage.cjs')).stage(out, {rules: path.join(game, lock.rules),
  world: path.join(game, lock.world), catalog: path.join(game, lock.tiles)})
const program = ts.createProgram(['survey', 'walk'].map(f => out + '/src/' + f + '.ts'),
  {strict: true, skipLibCheck: true, target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, outDir: out + '/check'})
const errors = ts.getPreEmitDiagnostics(program)
assert.equal(errors.length, 0, ts.formatDiagnostics(errors, {getCanonicalFileName: f => f, getCurrentDirectory: () => out, getNewLine: () => '\n'}))
program.emit()
const survey = require(out + '/check/survey.js')
const walk = require(out + '/check/walk.js')
const {move, climbing, hanging, JUMP, HOLD} = walk

const catalog = JSON.parse(fs.readFileSync(path.join(game, lock.tiles), 'utf8'))
const kinds = {610: 'ladder', 611: 'vines', 612: 'brick'}
for (const id of Object.keys(kinds)) {
  const d = catalog.definitions.find(d => d.id === Number(id))
  assert(d && d.shape === 'block' && d.height === 3 && d.climb.join() === 's', kinds[id] + ' is a storey-tall block tagged on one side')
}
const world = JSON.parse(fs.readFileSync(path.join(game, lock.world), 'utf8'))
const tower = world.structures.find(s => s.tower)
assert.equal(world.tilesets[tower.tower.tileset].stairs.foot, 'stair-foot', 'the tower keeps its stairs')

// Face bits (walk.ts climbFaces) and the way out of a cell through each one.
const faces = [[1, 1, 0], [2, -1, 0], [4, 0, 1], [8, 0, -1]]
const notes = []
for (let index = 0; index < world.seeds.length; index++) {
  const seed = survey.seedFor('alpha', index)
  const chunks = new Map()
  for (let cz = -2; cz <= 1; cz++) for (let cx = -2; cx <= 1; cx++)
    chunks.set(cx + ':' + cz, survey.materialize('alpha', seed, cx, cz))
  const of = (x, z) => chunks.get(Math.floor(x / survey.size) + ':' + Math.floor(z / survey.size))
  const r = [...chunks.values()].flatMap(c => survey.towersOf(c).regions).find(r => r.name === tower.name) // a town's land is a region too
  assert(r, 'seed ' + index + ' streams the tower')
  const inTower = (x, z) => x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ
  const columns = (x, z) => {
    const payload = of(x, z)
    if (!payload || !inTower(x, z)) return undefined
    return {base: r.base, spans: survey.towersOf(payload).spans.get(x + ',' + z) ?? []}
  }
  const solid = (x, z) => { const payload = of(x, z); return !payload || survey.solidCells(payload).has(x + ',' + z) }
  const kindAt = new Map()
  for (const payload of chunks.values()) for (const c of JSON.parse(payload).cubes ?? [])
    if (kinds[c.id]) kindAt.set(c.x + ',' + c.z, kinds[c.id])

  // Every tagged face looks out of the tower, or onto a block that covers it:
  // nothing inside the tower is climbable.
  const outside = []
  for (let x = r.minX; x <= r.maxX; x++) for (let z = r.minZ; z <= r.maxZ; z++)
    for (const s of columns(x, z).spans) if (s.climb) for (const [bit, dx, dz] of faces) {
      if (!(s.climb & bit)) continue
      const nx = x + dx, nz = z + dz
      if (!inTower(nx, nz)) { if (s.lo === r.base) outside.push({x, z, dx, dz}); continue }
      assert(columns(nx, nz).spans.some(o => !o.ramp && o.lo <= s.lo && o.hi >= s.hi),
        'seed ' + index + ': a tagged face at ' + x + ',' + z + ' faces into the tower')
    }
  const top = r.base + r.storeys * r.storeyHeight
  // A tagged column runs from the ground to the top of the tower.
  const tagged = (x, z, dx, dz) => {
    const bit = faces.find(f => f[1] === -dx && f[2] === -dz)[0]
    const spans = columns(x, z).spans.filter(s => s.climb && (s.climb & bit)).sort((a, b) => a.lo - b.lo)
    let h = r.base
    for (const s of spans) if (s.lo === h) h = s.hi
    return h
  }
  // Walk up to a wall from the open ground and push into it with Space held.
  // With pause, Space is let go for that many ticks once the hands reach the top.
  const climbUp = (x, z, dx, dz, pause = 0) => {
    // Start in the middle of the ground cell just outside and walk in.
    let w = {x: x - dx, z: z - dz, y: 0, vy: 0, crouch: false, grip: 0}
    let climbed = 0, best = 0, hung = 0, paused = 0, rest
    for (let i = 0; i < 400; i++) {
      const letGo = hanging(w.grip) && paused < pause
      w = move(w, dx * 1000, dz * 1000, i === 0 ? JUMP | HOLD : letGo ? 0 : HOLD, solid, columns)
      if (letGo) { paused++; rest = w }
      if (climbing(w.grip)) climbed++
      if (hanging(w.grip)) hung++
      best = Math.max(best, inTower(walk.cellOf(w.x), walk.cellOf(w.z)) ? w.y - r.base : w.y)
      if (w.grip === 0 && inTower(walk.cellOf(w.x), walk.cellOf(w.z)) && w.vy === 0) break
    }
    return {w, climbed, best, hung, rest}
  }
  const seen = {}
  for (const f of outside) {
    const kind = kindAt.get(f.x + ',' + f.z)
    if (!kind || seen[kind]) continue
    if (solid(f.x + f.dx, f.z + f.dz) || columns(f.x + f.dx, f.z + f.dz)) continue
    assert.equal(tagged(f.x, f.z, -f.dx, -f.dz), top, 'seed ' + index + ': the ' + kind + ' at ' + f.x + ',' + f.z + ' runs up the whole tower')
    const {w, climbed} = climbUp(f.x, f.z, -f.dx, -f.dz)
    assert(climbed > 0, 'seed ' + index + ': climbs the ' + kind)
    assert(Math.abs(w.y - top) < 1e-9 && w.grip === 0 && inTower(walk.cellOf(w.x), walk.cellOf(w.z)),
      'seed ' + index + ': tops out on the wall above the ' + kind + ': ' + JSON.stringify(w))
    // The top is a hang: let go there and keep hanging, hold again and climb over.
    // Outside the tower feet count from the ground, which its base stands on.
    const held = climbUp(f.x, f.z, -f.dx, -f.dz, 20)
    assert(held.hung > 0 && hanging(held.rest.grip) && Math.abs(held.rest.y - (top - r.base - 2)) < 1e-9 && held.rest.vy === 0,
      'seed ' + index + ': letting go at the top of the ' + kind + ' hangs from the edge: ' + JSON.stringify(held.rest))
    assert(Math.abs(held.w.y - top) < 1e-9 && held.w.grip === 0, 'seed ' + index + ': holding again climbs over the ' + kind)
    // A plain wall beside it: the same push only jumps and falls back.
    for (const side of [1, -1]) {
      const px = f.x + (f.dz ? side : 0), pz = f.z + (f.dx ? side : 0)
      const plain = columns(px, pz)?.spans.filter(s => s.lo === r.base) ?? []
      if (!plain.length || plain.some(s => s.climb || s.ramp) || solid(px + f.dx, pz + f.dz) || columns(px + f.dx, pz + f.dz)) continue
      const p = climbUp(px, pz, -f.dx, -f.dz)
      assert.equal(p.climbed, 0, 'seed ' + index + ': the plain wall beside the ' + kind + ' is not climbed')
      assert(p.best < 2 && !inTower(walk.cellOf(p.w.x), walk.cellOf(p.w.z)), 'seed ' + index + ': the plain wall stops a jump: ' + JSON.stringify(p))
      seen[kind] = true
      break
    }
  }
  for (const kind of Object.values(kinds)) assert(seen[kind], 'seed ' + index + ': a ' + kind + ' climbed to the top beside a plain wall')
  notes.push('seed ' + index + ' (' + outside.length + ' outer faces, top ' + (top - r.base) + ' cubes)')
}
console.log('PASS climbing: ladders, vines and brick faces on the tower\'s outer walls only, each climbed from the ground to the top beside a plain wall that only jumps, the top a hang that needs Space held to climb over; ' + notes.join(', '))
