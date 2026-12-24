// The towns' outposts (server/world.json: towns.outposts, and the building and structure it names), with the
// pinned engine's own rules and reducers, and this game's rules, world and tile catalog.
// node server/outposts.test.cjs ENGINE_CHECKOUT
//   1. Every town on every seed has a place for one, by the engine's choice: as far out as the data lets it be
//      and no nearer to any hall or other outpost, and for a shorter walk to gold or wood, or a foothold.
//      Round most of them there is room for something more of the town's, on a road that leads on from their own.
//      Every one of them stands by itself under this game's block strengths, with its feet on uneven ground.
//   2. The towns that begin with all that comes before one build it, block by block and paid for, with no road
//      there; a road follows. Workers, militia and a guard of theirs have their jobs at it, and gold or wood is
//      put down inside. Then towns go on from there: a road out of the outpost's and a building at its end,
//      near it, of the same town. Not every place has room for one, so half of the towns will do. A player
//      walks into the outpost from its road, with room to stand.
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
  const program = ts.createProgram(['survey', 'walk', 'items', 'arrow', 'spawns', 'impact', 'sweep', 'rules', 'nav', 'masonry', 'support', 'towns', 'country'].map(f => dir + '/src/' + f + '.ts'),
    {strict:true, skipLibCheck:true, target:ts.ScriptTarget.ES2020, module:ts.ModuleKind.CommonJS, outDir:dir + '/check'})
  assert.equal(ts.getPreEmitDiagnostics(program).length, 0); program.emit()
  return f => require(dir + '/check/' + f + '.js')
}

// ---- 1. A place for one, everywhere, that stands ----
const from = stage(out + '/plan', pack), {townsOf, spanOf} = from('survey'), {blockOf} = from('towns'), {Support} = from('support')
const {chooseLot, chooseOutpost, hallAt, landFor, lotsBox, outpostsOf, raiseLot, roadAt, roadOn, surveyed, groundAt, withOutposts} = from('country'), {ranged} = from('outposts')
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
    // Room for something of the town's round it, on a road that goes on from its own, wherever the ground lets it.
    const road = roadOn('alpha', seed, t, row), laid = {[hallAt(0)]:raised.cubes, [roadAt(0)]:road?.cubes}, wide = withOutposts(t, [row], i => laid[i]), [o] = outpostsOf(wide)
    if (road) {
      for (let at = 0; at >= 0;) at = surveyed('alpha', seed, lotsBox(o), at, 1000)
      const lot = rule.grows.order.map(name => chooseLot('alpha', seed, wide, all.map(q => q === t ? wide : q), o, name)).find(l => l)
      if (lot) { assert(raiseLot('alpha', seed, wide, lot), lot.name + ' goes up there'); roomy++ }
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
const {unpackWay} = from('country'), {unpackBlocks} = from('masonry')
const data = copy(pack), homes4 = townsOf(pack.seeds[0]), first = homes4.map(t => Math.max(...['yard', 'guardhouse'].map(p => t.plan.works.findIndex(w => w.name === p))) + 1)
data.towns.start = {...def.start, gold:4000, wood:4000, metal:1000, food:1000, built:Math.max(rule.after, ...first)}; data.towns.raid = {...def.raid, first:36_000}
const past = copy(data); delete past.towns.outposts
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
const how = () => NAMES.map(n => ({n, stands:!!work(n, hallAt(0))?.finished, missing:work(n, hallAt(0))?.missing, road:!!work(n, roadAt(0))?.finished, staff:staff(n).map(role), put:put[n], folk:[...db.folk.iter()].filter(f => f.town === room + '/' + n).length, stock:db.town.key.find(room + '/' + n)?.gold}))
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
const cell = v => Math.floor(v + .5), had = new Map(), put = {}, early = new Set()
const wants = Object.fromEntries(NAMES.map(n => [n, Object.entries(rule.jobs).filter(([u]) => u.startsWith(n + '-')).flatMap(([u, many]) => Array(many).fill(role({unit:u}))).sort()]))
const watch = () => {
  for (const n of NAMES) { const o = post(n); if (o && !work(n, hallAt(0)).finished && work(n, roadAt(0))) early.add(n) }
  for (const f of db.folk.iter()) {
    const now = load(f), b = db.npcBody.key.find(f.key), n = f.town.split('/')[1], o = post(n)
    if (had.get(f.key) && !now && o && db.npc.key.find(f.key)?.health && cell(b.x) >= o.minX && cell(b.x) <= o.maxX && cell(b.z) >= o.minZ && cell(b.z) <= o.maxZ) put[n] = (put[n] ?? 0) + 1
    had.set(f.key, now)
  }
}
const lots = n => [...db.lot.iter()].filter(l => l.town === room + '/' + n), grown = (n, l) => work(n, hallAt(l.n))?.finished && !work(n, hallAt(l.n)).missing && work(n, roadAt(l.n))?.finished
// Every bed is taken and every job filled by then. A few soldiers fall, as they do in a raid, and others come out for them.
const fell = () => { for (const n of NAMES) for (const f of [...db.folk.iter()].filter(f => f.town === room + '/' + n && ['soldier', 'rider', 'pilot'].includes(role(f))).slice(0, 6)) if (db.npc.key.find(f.key)) db.npc.key.update({...db.npc.key.find(f.key), health:0}) }
const built = until(() => NAMES.every(n => work(n, hallAt(0))?.finished), 3000, 'an outpost each', watch); fell()
const by = built + until(() => NAMES.every(n => work(n, hallAt(0))?.finished && work(n, roadAt(0))?.finished && staff(n).length >= wants[n].length && put[n] >= 2), 2400, 'an outpost each, with its road, its people and what they bring', watch)
assert.equal(early.size, 0, 'the road comes after it')
for (const n of NAMES) {
  assert.deepEqual(staff(n).map(role).sort(), wants[n], n + ' has its people there'); assert(!work(n, hallAt(0)).missing)
  const o = post(n), [road] = unpackBlocks(db.townPlan.key.find(key(n, roadAt(0))).blocks)
  assert(off2(road, {x:o.doorX, z:o.doorZ}) < 12, 'its road goes out from its door'); assert.deepEqual(unpackWay(o.way).at(-1), {x:o.doorX, z:o.doorZ})
}
// ---- And the town goes on from there ----
const on = until(() => NAMES.filter(n => lots(n).some(l => grown(n, l))).length * 2 >= NAMES.length, 2400, 'a building by the outposts of half', watch), roadOf = (n, i) => unpackBlocks(db.townPlan.key.find(key(n, roadAt(i))).blocks)
for (const n of NAMES) for (const l of lots(n).filter(l => grown(n, l))) {
  const o = [...db.outpost.iter()].find(o => o.town === l.town && o.n === l.post), way = unpackWay(l.way), hall = middle(homes4.find(t => t.name === n))
  assert(rule.grows.order.includes(l.name) && off2(l, o) <= rule.grows.near && off2(l, hall) > def.size * 3, `${n}'s ${l.name} is by its outpost, and not at home`)
  const before = [{x:o.doorX, z:o.doorZ}, ...roadOf(n, l.post), ...lots(n).filter(q => q.post === l.post && q.n < l.n).flatMap(q => unpackWay(q.way))]
  assert(before.some(c => off2(c, way[0]) < 1), `the road to ${n}'s ${l.name} goes out from the outpost's`); assert.deepEqual(way.at(-1), {x:l.doorX, z:l.doorZ})
}
assert.equal(db.townFall.count(), 0, 'and nothing of it fell')
for (const p of was.plans) { const now = db.townPlan.key.find(p.key); assert(now && now.blocks === p.blocks && now.full === p.full, p.key + ' is laid as it was') }
for (const b of was.blocks) assert(db.townBlocks.key.find(b.key), b.key + ' is still there')
for (const s of was.stumps) assert(db.felling.key.find(s.key)?.left <= s.left, 'no felled tree is back')
notes.push(`a saved room kept all it had, and ${by} s on all of them have one with ${wants[NAMES[0]].join(', ')}, a road from it, and ${NAMES.map(n => put[n]).join(' and ')} loads put down in it; ${on} s later ${NAMES.map(n => [n, lots(n).filter(l => grown(n, l)).map(l => l.name).join(' and ')]).filter(q => q[1]).map(q => q.join("'s ")).join(', ')} at the end of roads from them`)

// ---- A player walks in from its road ----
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
