// The lodge: the ledge courses round its outside and the beams under its ceilings, with the engine's own
// survey and walking code over this game's world and catalog.
// node server/ledges.test.cjs ENGINE_CHECKOUT
// The checkout is the engine commit staging/static-void-package.lock.json locks, with
// network/world/node_modules (ci/engine.sh). On every seed a jump from the ground takes the lowest course,
// hands go right round on it both ways, past every corner, and one let go from the course above is held by
// the one below; a jump from the floor takes a beam, and hands go along all that hang together. NPCs go along its
// walls the same way. What not every lodge has (corner rungs, window sills, an alcove, an opening upstairs, a hole in
// the floor there) is found and used on some seed. The heights are read off the building, so its tiles can be drawn
// anew without touching this.
'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const engine = path.resolve(process.argv[2] || '')
const engineWorld = path.join(engine, 'network/world')
assert(fs.existsSync(path.join(engineWorld, 'stage.cjs')), 'usage: node server/ledges.test.cjs ENGINE_CHECKOUT')
const ts = require(path.join(engineWorld, 'node_modules/typescript'))
const game = path.join(__dirname, '..')
const lock = JSON.parse(fs.readFileSync(path.join(game, 'staging/static-void-package.lock.json'), 'utf8'))
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pn-ledges-'))
require(path.join(engineWorld, 'stage.cjs')).stage(out, {rules: path.join(game, lock.rules),
  world: path.join(game, lock.world), catalog: path.join(game, lock.tiles)})
const program = ts.createProgram(['survey', 'walk', 'tower'].map(f => out + '/src/' + f + '.ts'),
  {strict: true, skipLibCheck: true, target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, outDir: out + '/check'})
const errors = ts.getPreEmitDiagnostics(program)
assert.equal(errors.length, 0, ts.formatDiagnostics(errors, {getCanonicalFileName: f => f, getCurrentDirectory: () => out, getNewLine: () => '\n'}))
program.emit()
const survey = require(out + '/check/survey.js')
const walk = require(out + '/check/walk.js')
const {looseEnds} = require(out + '/check/tower.js')
const {move, hanging, slung, handsOn, JUMP, HOLD, DUCK, HANG, SLUNG, HANG_REACH, BEAM_HANG, BODY, LIP, RADIUS, SHIMMY_SPEED, TICK_SECONDS} = walk

// Ways NPCs find and walk, as the engine's own tests do.
const {leaps, findPath, who, go: walkWay} = require(path.join(engineWorld, 'leaps.test.cjs'))

const catalog = JSON.parse(fs.readFileSync(path.join(game, lock.tiles), 'utf8'))
const byId = new Map(catalog.definitions.map(d => [d.id, d]))
const world = JSON.parse(fs.readFileSync(path.join(game, lock.world), 'utf8'))
const lodge = world.structures.find(s => s.name === 'lodge')
assert(lodge?.tower && world.tilesets[lodge.tower.tileset], 'the lodge is generated like the tower')

// Every ledge and beam of the catalog can be paid for in a town, so its buildings can have them too. One that is
// drawn from boxes is drawn as far out as the hands hold it.
for (const d of catalog.definitions.filter(d => d.ledge || d.beam)) {
  assert(world.towns.blocks[d.id], 'object ' + d.id + ' has no price in towns.blocks')
  if (d.ledge?.corner) assert.deepEqual([byId.get(d.ledge.corner)?.ledge?.base, byId.get(d.ledge.corner)?.ledge?.height], [d.ledge.base, d.ledge.height], 'object ' + d.id + ' goes round a corner at its own height')
  for (const side of d.ledge?.sides ?? []) if (d.boxes.length) {
    const reach = Math.max(...d.boxes.map(b => ({n: (b.z ?? 0) + b.depth / 2, s: b.depth / 2 - (b.z ?? 0), e: (b.x ?? 0) + b.width / 2, w: b.width / 2 - (b.x ?? 0)})[side]))
    assert(Math.abs(reach - 0.5 - LIP) < 0.05, 'object ' + d.id + ' is drawn ' + reach + ' out to ' + side)
  }
}

const face = [1, 2, 4, 8], step = [[1, 0], [-1, 0], [0, 1], [0, -1]] // walk.ts climbFaces: +x, -x, +z, -z
const outOf = w => step[handsOn(w.grip) - HANG - 1], says = v => JSON.stringify(v), near = (a, b) => Math.abs(a - b) < 0.001
// A Rogue of the towns, whose skills let it use its hands, and somebody with none who is told to.
const rogue = world.towns.towns.flatMap(t => t.units).find(u => u.skills?.wallrun && u.skills.feather)?.skills
assert(rogue, 'some unit of a town has the skills for it')
const climbers = [who(rogue.wallrun, rogue.feather), who(0)]
const kinds = {rungs: 0, sills: 0, alcoves: 0, openings: 0, wells: 0}, notes = []
for (let index = 0; index < world.seeds.length; index++) {
  const seed = survey.seedFor('alpha', index), at = 'seed ' + index + ': ', chunks = new Map()
  for (let cz = -5; cz <= 4; cz++) for (let cx = -5; cx <= 4; cx++) chunks.set(cx + ':' + cz, survey.materialize('alpha', seed, cx, cz))
  const of = (x, z) => chunks.get(Math.floor(x / survey.size) + ':' + Math.floor(z / survey.size))
  const r = [...chunks.values()].flatMap(c => survey.towersOf(c).regions).find(r => r.name === 'lodge')
  assert(r, at + 'streams the lodge')
  const inside = (x, z) => x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ
  const spansAt = (x, z) => inside(x, z) ? survey.towersOf(of(x, z)).spans.get(x + ',' + z) ?? [] : []
  const columns = (x, z) => inside(x, z) ? {base: r.base, spans: spansAt(x, z)} : undefined
  const solid = (x, z) => { const payload = of(x, z); return !payload || survey.solidCells(payload).has(x + ',' + z) }
  const cubes = [...new Map([...chunks.values()].flatMap(c => JSON.parse(c).cubes ?? []).filter(c => inside(c.x, c.z)).map(c => [[c.x, c.y, c.z, c.id].join(), c])).values()]
  const shapeOf = id => { const d = byId.get(id); return d?.shape && {shape: d.shape, height: d.shape === 'block' ? d.height : 1, climb: d.climb, ledge: d.ledge, beam: d.beam} }
  assert.deepEqual(looseEnds(cubes, shapeOf), [], at + 'no beam ends in the air')

  // Ledges on the outer wall, by how high over the ground they are.
  const shell = []
  for (let x = r.minX; x <= r.maxX; x++) for (let z = r.minZ; z <= r.maxZ; z++) {
    step.forEach(([dx, dz], s) => {
      if (inside(x + dx, z + dz)) return
      for (const span of spansAt(x, z)) if (span.lip && span.lip.faces & face[s]) shell.push({x, z, dx, dz, top: span.lip.hi - r.base})
    })
  }
  // Those over one another on one side of a cell.
  const stacks = new Map()
  for (const l of shell) { const k = [l.x, l.z, l.dx, l.dz].join(); if (!stacks.has(k)) stacks.set(k, []); stacks.get(k).push(l) }
  for (const s of stacks.values()) s.sort((a, b) => a.top - b.top)
  const stackOf = l => stacks.get([l.x, l.z, l.dx, l.dz].join())
  // Rungs are four and more, each a jump over the last.
  const runs = s => s.reduce((all, l) => (all.length && l.top - all.at(-1).at(-1).top < 1.2 ? all.at(-1).push(l) : all.push([l]), all), [])
  const close = l => runs(stackOf(l)).some(run => run.length >= 4 && run.includes(l))
  const count = new Map(), around = 2 * (r.maxX - r.minX + r.maxZ - r.minZ + 2)
  for (const l of shell) count.set(l.top, (count.get(l.top) ?? 0) + 1)
  // An alcove's own ledges look into it and are not of the shell: a few cells of a course may be missing.
  const courses = [...count].filter(([, n]) => n > around * 0.6).map(([top]) => top).sort((a, b) => a - b)
  assert(courses.length >= 2 && courses[0] > 2 && courses[0] < 3.2, at + 'courses at ' + says([...count]))
  const free = l => { for (let i = 1; i <= 3; i++) if (solid(l.x + l.dx * i, l.z + l.dz * i)) return false; return true }
  const from = (top, ok = () => true) => shell.filter(l => l.top === top && free(l) && ok(l))
  // Feet over the ground: in the lodge's own cells, an alcove among them, they count from the world's.
  const high = w => inside(walk.cellOf(w.x), walk.cellOf(w.z)) ? w.y - r.base : w.y
  const holds = (w, top) => hanging(w.grip) && !slung(w.grip) && near(high(w), top - HANG_REACH)
  // On foot up to the wall and one jump at it.
  const jumpAt = l => {
    let w = {x: l.x + 2 * l.dx, z: l.z + 2 * l.dz, y: 0, vy: 0, crouch: false, grip: 0}
    for (let i = 0; i < 40 && !hanging(w.grip); i++) w = move(w, -l.dx * 1000, -l.dz * 1000, i === 12 ? JUMP : 0, solid, columns, true)
    return w
  }
  // Not in at a door.
  const wall = l => spansAt(l.x, l.z).some(s => near(s.lo, r.base) && s.hi >= r.base + 1)
  const starts = from(courses[0], wall); assert(starts.length > around / 3, at + 'open ground beside the wall')
  let held
  for (const l of starts) { const w = jumpAt(l); assert(holds(w, courses[0]), at + 'a jump takes the course ' + says([l, w])); held ??= w }

  // Right round in the hands, both ways, on each course.
  let turns = 0
  const lowest = 'the lowest course'
  const lap = (start, turn, name) => {
    const most = Math.ceil((around + 40) / (SHIMMY_SPEED * TICK_SECONDS)), faces = [], went = new Set()
    let w = start, i = 0
    for (; i < most; i++) {
      const [dx, dz] = outOf(w)
      if (faces.at(-1) !== handsOn(w.grip)) faces.push(handsOn(w.grip))
      w = move(w, -dz * turn * 1000, dx * turn * 1000, 0, solid, columns, true)
      assert(hanging(w.grip) && near(high(w), high(start)), at + name + ' after ' + i + ' at ' + says(w))
      went.add(walk.cellOf(w.x) + ',' + walk.cellOf(w.z))
      if (i > 60 && handsOn(w.grip) === handsOn(start.grip) && Math.hypot(w.x - start.x, w.z - start.z) < 0.2) break
    }
    // Over an alcove on the ground a wall may leave the hands no room: there a higher course ends.
    if (i === most && name !== lowest) return assert(went.size > 6, at + name + ' goes on: ' + says([start, w]))
    assert(i < most, at + name + ' comes round again: ' + says([start, w]))
    // Four corners to go round, and four more, two of them inside ones, for each alcove.
    assert(new Set(faces).size === 4 && (faces.length - 1) % 4 === 0 && faces.length >= 5, at + name + ' corners ' + says(faces))
    turns = Math.max(turns, faces.length - 1)
  }
  for (const turn of [1, -1]) lap(held, turn, lowest)
  // Let go of the course above and the one below holds. The same one doesn't. (Over an alcove there is none below.)
  for (let c = courses.length - 1; c > 0; c--) {
    let caught = 0, first
    for (const l of from(courses[c], l => !close(l) && stackOf(l).some(o => o.top === courses[c - 1]))) {
      const edge = 0.5 + LIP + RADIUS
      let w = {x: walk.quantize(l.x + l.dx * edge), z: walk.quantize(l.z + l.dz * edge), y: courses[c] - HANG_REACH + 0.5, vy: -4, crouch: false, grip: 0}
      for (let i = 0; i < 10 && !hanging(w.grip); i++) w = move(w, 0, 0, 0, solid, columns, true)
      assert(holds(w, courses[c]), at + 'held by the course at ' + courses[c] + ' ' + says([l, w]))
      first ??= w
      w = move(w, 0, 0, 0, solid, columns, true); w = move(w, 0, 0, DUCK, solid, columns, true)
      assert(!hanging(w.grip), at + 'lets go ' + says(w))
      for (let i = 0; i < 40 && !hanging(w.grip) && w.y > 0; i++) w = move(w, 0, 0, 0, solid, columns, true)
      assert(hanging(w.grip) && w.y < courses[c] - HANG_REACH - 0.5 && w.y + 0.001 >= courses[c - 1] - HANG_REACH, at + 'held on the way down ' + says([l, w]))
      if (holds(w, courses[c - 1])) caught++
    }
    assert(caught > 0, at + 'by the course below')
    lap(first, 1, 'the course at ' + courses[c])
  }
  if (turns > 4) kinds.alcoves++

  // Corner rungs: ledges one over the other, a jump apart, from hold to hold to the top.
  const rungs = [...stacks.values()].map(s => runs(s)[0]).filter(s => s.length >= 4 && s[0].top <= courses[0] && free(s[0]) && wall(s[0]))
  for (const s of rungs) {
    let w = jumpAt(s[0]), jumps = 0
    const top = s.at(-1).top
    assert(hanging(w.grip), at + 'a jump takes a rung ' + says([s[0], w]))
    for (; jumps < 12 && !holds(w, top); jumps++) {
      const y = w.y
      w = move(w, 0, 0, 0, solid, columns, true)
      w = move(w, -s[0].dx * 1000, -s[0].dz * 1000, JUMP, solid, columns, true)
      for (let i = 0; i < 40 && !hanging(w.grip); i++) w = move(w, -s[0].dx * 1000, -s[0].dz * 1000, 0, solid, columns, true)
      assert(hanging(w.grip) && w.y > y + 0.5, at + 'up to a higher rung ' + says([y, w]))
    }
    assert(holds(w, top), at + 'to the top of the rungs ' + says([top, w]))
  }
  if (rungs.length) kinds.rungs++

  // A sill is one more ledge of the wall, apart from the courses; hands take it on the way down.
  const sills = shell.filter(l => l.top > HANG_REACH && !courses.includes(l.top) && !close(l) && free(l))
  for (const l of sills) {
    const edge = 0.5 + LIP + RADIUS
    let w = {x: walk.quantize(l.x + l.dx * edge), z: walk.quantize(l.z + l.dz * edge), y: l.top - HANG_REACH + 0.5, vy: -4, crouch: false, grip: 0}
    for (let i = 0; i < 10 && !hanging(w.grip); i++) w = move(w, 0, 0, 0, solid, columns, true)
    assert(holds(w, l.top), at + 'held by the sill ' + says([l, w]))
  }
  if (sills.length) kinds.sills++

  // An opening upstairs: hanging from the edge of its floor, with nothing in front, a fresh jump held on gets in.
  let openings = 0
  for (let x = r.minX; x <= r.maxX; x++) for (let z = r.minZ; z <= r.maxZ; z++) step.forEach(([dx, dz]) => {
    if (inside(x + dx, z + dz) || !free({x, z, dx, dz})) return
    const floor = r.base + r.storeyHeight, spans = spansAt(x, z)
    if (!spans.some(s => near(s.hi, floor)) || spans.some(s => s.hi > floor + 0.01 && s.lo < floor + BODY)) return
    const edge = 0.5 + LIP + RADIUS, top = r.storeyHeight
    let w = {x: walk.quantize(x + dx * edge), z: walk.quantize(z + dz * edge), y: top - HANG_REACH + 0.5, vy: -4, crouch: false, grip: 0}
    for (let i = 0; i < 10 && !hanging(w.grip); i++) w = move(w, -dx * 1000, -dz * 1000, 0, solid, columns, true)
    assert(holds(w, top), at + 'held by the floor of the opening ' + says([x, z, w]))
    w = move(w, 0, 0, HOLD, solid, columns, true)
    assert(holds(w, top), at + 'jump still held from before is no press ' + says(w))
    for (let i = 0; i < 40 && (w.grip || w.vy || i < 1); i++) w = move(w, -dx * 1000, -dz * 1000, i ? HOLD : JUMP | HOLD, solid, columns, true)
    assert(w.grip === 0 && near(w.y, floor) && inside(walk.cellOf(w.x), walk.cellOf(w.z)), at + 'in by the opening ' + says(w))
    openings++
  })
  if (openings) kinds.openings++

  // NPCs along each wall by its own ledges: from a scaffold near one end to one near the other, with the ground
  // between too deep to land on. Those who use their hands find the way and go it, and nobody on foot does.
  let ways = 0
  for (const [dx, dz] of step) {
    const spot = far => dx ? {x: dx > 0 ? r.maxX + 1 : r.minX - 1, z: far ? r.maxZ - 2 : r.minZ + 2, y: r.base + 1} : {x: far ? r.maxX - 2 : r.minX + 2, z: dz > 0 ? r.maxZ + 1 : r.minZ - 1, y: r.base + 1}
    const from = spot(false), to = spot(true), stand = (x, z) => [from, to].some(p => p.x === x && p.z === z)
    const g = {solid: () => false, columns: (x, z) => inside(x, z) ? columns(x, z) : {base: r.base - 20, spans: stand(x, z) ? [{lo: r.base, hi: r.base + 1}] : []}}
    assert.equal(findPath(g, from, [to]), undefined, at + 'no way on foot')
    for (const one of climbers) {
      const way = findPath(g, from, [to], {leaps: {by: {...one.in(g), hands: true}, trials: new leaps.Trials(1000)}, spent: {looked: 0}})
      if (!way) continue
      // A Rogue may as well run up the wall and go over the roof.
      if (!one.seconds) assert(way.some(l => l.hold), at + 'by the hands ' + says(way))
      const did = walkWay(g, one, from, way)
      assert(!did.lost && !did.stuck && near(did.w.y, to.y), at + 'and that way ' + says([did.w, way]))
      if (way.some(l => l.hold)) ways++
    }
  }
  assert(ways >= 3, at + 'NPCs go along its walls: ' + ways)

  // The edge of a hole in the floor upstairs has nothing over or under it: crouched over it into a hang, and
  // a fresh jump facing on goes on forward under the floor.
  let wells = 0
  for (let x = r.minX; x <= r.maxX; x++) for (let z = r.minZ; z <= r.maxZ; z++) step.forEach(([dx, dz]) => {
    const floor = r.base + r.storeyHeight, nx = x + dx, nz = z + dz
    const slab = spansAt(x, z).find(s => near(s.hi, floor))
    if (!slab || slab.hi - slab.lo > 0.3 || !inside(nx, nz) || spansAt(nx, nz).some(s => s.hi > floor - 3 && s.lo < floor + BODY)) return
    let w = {x, z, y: floor, vy: 0, crouch: false, grip: 0}
    for (let i = 0; i < 60 && !(hanging(w.grip) && !w.vy); i++) w = move(w, dx * 1000, dz * 1000, DUCK, solid, columns, true)
    if (!hanging(w.grip)) return
    assert(near(w.y, floor - HANG_REACH), at + 'over the edge of the hole ' + says([x, z, w]))
    w = move(w, 0, 0, 0, solid, columns, true)
    const start = w
    for (let i = 0; i < 6; i++) w = move(w, -dx * 1000, -dz * 1000, i ? 0 : JUMP, solid, columns, true)
    if ((start.x - w.x) * dx + (start.z - w.z) * dz > 0.9) wells++
  })
  if (wells) kinds.wells++

  // Along the beams of each storey that have room under them, from any to all it hangs together with.
  let bars = 0
  for (let storey = 0; storey < r.storeys; storey++) {
    const floor = r.base + storey * r.storeyHeight, beams = new Map()
    for (let x = r.minX; x <= r.maxX; x++) for (let z = r.minZ; z <= r.maxZ; z++) {
      const spans = spansAt(x, z), beam = spans.find(s => s.beam && s.lo > floor && s.lo < floor + r.storeyHeight)
      if (!beam) continue
      const feet = Math.floor((beam.lo - BEAM_HANG) * 4096) / 4096
      if (!spans.some(s => !s.beam && s.hi > feet && s.lo < feet + BODY)) beams.set(x + ',' + z, {x, z, feet, ways: beam.beam, stands: spans.some(s => near(s.hi, floor))})
    }
    assert(beams.size > 20, at + 'beams over storey ' + storey + ': ' + beams.size)
    const seen = new Set(), groups = []
    let w, group
    const go = (x, z) => {
      for (let i = 0; Math.abs(w.x - x) > 0.05 || Math.abs(w.z - z) > 0.05; i++) {
        assert(i < 40, at + 'on to ' + says([x, z, w]))
        const scale = 1000 * Math.min(1, Math.hypot(x - w.x, z - w.z) / (SHIMMY_SPEED * TICK_SECONDS))
        const mx = Math.abs(w.x - x) > 0.05 ? Math.sign(x - w.x) : 0, mz = mx ? 0 : Math.sign(z - w.z), y = w.y
        w = move(w, Math.round(mx * scale), Math.round(mz * scale), 0, solid, columns, true)
        assert(slung(w.grip) && near(w.y, y), at + 'still under it ' + says(w))
      }
    }
    const visit = (x, z) => {
      const key = x + ',' + z, b = beams.get(key)
      seen.add(key); group++
      step.forEach(([dx, dz], s) => {
        const next = (x + dx) + ',' + (z + dz)
        if (!(b.ways & face[s]) || !beams.has(next) || seen.has(next) || !near(beams.get(next).feet, b.feet)) return
        go(x + dx, z + dz); visit(x + dx, z + dz); go(x, z)
      })
    }
    for (const [key, b] of beams) if (!seen.has(key)) {
      w = {x: b.x, z: b.z, y: b.feet, vy: 0, crouch: false, grip: SLUNG + HANG + (b.ways & 3 ? 1 : 3)}; group = 0
      visit(b.x, b.z); groups.push(group)
    }
    assert(Math.max(...groups) > 10, at + 'many hang together ' + says(groups))
    let jumps = 0
    for (const b of beams.values()) if (b.stands) {
      let j = {x: b.x, z: b.z, y: floor, vy: 0, crouch: false, grip: 0}
      for (let i = 0; i < 14 && !slung(j.grip); i++) j = move(j, 0, 0, i ? 0 : JUMP, solid, columns, true)
      assert(slung(j.grip) && near(j.y, b.feet), at + 'a jump takes the beam ' + says([b, j])); jumps++
    }
    assert(jumps > 10, at + 'beams over the floor of storey ' + storey)
    bars += beams.size
  }
  notes.push(`seed ${index} (courses at ${courses.join(' and ')}, ${bars} beams, ${rungs.length} rungs, ${sills.length} sills, ${openings} open, ${wells} edges inside, ${ways} ways for NPCs)`)
}
for (const [kind, seeds] of Object.entries(kinds)) assert(seeds > 0, 'no seed has a lodge with ' + kind)
console.log('PASS ledges and beams: the lowest course from the ground by a jump, round every corner of the lodge both ways, from a course above to the one below, up the rungs, by the sills, in by the openings upstairs, and along its beams from the floor; ' + notes.join(', '))
