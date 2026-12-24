// Land left as it is (server/world.json towns.natural): what a room begun on one of its seeds gets, and that no other room changes.
// node server/natural.test.cjs ENGINE_CHECKOUT [old|SEED]
//   old. Only a room begun anew gets such land. On every other seed each town lies as it does without it, to the last block of ground.
//        (saved-room.test.cjs goes on with rooms that were played.)
//   SEED. Each of its four towns, with every block of it standing:
//     1. A hall over the highest ground under it, on a footing down to the lowest, and none of it flattened.
//     2. A wall round the square it was laid out in, of this game's own pieces: all that stands has a price and a way down to the ground,
//        none of it is on a road, and there is as much of it as WALL says. Where it is open there is no road: it is too steep to build.
//     3. Three gates, each with a road out through it, walked on foot from the hall; and a way on foot into every piece.
//     4. Every kind of building in the order, inside the wall if there is room, with a road to its door and a way in on foot. A farm at most is short,
//        and a weavery, as the hall makes all that one does.
'use strict'
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path')
const [, , engine, only] = process.argv, game = path.join(__dirname, '..'), notes = []
assert(engine, 'usage: node server/natural.test.cjs ENGINE_CHECKOUT [old|SEED]')
const world = path.resolve(engine, 'network/world'), ts = require(path.join(world, 'node_modules/typescript'))
const lock = JSON.parse(fs.readFileSync(path.join(game, 'staging/static-void-package.lock.json'), 'utf8')), file = path.join(game, lock.world)
const pack = JSON.parse(fs.readFileSync(file, 'utf8')), {towns} = pack
/** Of the wall's line, how much is wall at least, and how many blocks that takes at most: a little over what the four towns of either seed have. */
const WALL = {share: 0.7, blocks: 16000}

/** Whether a building is only another place to make what the hall makes too, and nobody has their job there: a town does without it. */
const makes = name => new Set((towns.buildings[name].recipes ?? []).flatMap(r => Object.keys({...r.to, ...r.items}))), hallToo = name => makes(name).size > 0
  && !towns.towns.some(t => t.units.some(u => u.at === name)) && [...makes(name)].every(m => makes(towns.hall).has(m))

function build(from) {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pn-natural-')); process.on('exit', () => fs.rmSync(out, {recursive: true, force: true}))
  require(path.join(world, 'stage.cjs')).stage(out, {rules: path.join(game, lock.rules), world: from, catalog: path.join(game, lock.tiles)})
  const program = ts.createProgram(['survey', 'walk', 'nav', 'support', 'grades', 'seeking', 'streets', 'masonry', 'towns', 'country'].map(f => out + '/src/' + f + '.ts'),
    {strict: true, skipLibCheck: true, target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, outDir: out + '/check'})
  assert.equal(ts.getPreEmitDiagnostics(program).length, 0); program.emit()
  return {out, load: name => require(out + '/check/' + name + '.js')}
}
const now = build(file), c = now.load('country'), survey = now.load('survey'), {findPath} = now.load('nav'), streets = now.load('streets'), {townsOf} = survey

function old() {
  const was = build(require('./levelled.cjs')(file)).load('survey'), {seeds} = towns.natural, rest = pack.seeds.filter(s => !seeds.includes(s))
  assert.deepEqual(survey.rooms.filter(r => r !== 'playtest').slice(0, seeds.length).map(r => survey.seedFor(r, 0)), seeds.map(n => survey.seedAs(n, true)), 'a room begun anew has one of them')
  for (const seed of rest) {
    assert.ok(!survey.isNatural(seed))
    assert.deepEqual(townsOf(seed).map(t => [t.name, t.site, t.plan.works, t.plan.gates]), was.townsOf(seed).map(t => [t.name, t.site, t.plan.works, t.plan.gates]), 'the towns of ' + seed)
    const {size} = survey, sites = townsOf(seed).map(t => t.site)
    for (const s of sites) for (let x = Math.floor(s.x / size) - 1; x <= (s.x + s.size) / size + 1; x++) for (let z = Math.floor(s.z / size) - 1; z <= (s.z + s.size) / size + 1; z++)
      assert.equal(survey.materialize('alpha', seed, x, z), was.materialize('alpha', seed, x, z), `the ground of ${seed} at ${x},${z}`)
  }
  notes.push(rest.length + ' older seeds as they were')
}

function land(number) {
  const seed = survey.seedAs(number, true), {rooted, solid, stands, lows, ground} = require(path.join(world, 'fixtures/roots.cjs'))({towns, out: now.out}), h = ground(seed), {gradeAt, landChunk, size} = survey
  const raw = townsOf(seed), halls = raw.map(t => c.hallFor('alpha', seed, t)), all = raw.map((t, i) => c.settle('alpha', seed, t, [halls[i]])), key = o => o.x + ',' + o.z
  assert.equal(raw.length, towns.towns.length)
  for (const [i, bare] of all.entries()) {
    const {name} = bare, why = name + ' of ' + number, hall = halls[i], rows = c.wallFor('alpha', seed, c.withOutposts(bare, [hall], () => undefined, h))
    const here = c.settle('alpha', seed, raw[i], [hall, ...rows]), plan = c.withOutposts(here, [hall, ...rows], () => undefined, h), square = c.walledIn(plan), {gates} = plan.plan
    const works = [hall, ...rows].map(row => { const raised = c.raiseLot('alpha', seed, row === hall ? bare : plan, row); assert.ok(raised?.cubes.length, 'it can be built: ' + JSON.stringify(row)); return {row, raised, cubes: raised.cubes, spots: raised.spots} })
    const ring = works.filter(w => w.row.name === c.RING), lanes = works.filter(w => streets.isStreet(w.row.name)), {depth} = towns.structures[towns.ring.land.runs[0]], deep = depth * towns.tilesets[towns.structures[towns.ring.land.runs[0]].tileset].tileSize
    // ---- The line: on the edge of its square, on no road, and as whole as the land lets it be ----
    const edge = p => Math.min(p.x - square.x, p.z - square.z, square.x + square.size - 1 - p.x, square.z + square.size - 1 - p.z)
    const paved = new Set(lanes.flatMap(w => streets.rowsOf(c.pieceOf(w.row)).flat()).map(key)), line = new Set()
    for (const {row: o} of ring) for (let x = o.minX; x <= o.maxX; x++) for (let z = o.minZ; z <= o.maxZ; z++) {
      const k = x + ',' + z; assert.ok(edge({x, z}) >= 0 && edge({x, z}) < deep, 'on the edge of the square: ' + why); assert.ok(!line.has(k) && !paved.has(k), 'in no other piece and on no road: ' + why); line.add(k)
    }
    const whole = 4 * deep * (square.size - deep), blocks = ring.reduce((n, w) => n + w.cubes.length, 0), share = line.size / whole
    assert.ok(share >= WALL.share, `${why} has ${Math.round(share * 100)}% of its wall`); assert.ok(blocks <= WALL.blocks, `${why} takes ${blocks} blocks`)
    assert.equal(gates.length, towns.ring.land.gates, 'a way out by each of its gates: ' + why); assert.equal(new Set(gates.map(g => g.side)).size, gates.length)
    // ---- On foot, with all of it up ----
    const done = new Map(works.map(w => [c.hallAt(w.row.n), lows(w.cubes)])), up = c.withOutposts(here, works.map(w => w.row), n => done.get(n), h), spans = solid(seed, up, works, up.raised)
    const chunk = (x, z) => landChunk('alpha', seed, Math.floor(x / size), Math.floor(z / size))
    const on = {solid: (x, z) => chunk(x, z).solid.has(x + ',' + z), slopes: (x, z) => gradeAt(chunk(x, z).surface, x, z), columns: (x, z) => { const s = spans.get(x + ',' + z); return s && {base: up.raised(x, z), spans: s} }, drops: () => Infinity}
    const node = p => ({x: p.x, z: p.z, y: stands(up, spans, p)}), from = node({x: hall.doorX, z: hall.doorZ}), roads = new Set([...paved, key(from)])
    const walk = (to, inside, what) => { const way = findPath(on, from, to, {inside, hands: false, budget: 400000}); assert.ok(way?.every(n => n.move === 'walk'), 'on foot ' + what + ': ' + why) }
    for (const g of gates) walk([node({x: g.out.x + here.site.x, z: g.out.z + here.site.z})], (x, z) => roads.has(x + ',' + z), 'out along its road')
    for (const w of ring) walk(w.spots, (x, z) => edge({x, z}) >= 0, 'into piece ' + w.row.n)
    // ---- And all it is to have, one after the other as the game does it (townsfolk.ts) ----
    const near = all.map((t, j) => j === i ? here : t), town = rooted(seed, here, near, works), root = c.rootAt('alpha', seed, town.town()), within = {...root, near: (x, z) => root.near(x, z) && edge({x, z}) >= 0}, short = []
    let kept = c.roomFor('alpha', seed, town.town(), near.map(t => t === here ? town.town() : t), [within, root], towns.natural.first)
    for (const n of towns.order) if (n !== towns.hall && n !== c.RING) {
      const aside = kept.filter(r => r.at(-1).name !== n).flat()
      if (!town.grow(n, undefined, aside, square) && !town.grow(n, undefined, aside)) short.push(n)
      kept = kept.filter(r => r.at(-1).name !== n)
    }
    town.held(town.town())
    const needs = short.filter(n => !hallToo(n))
    assert.ok(needs.length <= 1 && needs.every(n => n === 'farm') && new Set(short).size === short.length, `${why} has no room for its ${short}`)
    notes.push(`${why}: ${ring.length} pieces, ${blocks} blocks, ${Math.round(share * 100)}% of its line, ${gates.length} gates, ${short.length ? 'short of a ' + short.join(' and a ') : 'room for all'}`)
  }
}
for (const [name, run] of [['old', old], ...towns.natural.seeds.map(n => [String(n), () => land(n)])]) if (!only || only === name) run()
console.log('PASS natural land: ' + notes.join('; '))
