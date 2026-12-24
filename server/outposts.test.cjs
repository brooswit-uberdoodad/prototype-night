// The towns' outposts (server/world.json: towns.outposts, and the building and structure it names), with the
// pinned engine's own rules and reducers, and this game's rules, world and tile catalog.
// node server/outposts.test.cjs ENGINE_CHECKOUT
//   1. Every town on every seed has a place for one, by the engine's choice: as far out as the data lets it be
//      and no nearer to any hall or other outpost, and for a shorter walk to gold or wood, or a foothold.
//      Round most of them there is room for something more of the town's, on a road and a path that start at its door.
//      Every one of them stands by itself under this game's block strengths, with its feet on uneven ground.
//   2. The towns that begin with all that comes before one build it, block by block and paid for, with no road
//      there from home. Workers, militia and a guard of theirs have their jobs at it, and gold or wood is
//      put down inside. Then towns go on from there: roads and paths from its door, piece by piece, and a building that fronts one,
//      near it, of the same town. Not every place has room for one, so half of the towns will do. A player
//      walks into the outpost by its door, with room to stand.
//   3. A town saved before there were any keeps every work, block, person and all it owns when they come.
'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const engine = path.resolve(process.argv[2] || ''), world = path.join(engine, 'network/world'), game = path.join(__dirname, '..')
assert(fs.existsSync(path.join(world, 'test-module.cjs')), 'usage: node server/outposts.test.cjs ENGINE_CHECKOUT')
const lock = JSON.parse(fs.readFileSync(path.join(game, 'staging/static-void-package.lock.json'), 'utf8'))
const ts = require(path.join(world, 'node_modules/typescript')), pack = JSON.parse(fs.readFileSync(path.join(game, lock.world), 'utf8'))
const def = pack.towns, rule = def.outposts, notes = [], out = fs.mkdtempSync(path.join(os.tmpdir(), 'pn-outposts-'))
const copy = v => JSON.parse(JSON.stringify(v)), off = (p, q) => Math.hypot(p.x - q.x, p.z - q.z)
function stage(dir, data) {
  fs.mkdirSync(dir); fs.writeFileSync(dir + '/World.json', JSON.stringify(data))
  require(path.join(world, 'stage.cjs')).stage(dir, {rules:path.join(game, lock.rules), world:dir + '/World.json', catalog:path.join(game, lock.tiles)})
  const program = ts.createProgram(['survey', 'walk', 'items', 'arrow', 'spawns', 'impact', 'sweep', 'rules', 'nav', 'masonry', 'support', 'towns', 'country', 'streets'].map(f => dir + '/src/' + f + '.ts'),
    {strict:true, skipLibCheck:true, target:ts.ScriptTarget.ES2020, module:ts.ModuleKind.CommonJS, outDir:dir + '/check'})
  assert.equal(ts.getPreEmitDiagnostics(program).length, 0); program.emit()
  return f => require(dir + '/check/' + f + '.js')
}

// ---- 1. A place for one, everywhere, that stands ----
const from = stage(out + '/plan', pack), {townsOf, spanOf} = from('survey'), {blockOf} = from('towns'), {Support} = from('support')
const {chooseLot, chooseOutpost, hallAt, landFor, outpostsOf, HALL, pieceOf, raiseLot, rootAt, surveyed, groundAt, withOutposts} = from('country'), {isStreet, rowsOf} = from('streets'), {ranged} = from('outposts')
const middle = t => ({x:t.site.x + t.site.size / 2, z:t.site.z + t.site.size / 2}), why = {trips:0, foothold:0}
let blocks = 0, saved = [], roomy = 0, seen = 0
for (const seed of pack.seeds) {
  const all = townsOf(seed), posts = all.map(t => ({faction:t.name, ...middle(t), door:{x:t.site.x + t.plan.muster.x, z:t.site.z + t.plan.muster.z}, hall:true, stands:true}))
  for (const t of all) {
    const what = `seed ${seed}, ${t.name}'s outpost`, wants = [{what:'gold', need:1, spots:[t.site.mine]}, {what:'wood', need:1, spots:t.trees.map(({x, z}) => ({x, z}))}]
    const box = ranged(rule, posts.filter(p => p.faction === t.name), wants)
    for (let at = 0; at >= 0;) at = surveyed('alpha', seed, box, at, 1000)
    const found = chooseOutpost('alpha', seed, t, posts, wants, landFor('alpha', seed, t, all), posts.filter(p => p.faction !== t.name))
    assert(found, what + ' has a place')
    const {row, raised, site} = found
    assert(off(row, middle(t)) <= rule.far, what + ' is in reach')
    for (const p of posts) assert(off(row, p) >= rule.apart, `${what} keeps its distance from ${p.faction}`)
    posts.push({faction:t.name, x:row.x, z:row.z, door:{x:row.doorX, z:row.doorZ}, stands:true})
    why[site.why]++; seen++; saved.push(...Object.values(site.saves)); blocks += raised.cubes.length
    // Room for something of the town's round it, on a road from its door, wherever the ground lets it.
    const feet = new Map(); for (const c of raised.cubes) { const k = c.x + ',' + c.z, had = feet.get(k); feet.set(k, {x:c.x, z:c.z, y:Math.min(had?.y ?? c.y, c.y)}) }
    const height = (x, z) => groundAt('alpha', seed, x, z), wide = withOutposts(t, [row], i => i === hallAt(0) ? [...feet.values()] : undefined, height), root = rootAt('alpha', seed, wide, outpostsOf(wide)[0])
    if (root) {
      for (let at = 0; at >= 0;) at = surveyed('alpha', seed, root.box, at, 1000)
      let rows; for (const name of rule.grows.order) if (rows = chooseLot('alpha', seed, wide, all.map(q => q === t ? wide : q), root, name)) break
      if (rows) {
        assert(rows.length > 2 && rows.slice(0, -1).every(l => isStreet(l.name)) && rows.at(-2).name === 'path', 'a way there first, and a path before it')
        const on = withOutposts(t, [row, ...rows], i => i === hallAt(0) ? [...feet.values()] : undefined, height)
        for (const l of rows) assert(raiseLot('alpha', seed, on, l), l.name + ' goes up there')
        roomy++
      }
    }
    // Held up by what is under and beside it, from the ground there.
    const low = new Map(), columns = new Map(), key = (x, z) => x + ',' + z
    for (const c of raised.cubes) low.set(key(c.x, c.z), Math.min(low.get(key(c.x, c.z)) ?? c.y, c.y))
    const pieces = raised.cubes.map(c => { const {lo, hi} = spanOf(c), {strength, bears = true} = blockOf(def, t.index, c.id); assert(strength >= 0, c.id + ' has a strength'); return {x:c.x, z:c.z, lo, hi, strength, bears, there:true, id:c.id} })
    for (const p of pieces) columns.set(key(p.x, p.z), [...columns.get(key(p.x, p.z)) ?? [], p])
    for (const [k, y] of low) { const [x, z] = k.split(',').map(Number); assert(y - groundAt('alpha', seed, x, z) < 1, what + ' has its feet on the ground') }
    const s = new Support((x, z) => columns.get(key(x, z)) ?? [], (x, z) => low.get(key(x, z)) ?? row.base), bad = pieces.filter(p => !s.stands(p))
    assert.equal(bad.length, 0, `${what}: ${bad.length} blocks would not stand, the first ${bad[0]?.id} at height ${bad[0]?.lo - row.base}`)
  }
}
assert(roomy >= seen * 3 / 4, `room to grow round ${roomy} of ${seen}`)
notes.push(`every town on ${pack.seeds.length} seeds has a place, ${why.trips} for trips up to ${Math.round(Math.max(...saved))} cells shorter and ${why.foothold} for a foothold, ${blocks} blocks that all stand, and room to grow round ${roomy} of ${seen}`)

// ---- 2 and 3. A room saved by the game without them, which this one goes on with ----
const NAMES = def.towns.map(t => t.name), room = 'alpha', id = {name:'A', isEqual(o) { return o === this }, toHexString() { return 'c0ffeeA' }}
const data = copy(pack), homes4 = townsOf(pack.seeds[0]), first = homes4.map(t => Math.max(...['yard', 'guardhouse'].map(p => t.plan.works.findIndex(w => w.name === p))) + 1)
data.towns.start = {...def.start, gold:4000, wood:4000, metal:1000, food:1000, built:Math.max(rule.after, ...first)}; data.towns.raid = {...def.raid, first:36_000}
const past = copy(data); delete past.towns.outposts; delete past.towns.streets; delete past.towns.grades
const open = (dir, data, tables) => { const from = stage(out + '/' + dir, data); return {...from('nav'), ...require(path.join(world, 'test-module.cjs'))(out + '/' + dir, tables)} }
let clock = 1_000_000n, ticks = 0, dice = 2463534242, w = open('past', past), a = w.client(id)
const roll = () => { dice ^= dice << 13; dice ^= dice >>> 17; dice ^= dice << 5; return (dice >>> 0) / 4294967296 }
function run(seconds, look = () => {}, people = true) {
  for (let i = 0; i < Math.round(seconds * 20); i++) {
    clock += 50_000n; while (w.rolls.length < 64) w.rolls.push(roll())
    a.timestamp.microsSinceUnixEpoch = clock
    const camp = w.db.campClock.roomId.find(room); if (people && camp && ++ticks % 2 === 0) { w.api.campTurn(w.timer(clock), {clock:camp}); look() }
    for (const [table, turn] of [['attackClock', 'attackTurn'], ['shotClock', 'shotTurn']]) { const row = w.db[table].roomId.find(room); if (row) w.api[turn](w.timer(clock), {clock:row}) }
  }
}
const until = (done, seconds, what, look) => { let s = 0; for (; s < seconds && !done(); s++) run(1, look); assert(done(), `${what} within ${seconds} s: ${JSON.stringify(how())}`); return s }
const how = () => NAMES.map(n => ({n, stands:!!work(n, hallAt(0))?.finished, missing:work(n, hallAt(0))?.missing, staff:staff(n).map(role), put:put[n], folk:[...db.folk.iter()].filter(f => f.town === room + '/' + n).length, stock:db.town.key.find(room + '/' + n)?.gold}))
a.timestamp.microsSinceUnixEpoch = clock; w.api.joinRoom(a, {roomId:room, intent:'host'}); run(90)
const keep = () => ({
  works:[...w.db.townWork.iter()].map(copyRow), plans:[...w.db.townPlan.iter()].map(copyRow), blocks:[...w.db.townBlocks.iter()].map(copyRow), stumps:[...w.db.felling.iter()].map(copyRow),
  folk:[...w.db.folk.iter()].map(copyRow), towns:[...w.db.town.iter()].map(copyRow), stock:[...w.db.townStock.iter()].map(copyRow), training:[...w.db.training.iter()].map(copyRow)
})
function copyRow(r) { return {...r} }
const was = keep()
assert(was.works.length && was.folk.length > 8 && !was.works.some(k => k.index >= hallAt(0)), 'a room of the game before')
w = open('now', data, w.db); a = {...w.client(id), connectionId:a.connectionId}; a.timestamp.microsSinceUnixEpoch = clock
assert.deepEqual(keep(), was, 'the update changes nothing of it')
const {db} = w, off2 = (p, q) => Math.hypot(p.x - q.x, p.z - q.z), key = (n, i) => `${room}/${n}/${i}`
const work = (n, i) => db.townWork.key.find(key(n, i)), post = n => [...db.outpost.iter()].find(o => o.town === room + '/' + n && o.n === 0)
const staff = n => [...db.folk.iter()].filter(f => db.npc.key.find(f.key)?.health && db.posted.key.find(f.key)?.work === key(n, hallAt(0)))
const role = f => def.towns.flatMap(t => t.units).find(u => u.creature === f.unit).role
const load = f => f.gold || f.wood || db.burden.key.find(f.key)?.amount || 0
const cell = v => Math.floor(v + .5), had = new Map(), put = {}
const wants = Object.fromEntries(NAMES.map(n => [n, Object.entries(rule.jobs).filter(([u]) => u.startsWith(n + '-')).flatMap(([u, many]) => Array(many).fill(role({unit:u}))).sort()]))
const watch = () => {
  for (const f of db.folk.iter()) {
    const now = load(f), b = db.npcBody.key.find(f.key), n = f.town.split('/')[1], o = post(n)
    if (had.get(f.key) && !now && o && db.npc.key.find(f.key)?.health && cell(b.x) >= o.minX && cell(b.x) <= o.maxX && cell(b.z) >= o.minZ && cell(b.z) <= o.maxZ) put[n] = (put[n] ?? 0) + 1
    had.set(f.key, now)
  }
}
const rows = n => [...db.lot.iter()].filter(l => l.town === room + '/' + n && l.post < HALL), lots = n => rows(n).filter(l => !isStreet(l.name)), grown = (n, l) => work(n, hallAt(l.n))?.finished && !work(n, hallAt(l.n)).missing
// Every bed is taken and every job filled by then. A few soldiers fall, as they do in a raid, and others come out for them.
const fell = () => { for (const n of NAMES) for (const f of [...db.folk.iter()].filter(f => f.town === room + '/' + n && ['soldier', 'rider', 'pilot'].includes(role(f))).slice(0, 6)) if (db.npc.key.find(f.key)) db.npc.key.update({...db.npc.key.find(f.key), health:0}) }
const built = until(() => NAMES.every(n => work(n, hallAt(0))?.finished), 3000, 'an outpost each', watch); fell()
// These towns were given what they begin with, and nobody has made anything for its shelves yet: a worker more than the town needs
// waits for a whole set, and every other building's shelf is as empty. So what the outpost itself has to have by is laid out
// there by hand until its people have come. That towns make it all themselves is what crafts.test.cjs plays through.
const lay = () => { for (const n of NAMES) { const k = work(n, hallAt(0)); if (k?.finished && staff(n).length < wants[n].length) for (const [item, floor] of Object.entries(w.api.inside.people.floors(a, k.town, k.key)))
  for (let i = w.holdings.onShelf(a, k.town, k.key, item).length; i < floor; i++) w.holdings.made(a, room, k.town, item, k.key) } }
const by = built + until(() => NAMES.every(n => work(n, hallAt(0))?.finished && staff(n).length >= wants[n].length && put[n] >= 2), 2400, 'an outpost each, with its people and what they bring', () => { watch(); if (ticks % 20 === 0) lay() })
for (const n of NAMES) {
  assert.deepEqual(staff(n).map(role).sort(), wants[n], n + ' has its people there'); assert(!work(n, hallAt(0)).missing)
  assert(![...db.townWork.iter()].some(k => k.key === `${room}/${n}/${hallAt(0) + 1}`), 'no road from home, or to it')
}
// ---- And the town goes on from there ----
const on = until(() => NAMES.filter(n => lots(n).some(l => grown(n, l))).length * 2 >= NAMES.length, 2400, 'a building by the outposts of half', watch)
for (const n of NAMES) for (const l of lots(n).filter(l => grown(n, l))) {
  const o = [...db.outpost.iter()].find(o => o.town === l.town && o.n === l.post), hall = middle(homes4.find(t => t.name === n))
  assert(rule.grows.order.includes(l.name) && off2(l, o) <= rule.grows.near && off2(l, hall) > def.size * 3, `${n}'s ${l.name} is by its outpost, and not at home`)
  // From the outpost's door to the building's, over pieces that stand.
  const paved = new Map(rows(n).filter(q => q.post === l.post && isStreet(q.name) && work(n, hallAt(q.n))?.finished).flatMap(q => rowsOf(pieceOf(q)).flat().map(c => [c.x + ',' + c.z, q.name])))
  const way = new Set([o.doorX + ',' + o.doorZ]); assert.equal(paved.get([...way][0]), 'road', 'a road starts at its door')
  for (const c of way) { const [x, z] = c.split(',').map(Number); for (const k of [[x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]].map(String)) if (paved.has(k)) way.add(k) }
  assert([[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => { const k = (l.doorX + i) + ',' + (l.doorZ + j); return way.has(k) && paved.get(k) === 'path' }), `a path leads from there to ${n}'s ${l.name}`)
}
assert.equal(db.townFall.count(), 0, 'and nothing of it fell')
for (const p of was.plans) { const now = db.townPlan.key.find(p.key); assert(now && now.blocks === p.blocks && now.full === p.full, p.key + ' is laid as it was') }
for (const b of was.blocks) assert(db.townBlocks.key.find(b.key), b.key + ' is still there')
for (const s of was.stumps) assert(db.felling.key.find(s.key)?.left <= s.left, 'no felled tree is back')
notes.push(`a saved room kept all it had, and ${by} s on all of them have one with ${wants[NAMES[0]].join(', ')}, and ${NAMES.map(n => put[n]).join(' and ')} loads put down in it; ${on} s later ${NAMES.map(n => [n, lots(n).filter(l => grown(n, l)).map(l => l.name).join(' and ')]).filter(q => q[1]).map(q => q.join("'s ")).join(', ')} on roads and paths from them`)

// ---- A player walks in by its door ----
for (const f of [...db.folk.iter()]) { const npc = db.npc.key.find(f.key); if (npc) db.npc.key.update({...npc, health:0}) } // nobody in the way
run(.3); for (const n of NAMES) db.town.key.update({...db.town.key.find(room + '/' + n), nextAt:clock + 36_000_000_000n})
const me = () => db.motion.identity.find(id), at = () => ({x:Math.round(me().x), z:Math.round(me().z), y:me().y})
const scene = () => { const s = w.api.inside.sceneOf({...w.timer(clock), timestamp:{microsSinceUnixEpoch:clock}}, room, true); return {columns:s.columns, solid:s.solid} }
const rooms = NAMES.map(n => {
  const o = post(n), door = {x:o.doorX, z:o.doorZ}
  w.api.leave(a); db.lastTile.identity.update({...db.lastTile.identity.find(id), x:door.x, z:door.z, feet:groundAt(room, pack.seeds[db.room.roomId.find(room).seedIndex], door.x, door.z), feetSeed:BigInt(db.room.roomId.find(room).seedIndex)})
  a = w.client(id); a.timestamp.microsSinceUnixEpoch = clock; w.api.joinRoom(a, {roomId:room, intent:'resume'}); run(.3, () => {}, false)
  const cells = w.flood(scene(), at(), {inside:(x, z) => Math.abs(x - door.x) < 25 && Math.abs(z - door.z) < 25})
    .filter(c => c.x > o.minX && c.x < o.maxX && c.z > o.minZ && c.z < o.maxZ && Math.abs(c.y - o.base) < 1)
  assert(cells.length >= 15, `room to stand in ${n}'s: ${cells.length} cells`)
  const goal = cells.sort((q, r) => off2(r, door) - off2(q, door))[0], way = w.findPath(scene(), at(), [goal]); assert(way, 'a way in')
  let i = 0; for (let t = 0; i < way.length && t < way.length * 12 + 200; t++) { const go = w.steer(me(), way, i); i = go.at; if (i < way.length) { w.api.stepIntent(a, {sequence:me().sequence + 1, mx:go.mx, mz:go.mz, act:go.act}); run(.05, () => {}, false) } }
  assert(i >= way.length, `${n}'s: stuck at ${JSON.stringify(at())}`)
  return cells.length
})
notes.push(`a player walked into each (${rooms.join(', ')} open cells)`)
fs.rmSync(out, {recursive:true, force:true})
console.log(notes.join('; ')); console.log('PASS outposts')
