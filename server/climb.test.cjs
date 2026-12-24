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
// The way down too: walking stops on top of the outer wall, and with crouch held
// it goes over that edge into a hang. In the towns, on foot off a crate and the
// side of a stair where that is a cube high or less, and no further. Off the face
// itself, partway up or hanging at the top, a fresh Space leaps straight out.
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
  world: require('./legacy-world.cjs')(path.join(game, lock.world)), catalog: path.join(game, lock.tiles)})
const program = ts.createProgram(['survey', 'walk'].map(f => out + '/src/' + f + '.ts'),
  {strict: true, skipLibCheck: true, target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, outDir: out + '/check'})
const errors = ts.getPreEmitDiagnostics(program)
assert.equal(errors.length, 0, ts.formatDiagnostics(errors, {getCanonicalFileName: f => f, getCurrentDirectory: () => out, getNewLine: () => '\n'}))
program.emit()
const survey = require(out + '/check/survey.js')
const walk = require(out + '/check/walk.js')
const {move, climbing, hanging, JUMP, HOLD, DUCK, SPRINT, STEP_OFF, SPENT, LOOSE, AWAY} = walk

const catalog = JSON.parse(fs.readFileSync(path.join(game, lock.tiles), 'utf8'))
const kinds = {610: 'ladder', 611: 'vines', 612: 'brick'}
for (const id of Object.keys(kinds)) {
  const d = catalog.definitions.find(d => d.id === Number(id))
  assert(d && d.shape === 'block' && d.height === 3 && d.climb.join() === 's', kinds[id] + ' is a storey-tall block tagged on one side')
}
const world = JSON.parse(fs.readFileSync(require('./legacy-world.cjs')(path.join(game, lock.world)), 'utf8'))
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
  // With pause, Space is let go for that many ticks once the hands reach the top,
  // and then pressed again.
  const climbUp = (x, z, dx, dz, pause = 0) => {
    // Start in the middle of the ground cell just outside and walk in.
    let w = {x: x - dx, z: z - dz, y: 0, vy: 0, crouch: false, grip: 0}
    let climbed = 0, best = 0, hung = 0, paused = 0, again = false, rest
    for (let i = 0; i < 400; i++) {
      const letGo = hanging(w.grip) && paused < pause
      w = move(w, dx * 1000, dz * 1000, i === 0 || again ? JUMP | HOLD : letGo ? 0 : HOLD, solid, columns)
      again = letGo && paused === pause - 1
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
    // The top is a hang, and the Space of the climb held on does nothing there.
    // Outside the tower feet count from the ground, which its base stands on.
    const {w: stays, climbed} = climbUp(f.x, f.z, -f.dx, -f.dz)
    assert(climbed > 0, 'seed ' + index + ': climbs the ' + kind)
    assert(hanging(stays.grip) && Math.abs(stays.y - (top - r.base - 2)) < 1e-9 && stays.vy === 0,
      'seed ' + index + ': hangs at the top of the ' + kind + ' with Space held on: ' + JSON.stringify(stays))
    // Let go there and keep hanging, press again and climb over.
    const held = climbUp(f.x, f.z, -f.dx, -f.dz, 20), w = held.w
    assert(held.hung > 0 && hanging(held.rest.grip) && Math.abs(held.rest.y - (top - r.base - 2)) < 1e-9 && held.rest.vy === 0,
      'seed ' + index + ': letting go at the top of the ' + kind + ' hangs from the edge: ' + JSON.stringify(held.rest))
    assert(Math.abs(w.y - top) < 1e-9 && w.vy === 0 && w.grip === 0 && inTower(walk.cellOf(w.x), walk.cellOf(w.z)),
      'seed ' + index + ': a fresh Space climbs over the ' + kind + ' onto the wall above it: ' + JSON.stringify(w))
    // Up there the way back out is a drop of the whole tower: walking and
    // sprinting stop at the edge, crouch goes over it into a hang from the
    // edge, which a fresh Space climbs again and the next crouch lets go of.
    const out = (from, act, ticks) => {
      let s = from
      for (let i = 0; i < ticks; i++) s = move(s, f.dx * 1000, f.dz * 1000, act, solid, columns)
      return s
    }
    for (const act of [0, SPRINT]) {
      const s = out(w, act, 60)
      assert(s.y === w.y && s.vy === 0 && s.grip === 0, 'seed ' + index + ': stops on top of the ' + kind + ': ' + JSON.stringify(s))
    }
    let s = w, sunk = 0
    for (let i = 0; i < 80; i++) {
      const n = move(s, f.dx * 1000, f.dz * 1000, DUCK, solid, columns)
      if (inTower(walk.cellOf(n.x), walk.cellOf(n.z)) === inTower(walk.cellOf(s.x), walk.cellOf(s.z))) sunk = Math.max(sunk, s.y - n.y)
      s = n
    }
    assert(hanging(s.grip) && s.crouch && s.vy === 0 && Math.abs(s.y - (top - r.base - 2)) < 1e-9, 'seed ' + index + ': crouch goes over the edge into a hang: ' + JSON.stringify(s))
    assert(sunk <= walk.MANTLE_SPEED * walk.TICK_SECONDS + 1e-9, 'seed ' + index + ': lowered, not dropped: ' + sunk)
    const let_go = move(move(s, 0, 0, 0, solid, columns), 0, 0, DUCK, solid, columns)
    assert(!hanging(let_go.grip) && !climbing(let_go.grip), 'seed ' + index + ': the next crouch lets go')
    let up = s
    for (let i = 0; i < 60 && (up.grip || up.vy !== 0 || i < 1); i++) up = move(up, -f.dx * 1000, -f.dz * 1000, i ? HOLD : JUMP | HOLD, solid, columns)
    assert(up.grip === 0 && Math.abs(up.y - top) < 1e-9, 'seed ' + index + ': a fresh Space climbs back over: ' + JSON.stringify(up))
    // Partway up, Space let go and pressed again leaps straight out from the
    // face; only let go, it holds on a moment more and drops. At the top, with
    // the back to the edge, Space leaps out too.
    let part = {x: f.x + f.dx, z: f.z + f.dz, y: 0, vy: 0, crouch: false, grip: 0}
    for (let i = 0; i < 40; i++) part = move(part, -f.dx * 1000, -f.dz * 1000, i === 0 ? JUMP | HOLD : HOLD, solid, columns)
    assert(climbing(part.grip) && part.y > 2, 'seed ' + index + ': partway up the ' + kind)
    const slack = move(part, 0, 0, 0, solid, columns)
    assert(climbing(slack.grip) && slack.y === part.y, 'seed ' + index + ': still on the ' + kind + ' just after letting go')
    let drops = part
    for (let i = 0; i <= LOOSE; i++) drops = move(drops, 0, 0, 0, solid, columns)
    assert(drops.grip === SPENT && drops.x === part.x && drops.z === part.z, 'seed ' + index + ': then drops off the ' + kind)
    for (const [of, act] of [[slack, JUMP | HOLD], [held.rest, JUMP | HOLD | AWAY]]) {
      let s = of
      for (let i = 0; i < 6; i++) s = move(s, 0, 0, i === 0 ? act : HOLD, solid, columns)
      const outward = (s.x - of.x) * f.dx + (s.z - of.z) * f.dz, along = Math.abs((s.x - of.x) * f.dz + (s.z - of.z) * f.dx)
      // A hang gives back all that the ground does, so the hands are free again after it.
      assert(s.grip === (of === slack ? SPENT : 0) && s.vy < 0 && outward > 1.5 && along < 1e-9, 'seed ' + index + ': leaps straight off the ' + kind + ': ' + JSON.stringify([of, s]))
    }
    // Facing it, a fresh press jumps up off the block below the edge, and with
    // Space held from there on the hands climb on over the top.
    const facing = move(held.rest, 0, 0, JUMP | HOLD, solid, columns)
    assert(!hanging(facing.grip) && facing.vy > 0 && facing.y > held.rest.y, 'seed ' + index + ': facing the edge, a fresh Space jumps up: ' + JSON.stringify(facing))
    const still = move(stays, 0, 0, HOLD, solid, columns)
    assert(hanging(still.grip) && still.y === stays.y, 'seed ' + index + ': Space held since the catch only hangs: ' + JSON.stringify(still))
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
// The towns' own straight stair and crates, from their tiles in the pack: off a
// crate, a cube high, on foot, and off the side of the stair where it is a cube
// high or less, but not further up it.
const town = world.towns.tilesets.town, definition = id => catalog.definitions.find(d => d.id === id)
const room = name => {
  const spans = new Map()
  town.tiles.find(t => t.name === name).rows.forEach((row, z) => [...row].forEach((c, x) => {
    const {id, y = 0, tall = 1, under} = town.legend[c] ?? {}, shape = id && definition(id).shape
    spans.set(x + ',' + z, [{lo: -.25, hi: 0}, ...under ? [{lo: 0, hi: y}] : [],
      ...shape === 'ramp' ? [{lo: y, hi: y + 1, ramp: {x, z, dx: 0, dz: 1}}] : shape === 'block' ? [{lo: y, hi: y + tall * definition(id).height}] : []])
  }))
  return (x, z) => spans.has(x + ',' + z) ? {base: 0, spans: spans.get(x + ',' + z)} : undefined
}
const off = (of, x, z, y, dx, act) => {
  let s = move({x, z, y, vy: 0, crouch: false, grip: 0}, 0, 0, 0, () => false, of)
  assert(s.y === y && s.vy === 0, 'stands on it: ' + JSON.stringify(s))
  for (let i = 0; i < 30; i++) s = move(s, dx * 1000, 0, act, () => false, of)
  return s
}
const open = {crates: room('crates'), stair: room('stair-foot')}
const crate = [0, 1, 2, 3, 4, 5].flatMap(x => [0, 1, 2, 3, 4, 5].map(z => [x, z])).find(([x, z]) => open.crates(x, z).spans.some(s => s.hi === 1))
const steps = [0, 1, 2, 3, 4, 5].filter(z => open.stair(3, z).spans.some(s => s.ramp)).sort((a, b) => a - b)
assert(crate && steps.length === town.storeyHeight, 'a crate a cube high, and a stair of one step a cell')
for (const act of [0, SPRINT]) {
  const s = off(open.crates, ...crate, 1, 1, act)
  assert(s.y === 0 && s.vy === 0, 'off a crate: ' + JSON.stringify(s))
  for (const z of steps) {
    const y = open.stair(3, z).spans.find(s => s.ramp).lo + .5, s = off(open.stair, 3, z, y, 1, act)
    if (y <= STEP_OFF) assert(s.y === 0 && s.x > 4, 'off the side of the stair ' + y + ' up: ' + JSON.stringify(s))
    else assert(s.y === y && s.x < 4, 'stops on the stair ' + y + ' up: ' + JSON.stringify(s))
  }
}
console.log('PASS climbing: ladders, vines and brick faces on the tower\'s outer walls only, each climbed from the ground to the top beside a plain wall that only jumps, the top a hang that needs a fresh Space to climb over, an edge that walking and sprinting stop at and crouch goes over into a hang, a fresh press of Space a leap straight out, partway up or with the back to the edge; off a crate and the low steps of a town\'s stair on foot, not off its high ones; ' + notes.join(', '))
