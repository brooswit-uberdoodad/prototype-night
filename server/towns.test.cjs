// This game's two rival towns, Emberhold and Tidewatch (server/world.json
// towns), with the pinned engine's real reducers over in-memory tables and this
// game's rules, world and tile catalog.
// node server/towns.test.cjs ENGINE_CHECKOUT
// The checkout is the engine commit staging/static-void-package.lock.json
// locks, with network/world/node_modules (ci/engine.sh).
//   1. On every seed both towns lie far apart on dry, level ground, clear of
//      where players start, with a forest and a gold mine; every building's
//      door is on a road that leads to the hall and out of both gates.
//   2. With their only two players standing at the start, both dig, fell, build
//      and train, paying for every block and person, and send a raid; soldiers
//      carry real gear, and both players are told the same all along.
//   3. A player walks from the road into a finished hall, up its stairs to a
//      room on the second floor and out again, with a player's own input.
//   4. The gate and the wall by it: through on foot, and up to the wall walk.
//   5. A killing blow turns only that town on only that player, and the fallen
//      leave exactly what they had, once.
//   6. A room saved when Ember and Tide were camps: the towns are founded
//      there and the camps send out nobody more. Those already out stay where
//      they stood until they fall or the world changes (the engine keeps them).
// The engine's own network/world/towns.test.cjs covers the rules one by one:
// refused strokes, breaches and their mending, trees and stumps, saves.
'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const engine = path.resolve(process.argv[2] || '')
const world = path.join(engine, 'network/world')
assert(fs.existsSync(path.join(world, 'test-module.cjs')), 'usage: node server/towns.test.cjs ENGINE_CHECKOUT')
const game = path.join(__dirname, '..')
const lock = JSON.parse(fs.readFileSync(path.join(game, 'staging/static-void-package.lock.json'), 'utf8'))
const ts = require(path.join(world, 'node_modules/typescript'))
const pack = JSON.parse(fs.readFileSync(path.join(game, lock.world), 'utf8'))
const catalog = JSON.parse(fs.readFileSync(path.join(game, lock.tiles), 'utf8'))
const def = pack.towns, NAMES = ['ember', 'tide'], notes = []
assert.deepEqual(def.towns.map(t => t.name), NAMES)

function build(change) {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pn-towns-'))
  let file = path.join(game, lock.world)
  if (change) { const p = JSON.parse(JSON.stringify(pack)); change(p); file = out + '/World.json'; fs.writeFileSync(file, JSON.stringify(p)) }
  require(path.join(world, 'stage.cjs')).stage(out, {rules:path.join(game, lock.rules), world:file, catalog:path.join(game, lock.tiles)})
  const program = ts.createProgram(['survey', 'walk', 'items', 'arrow', 'spawns', 'impact', 'sweep', 'rules', 'nav', 'masonry', 'towns'].map(f => out + '/src/' + f + '.ts'),
    {strict:true, skipLibCheck:true, target:ts.ScriptTarget.ES2020, module:ts.ModuleKind.CommonJS, outDir:out + '/check'})
  const errors = ts.getPreEmitDiagnostics(program)
  assert.equal(errors.length, 0, ts.formatDiagnostics(errors, {getCanonicalFileName:f => f, getCurrentDirectory:() => out, getNewLine:() => '\n'}))
  program.emit()
  return {out, ...require(path.join(world, 'test-module.cjs'))(out)}
}
const made = build(), {api, client, timer, db, survey, rolls} = made
const {unpackBlocks, SECTION} = require(made.out + '/check/masonry.js')
const {blockOf} = require(made.out + '/check/towns.js')
const {findPath, flood, steer} = require(made.out + '/check/nav.js')

// ---- 1. Where they lie ----
const spread = [], surfaces = new Map()
const heightOf = (seed, x, z) => { // of the ground as it is sent, levelled
  const cx = Math.floor(x / survey.size), cz = Math.floor(z / survey.size), k = [seed, cx, cz].join()
  if (!surfaces.has(k)) surfaces.set(k, survey.surfaceOf(survey.materialize('alpha', seed, cx, cz)))
  return survey.heightAt(surfaces.get(k), x, z)
}
for (const seed of pack.seeds) {
  const towns = survey.townsOf(seed)
  assert.deepEqual(towns.map(t => t.name), NAMES, 'both stand on seed ' + seed)
  const middle = towns.map(({site:s}) => ({x:s.x + s.size / 2, z:s.z + s.size / 2}))
  const apart = Math.hypot(middle[0].x - middle[1].x, middle[0].z - middle[1].z)
  assert(apart > 200, `seed ${seed}: ${apart} cells apart`)
  spread.push(Math.round(apart))
  for (const {name, site, trees, plan} of towns) {
    assert(site.base >= 0 && Number.isInteger(site.base), `seed ${seed}: ${name} on dry ground`)
    for (const [x, z] of [[0, 0], [1, 0], [0, 1], [1, 1], [.5, .5]].map(([a, b]) => [Math.round(site.x + a * (site.size - 1)), Math.round(site.z + b * (site.size - 1))]))
      assert.equal(heightOf(seed, x, z), site.base + 0, `seed ${seed}: ${name} is level at ${x},${z}`)
    assert(trees.length > 200, `seed ${seed}: ${name}'s forest has ${trees.length} trees`)
    const mine = Math.hypot(site.mine.x - site.x - site.size / 2, site.mine.z - site.z - site.size / 2)
    assert(mine < 200, `seed ${seed}: ${name}'s mine is ${mine} cells off`)
    // Roads: one piece, that every door and both gates open on.
    const key = c => c.x + ',' + c.z, road = new Set(plan.works.flatMap(w => (w.cells ?? []).map(key)))
    const from = plan.works.find(w => w.cells).cells[0], seen = new Set([key(from)]), queue = [from]
    for (const c of queue) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = {x:c.x + dx, z:c.z + dz}; if (road.has(key(n)) && !seen.has(key(n))) { seen.add(key(n)); queue.push(n) } }
    assert.equal(seen.size, road.size, `seed ${seed}: ${name}'s roads are one`)
    for (const w of plan.works) if (w.front) assert(road.has(key(w.front)), `seed ${seed}: ${name}'s ${w.name} opens on a road`)
    assert.equal(plan.gates.length, 2, `seed ${seed}: ${name} has two gates`)
    for (const g of plan.gates) assert(road.has(key(g.in)) || [...road].some(k => { const [x, z] = k.split(',').map(Number); return Math.abs(x - g.in.x) + Math.abs(z - g.in.z) <= 3 }), `seed ${seed}: ${name}'s gate meets its road`)
    for (const n of ['hall', 'barracks']) assert.equal(def.structures[def.buildings[n].structure].levels.length, 2, n + ' has a second floor')
  }
}
notes.push(`both towns on ${pack.seeds.length} seeds, ${Math.min(...spread)} to ${Math.max(...spread)} cells apart`)

// ---- A room ----
const room = 'alpha', people = []
let clock = 1_000_000n, ticks = 0, dice = 2463534242
const roll = () => { dice ^= dice << 13; dice ^= dice >>> 17; dice ^= dice << 5; return (dice >>> 0) / 4294967296 }
const id = name => ({name, isEqual(o) { return o === this }, toHexString() { return 'c0ffee' + name }})
const person = who => { const p = client(who); p.timestamp.microsSinceUnixEpoch = clock; people.push(p); return p }
function run(seconds, look = () => {}, folk = true, m = made) {
  for (let i = 0; i < Math.round(seconds * 20); i++) {
    clock += 50_000n
    while (m.rolls.length < 64) m.rolls.push(roll())
    for (const p of people) p.timestamp.microsSinceUnixEpoch = clock
    const camp = m.db.campClock.roomId.find(room); if (folk && camp && ++ticks % 2 === 0) m.api.campTurn(m.timer(clock), {clock:camp})
    const attack = m.db.attackClock.roomId.find(room); if (attack) m.api.attackTurn(m.timer(clock), {clock:attack})
    const shot = m.db.shotClock.roomId.find(room); if (shot) m.api.shotTurn(m.timer(clock), {clock:shot})
    look()
  }
}
const text = v => JSON.stringify(v, (_, x) => typeof x === 'bigint' ? String(x) : x)
const me = p => db.player.identity.find(p.sender), bodyOf = p => db.motion.identity.find(p.sender)
const town = name => db.town.key.find(room + '/' + name)
const works = name => [...db.townWork.iter()].filter(w => w.town === room + '/' + name).sort((p, q) => p.index - q.index)
const folk = name => [...db.folk.iter()].filter(f => f.town === room + '/' + name && db.npc.key.find(f.key)?.health)
const unitOf = f => def.towns.find(t => f.town === room + '/' + t.name).units.find(u => u.creature === f.unit)
const carried = key => [...db.item.iter()].filter(i => i.owner === 'npc:' + key)
const setOf = key => text(Object.fromEntries(carried(key).map(i => [i.slot, i.def]).sort()))
const sorted = g => text(Object.fromEntries(Object.entries(g).sort()))
const told = p => text([api.townsInMyRoom(p), api.worksInMyWindow(p), api.masonryInMyWindow(p), api.stumpsInMyWindow(p),
  api.npcsInMyRoom(p), api.itemsInMyRoom(p).filter(i => !i.owner || i.owner.startsWith('npc:'))])

let a = person(id('A')), b = person(id('B'))
api.joinRoom(a, {roomId:room, intent:'host'}); api.joinRoom(b, {roomId:room, intent:'join'})
const seed = survey.seedFor(room, 0), sites = survey.townsOf(seed), full = me(a).health
for (const p of [a, b]) assert.equal(survey.seedFor(room, 0), pack.seeds[0])

// ---- 2. Left to themselves ----
const plans = new Map(), blocksOf = work => { if (!plans.has(work)) plans.set(work, unpackBlocks(db.townPlan.key.find(work).blocks)); return plans.get(work) }
const spent = {ember:{gold:0, wood:0, blocks:0, people:0}, tide:{gold:0, wood:0, blocks:0, people:0}}, first = {}
const before = new Map(), trained = new Set(), kitted = new Set(), known = new Set()
const start = Object.fromEntries(NAMES.map(n => [n, undefined]))
let agreed = 0, fellWith = {ember:{gold:0, wood:0}, tide:{gold:0, wood:0}}, had = new Map()
function books() {
  for (const s of db.townBlocks.iter()) {
    const was = before.get(s.key), name = s.work.split('/')[1]
    if (was === s.state) continue
    before.set(s.key, s.state)
    if (!start[name]) continue // what stood on the first day
    for (let k = 0; k < s.state.length; k++) if (parseInt(s.state[k], 36) > parseInt(was?.[k] ?? '0', 36)) {
      const price = blockOf(def, NAMES.indexOf(name), blocksOf(s.work)[s.section * SECTION + k].id)
      spent[name].gold += price.gold; spent[name].wood += price.wood; spent[name].blocks++
    }
  }
  for (const t of db.training.iter()) if (!trained.has(t.key + t.until)) {
    trained.add(t.key + t.until)
    const name = t.town.split('/')[1], {cost} = def.towns.find(d => d.name === name).units.find(u => u.creature === t.unit)
    spent[name].gold += cost.gold ?? 0; spent[name].wood += cost.wood ?? 0; spent[name].people++
  }
  const now = new Map([...db.folk.iter()].map(f => [f.key, f]))
  for (const [key, f] of had) if (!now.has(key)) { const n = f.town.split('/')[1]; fellWith[n].gold += f.gold; fellWith[n].wood += f.wood }
  had = now
  for (const name of NAMES) if (!start[name] && town(name)?.born >= def.start.workers) start[name] = {...town(name)}
}
const minutes = 11
run(minutes * 60, () => {
  books()
  if (ticks % 20) return
  for (const f of db.folk.iter()) if (!known.has(f.key) && db.npc.key.find(f.key)?.health) {
    known.add(f.key); kitted.add(f.unit)
    assert(unitOf(f).gear.map(sorted).includes(setOf(f.key)), f.unit + ' came with ' + setOf(f.key))
  }
  for (const name of NAMES) {
    const mark = (what, yes) => { if (yes) first[name + ' ' + what] ??= Math.round(Number(clock / 1_000_000n) / 60 * 10) / 10 }
    mark('barracks', works(name).some(w => w.name === 'barracks' && w.finished)); mark('raid', town(name)?.raids > 0)
    for (const role of ['fighter', 'archer']) mark(role, folk(name).some(f => f.unit === name + '-' + role))
  }
  assert.equal(told(a), told(b), 'both players are told the same'); agreed++
})
for (const name of NAMES) {
  for (const what of ['barracks', 'fighter', 'archer', 'raid']) assert(first[name + ' ' + what], `${name}: no ${what} in ${minutes} minutes`)
  assert(kitted.has(name + '-worker') && kitted.has(name + '-fighter') && kitted.has(name + '-archer'))
  assert(spent[name].blocks > 1000 && spent[name].people >= 5, text(spent))
  // Every coin: what came out of the mine less what was paid is what is left.
  const t = town(name), s = start[name], hands = folk(name).reduce((n, f) => n + f.gold, 0)
  assert.equal(t.gold + t.warGold + hands, s.gold + s.warGold + (s.ore - t.ore) - spent[name].gold - fellWith[name].gold, name + "'s gold, to the coin")
}
assert([...db.felling.iter()].some(f => !f.left), 'trees came down')
assert.deepEqual([me(a).x, me(a).z, me(a).health, me(b).health], [0, 0, full, full], 'the players never moved, and were left alone')
assert.equal(db.grudge.count(), 0)
notes.push(`${minutes} minutes with the players at the start: ` + NAMES.map(n => `${n} placed ${spent[n].blocks} blocks and trained ${spent[n].people}, barracks at ${first[n + ' barracks']} min, first raid at ${first[n + ' raid']}`).join('; ') + `; ${agreed} looks alike for both players`)

// ---- On foot ----
const ctx = () => ({...timer(clock), timestamp:{microsSinceUnixEpoch:clock}})
const scene = () => api.inside.sceneOf(ctx(), room, true)
// Leave and come back where the last place says: the world loads round it.
const visit = (p, x, z, y = 0) => {
  api.leave(p); people.splice(people.indexOf(p), 1)
  db.lastTile.identity.update({...db.lastTile.identity.find(p.sender), x, z, feet:y, feetSeed:BigInt(db.room.roomId.find(room).seedIndex)})
  const next = person(p.sender); api.joinRoom(next, {roomId:room, intent:'resume'}); return next
}
const at = p => { const m = bodyOf(p); return {x:Math.round(m.x), z:Math.round(m.z), y:m.y} }
/** Walk there on a path found over what stands now, with a player's input. */
function walkTo(p, goal, why) {
  for (let tries = 0; tries < 4; tries++) {
    const s = scene(), g = {columns:s.columns, solid:s.solid}, way = findPath(g, at(p), [goal])
    assert(way, why + ': no way there from ' + text(at(p)))
    for (let i = 0, n = 0; i < way.length && n < way.length * 12 + 200; n++) {
      const go = steer(bodyOf(p), way, i); i = go.at
      if (i >= way.length) return way
      api.stepIntent(p, {sequence:bodyOf(p).sequence + 1, mx:go.mx, mz:go.mz, act:go.act}); run(0.05, () => {}, false)
    }
  }
  assert.fail(why + ': stuck at ' + text(bodyOf(p)))
}
const inside = (w, c) => { const all = blocksOf(w.key), xs = all.map(q => q.x), zs = all.map(q => q.z)
  return c.x > Math.min(...xs) && c.x < Math.max(...xs) && c.z > Math.min(...zs) && c.z < Math.max(...zs) }
const site = sites[0].site, base = site.base, hall = works('ember').find(w => w.name === 'hall')
const front = sites[0].plan.works[0].front, door = {x:site.x + front.x, z:site.z + front.z}
const quiet = () => { for (const f of [...db.folk.iter()]) db.npc.key.update({...db.npc.key.find(f.key), health:0}); run(0.3) }

// ---- 3. Into the hall and upstairs ----
{
  a = visit(a, door.x, door.z, base); run(0.2, () => {}, false)
  const s = scene(), all = flood({columns:s.columns, solid:s.solid}, at(a), {inside:(x, z) => Math.abs(x - door.x) < 40 && Math.abs(z - door.z) < 40})
  const rooms = all.filter(c => inside(hall, c)), up = rooms.filter(c => c.y >= base + def.tilesets.town.storeyHeight && c.y < base + 2 * def.tilesets.town.storeyHeight)
  const ground = rooms.filter(c => c.y < base + 1)
  assert(ground.length > 60 && up.length > 60, `room to fight in: ${ground.length} cells below, ${up.length} above`)
  const far = list => list.reduce((p, q) => Math.hypot(q.x - door.x, q.z - door.z) > Math.hypot(p.x - door.x, p.z - door.z) ? q : p)
  walkTo(a, far(ground), 'the back of the hall'); const climbed = walkTo(a, far(up), 'the second floor')
  assert(bodyOf(a).y >= base + def.tilesets.town.storeyHeight, 'upstairs')
  assert.equal(me(a).health, full)
  walkTo(a, {...door, y:base}, 'out again')
  notes.push(`a player walked into the hall (${ground.length} open cells), up its stairs (${climbed.length} steps) to the second floor (${up.length}) and out`)
}

// ---- 4. The gate ----
{
  // Its people finish it: only the gate is looked at, so fast.
  for (let m = 0; m < 12 && !works('ember').some(w => w.finished && w.name === 'ring'); m++) run(60)
  const gate = works('ember').find(w => w.name === 'ring' && w.finished); assert(gate, 'the first gate stands')
  quiet(); for (const n of NAMES) db.town.key.update({...town(n), nextAt:clock + 3_600_000_000n})
  const g = sites[0].plan.gates.map(g => ({in:{x:site.x + g.in.x, z:site.z + g.in.z, y:base}, out:{x:site.x + g.out.x, z:site.z + g.out.z, y:base}}))
    .find(g => blocksOf(gate.key).some(q => Math.abs(q.x - (g.in.x + g.out.x) / 2) < 8 && Math.abs(q.z - (g.in.z + g.out.z) / 2) < 8))
  assert(g, 'at a road'); a = visit(a, g.out.x, g.out.z, base); run(0.2, () => {}, false)
  const s = scene(), xs = blocksOf(gate.key).map(q => q.x), zs = blocksOf(gate.key).map(q => q.z)
  const all = flood({columns:s.columns, solid:s.solid}, at(a), {inside:(x, z) => Math.abs(x - g.in.x) < 40 && Math.abs(z - g.in.z) < 40})
  const top = all.filter(c => c.y >= base + def.tilesets.town.storeyHeight && c.x >= Math.min(...xs) && c.x <= Math.max(...xs) && c.z >= Math.min(...zs) && c.z <= Math.max(...zs))
  assert(top.length > 30, 'a walk on top: ' + top.length)
  walkTo(a, g.in, 'through the gate'); const way = walkTo(a, top[top.length >> 1], 'the wall walk')
  notes.push(`through the gate, and up to its wall walk (${top.length} cells) by ${[...new Set(way.map(l => l.move))].join(' and ')}`)
}

// ---- 5. A killing blow ----
{
  a = visit(a, 0, 0); b = visit(b, 6, 6)
  for (const n of NAMES) db.town.key.update({...town(n), nextAt:clock})
  db.town.key.update({...town('ember'), gold:5000, wood:5000, warGold:1000, warWood:1000, raidAt:clock + 3_600_000_000n, raidUntil:0n})
  const fighter = () => folk('ember').find(f => f.unit === 'ember-fighter')
  for (let s = 0; s < 90 && !fighter(); s++) run(1)
  const v = fighter(); assert(v, 'one more is trained')
  const wield = [...db.item.iter()].find(i => i.def === 'sword' && !i.owner && i.roomId === room && Math.hypot(i.x, i.z) < 12); assert(wield)
  const put = (x, z) => { db.player.identity.update({...me(a), x, z}); db.lastTile.identity.delete(a.sender); db.motion.identity.update({...bodyOf(a), x, z}) }
  put(wield.x, wield.z); api.pickUp(a, {itemId:wield.id}); api.moveItem(a, {itemId:wield.id, to:'kit0.mainHand'}); api.setDrawn(a, {drawn:true}); put(0, 0)
  const set = carried(v.key).map(i => i.id).sort(), lying = () => [...db.item.iter()].filter(i => !i.owner).map(i => i.id)
  assert(set.length >= 4)
  for (let n = 0; n < 12 && db.npc.key.find(v.key)?.health; n++) {
    assert.equal(db.grudge.count(), 0, 'a wound alone turns nobody')
    db.npc.key.update({...db.npc.key.find(v.key), x:0, z:1}); db.npcBody.key.update({...db.npcBody.key.find(v.key), x:0, z:1, y:0})
    api.windUp(a, {sequence:me(a).actionSeq + 1, ax:0, az:1_000_000, strafe:0}); api.cancelAttack(a); run(1.5, () => {}, false)
  }
  assert(!db.npc.key.find(v.key)?.health, 'it falls')
  assert.deepEqual([...db.grudge.iter()].map(g => g.faction + '>' + g.who), ['ember>player:' + a.sender.toHexString()], 'only its town, only the killer')
  assert.deepEqual(set.filter(i => lying().includes(i)), set, 'all it had lies there')
  assert.equal(told(a) === told(b) || text(api.itemsInMyRoom(a)) === text(api.itemsInMyRoom(b)), true)
  notes.push(`a killing blow turned only ember on only the killer, and left its ${set.length} things`)
}

// ---- 6. A room from before ----
{
  const camp = name => ({name, structure:name + '-camp', enemies:NAMES.filter(n => n !== name), muster:[{x:-1, z:-2}, {x:0, z:-2}, {x:1, z:-2}],
    wave:[{creature:name + '-fighter', equipment:'sword', count:2, health:3, pace:.5, rest:1.2, gear:def.towns.find(t => t.name === name).units[1].gear}], first:1, every:25, cap:6})
  const old = build(p => { delete p.towns; p.camps = NAMES.map(camp)
    p.structures.push(...NAMES.map((n, i) => ({id:31 + i, name:n + '-camp', root:true, radius:5, landmark:{min:14, max:18}, flatten:true, object:205}))) })
  people.length = 0
  const was = old.client(id('A')); was.timestamp.microsSinceUnixEpoch = clock; people.push(was)
  old.api.joinRoom(was, {roomId:room, intent:'host'}); run(3, () => {}, true, old)
  assert(old.db.campUnit.count() >= 4, 'both camps had sent people out')
  const next = require(path.join(world, 'test-module.cjs'))(made.out, old.db) // as a publish keeps them
  people.length = 0
  const back = next.client(was.sender), left = next.db.campUnit.count()
  back.timestamp.microsSinceUnixEpoch = clock; people.push(back)
  run(30, () => {}, true, next)
  assert(next.db.campUnit.count() <= left, 'the camps send out nobody more')
  assert.deepEqual([...next.db.town.iter()].map(t => t.name).sort(), NAMES)
  assert(next.db.folk.count() >= 2 * def.start.workers, 'both towns are peopled')
  notes.push('a saved room gains the towns, and its old camps send out nobody more')
  fs.rmSync(old.out, {recursive:true, force:true})
}
fs.rmSync(made.out, {recursive:true, force:true})
console.log('PASS towns: ' + notes.join('; '))
