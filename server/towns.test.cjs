// This game's four rival towns, Emberhold, Tidewatch, Briarfell and Duskmoor
// (server/world.json towns), with the pinned engine's real reducers over in-memory tables and this
// game's rules, world and tile catalog.
// node server/towns.test.cjs ENGINE_CHECKOUT
// The checkout is the engine commit staging/static-void-package.lock.json
// locks, with network/world/node_modules (ci/engine.sh).
//   1. On every seed all four towns lie far apart on dry, level ground, clear of
//      where players start, with a forest and a gold mine; every building's
//      door is on a road that leads to the hall and out of both gates.
//   2. Whoever is new comes in by a gate of one of the towns. With both
//      players far from them all, by the tower, all four dig, fell, build
//      and train, paying for every block and person, and send a raid; soldiers
//      carry real gear, and both players are told the same all along.
//   2b. Whoever falls gets up by a gate of the town that thinks best of them,
//      on clear ground, with all they had, and nothing else changes.
//   3. A player walks from the road into a finished hall, up its stairs to a
//      room on the second floor and out again, with a player's own input.
//   4. The gate and the wall by it: through on foot, and up to the wall walk.
//   5. The sawmill, the smithy, the stable, the watchtower, the chapel and the sigil spire: once they stand, workers put their wood down
//      in the mill, archers can be trained, and the smith makes pieces out of
//      what the town has, which its own people come to wear; a player can
//      walk round inside all six, riders come from the stable, archers keep
//      watch from the top of the tower, and a healer trained at the chapel waits
//      in its ward, walks to somebody hurt and mends them with a shot of their
//      own, the same shot a player sends with a staff. The spire goes up after
//      the first stretch of wall with its gate and before the rest of the ring;
//      a caster trained there waits in the study two floors up, comes down on
//      foot when the town raids, and its bolts, the same as a player's with a
//      wand, hurt the rival's people. There they call up one fighter each, who
//      strikes for them and is gone when their time is up.
//   6. A town's own soldiers trade up: a fighter and an archer walk to better
//      gear, take it, fight with it and leave the piece it replaced, once, for a
//      player to pick up. A second sword like theirs moves nobody.
//   7. A killing blow costs that player, and no other, 40 with that town and
//      earns 20 with each of its rivals: one is after them for two minutes, the
//      others never. The compass is told so, and the fallen leave exactly what they
//      had, once.
//   8. A room saved when Ember and Tide were camps: on the first look the camps'
//      members go with the gear they were sent out with and the towns are
//      founded; what players have or lies on the ground is not touched, then or
//      on any later look, reconnect or second publish.
//   9. Part 2 again in the other coast world, Beta, at the same time in a
//      process of its own (node server/towns.test.cjs ENGINE_CHECKOUT beta).
//      All four towns must have built and trained there as well.
// The engine's own tests in network/world cover the rules one by one: refused
// strokes, breaches and their mending, trees and stumps, saves (towns.test.cjs),
// and gear behind walls and in doorways (towns-gear.test.cjs). The siege works
// and its crews are in server/siege.test.cjs.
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
const oldLand = require('./levelled.cjs')(path.join(game, lock.world)) // rooms begun before natural land
const ts = require(path.join(world, 'node_modules/typescript'))
const pack = JSON.parse(fs.readFileSync(oldLand, 'utf8'))
const catalog = JSON.parse(fs.readFileSync(path.join(game, lock.tiles), 'utf8'))
const def = pack.towns, NAMES = ['ember', 'tide', 'briar', 'dusk'], notes = []
const beta = process.argv[3] === 'beta'
const other = beta ? undefined : new Promise(done => {
  const child = require('node:child_process').spawn(process.execPath, [__filename, engine, 'beta'], {stdio:['ignore', 'pipe', 'inherit']})
  let said = ''; child.stdout.on('data', d => { said += d }); child.on('close', code => done({code, said}))
})
assert.deepEqual(def.towns.map(t => t.name), NAMES)

function build(change) {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pn-towns-'))
  let file = oldLand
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
const {blockOf, landOf} = require(made.out + '/check/towns.js')
const {findPath, flood, standAt, steer} = require(made.out + '/check/nav.js')
const follows = require('./on-foot.cjs')(require(made.out + '/check/walk.js'))

// ---- 1. Where they lie ----
const spread = [], surfaces = new Map()
const heightOf = (seed, x, z) => { // of the ground as it is sent, levelled
  const cx = Math.floor(x / survey.size), cz = Math.floor(z / survey.size), k = [seed, cx, cz].join()
  if (!surfaces.has(k)) surfaces.set(k, survey.surfaceOf(survey.materialize('alpha', seed, cx, cz)))
  return survey.heightAt(surfaces.get(k), x, z)
}
for (const seed of beta ? [] : pack.seeds) {
  const towns = survey.townsOf(seed)
  assert.deepEqual(towns.map(t => t.name), NAMES, 'all four stand on seed ' + seed)
  const middle = towns.map(({site:s}) => ({x:s.x + s.size / 2, z:s.z + s.size / 2}))
  middle.forEach((p, i) => middle.slice(0, i).forEach((q, j) => {
    const apart = Math.hypot(p.x - q.x, p.z - q.z)
    assert(apart > (i < 2 ? 200 : 150), `seed ${seed}: ${NAMES[i]} is ${apart} cells from ${NAMES[j]}`)
    spread.push(Math.round(apart))
  }))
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
if (!beta) notes.push(`four towns on ${pack.seeds.length} seeds, ${Math.min(...spread)} to ${Math.max(...spread)} cells apart`)

// ---- A room ----
const room = beta ? 'beta' : 'alpha', people = []
let clock = 1_000_000n, ticks = 0, dice = 2463534242
const roll = () => { dice ^= dice << 13; dice ^= dice >>> 17; dice ^= dice << 5; return (dice >>> 0) / 4294967296 }
const id = name => ({name, isEqual(o) { return o === this }, toHexString() { return 'c0ffee' + name }})
const person = who => { const p = client(who); p.timestamp.microsSinceUnixEpoch = clock; people.push(p); return p }
// Leave and come back where the last place says: the world loads round it.
const visit = (p, x, z, y = 0) => {
  api.leave(p); people.splice(people.indexOf(p), 1)
  db.lastTile.identity.update({...db.lastTile.identity.find(p.sender), x, z, feet:y, feetSeed:BigInt(db.room.roomId.find(room).seedIndex)})
  const next = person(p.sender); api.joinRoom(next, {roomId:room, intent:'resume'}); return next
}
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
const unitOf = f => { const t = def.towns.find(t => f.town === room + '/' + t.name); return [...t.units, ...t.called].find(u => u.creature === f.unit) }
const learnt = name => def.towns.find(t => t.name === name).studies.filter(s => db.training.key.find(room + '/' + name + '/study/' + s.name)?.unit === 'known:' + s.name)
const wholeOf = f => unitOf(f).health + learnt(f.town.split('/')[1]).reduce((n, s) => n + (s.units.includes(f.unit) ? s.health ?? 0 : 0), 0)
const carried = key => [...db.item.iter()].filter(i => i.owner === 'npc:' + key)
// What they have on. What an earlier job left them, and their pay, is theirs too and in their backpack.
const worn = key => carried(key).filter(i => !i.slot.startsWith('pack:'))
const personalGold = i => i.def === 'gold' && /^pack:[0-9]+$/.test(i.slot) && Number(i.slot.slice(5)) >= 3
const setOf = key => text(Object.fromEntries(worn(key).map(i => [i.slot, i.def]).sort()))
const sorted = g => text(Object.fromEntries(Object.entries(g).sort()))
const told = p => text([api.townsInMyRoom(p), api.worksInMyWindow(p), api.masonryInMyWindow(p), api.stumpsInMyWindow(p)])
// Two players can't stand on one spot, so the one nearer somebody at the edge of
// what is sent sees them first. Everybody else both are told of, and the same.
const met = p => new Map([...api.npcsInMyRoom(p).map(n => [n.key, n]), ...api.itemsInMyRoom(p).filter(i => !i.owner || i.owner.startsWith('npc:')).map(i => ['item ' + i.id, i])])
const reach = (p, row) => { const who = row.key ?? (row.owner && row.owner.slice(4)), at = (who && db.npcBody.key.find(who)) ?? row, m = me(p); return Math.max(Math.abs(at.x - m.x), Math.abs(at.z - m.z)) }
function alike(p, q) {
  assert.equal(told(p), told(q), 'both players are told the same')
  const one = met(p), two = met(q)
  for (const [k, row] of one) if (two.has(k)) assert.equal(text(row), text(two.get(k)), 'and of the same people')
  for (const [mine, theirs, near, far] of [[one, two, p, q], [two, one, q, p]]) for (const [k, row] of mine)
    if (!theirs.has(k)) assert(reach(near, row) < reach(far, row) && reach(far, row) > 40, k + ' is told only to whoever is nearer')
}

let a = person(id('A')), b = person(id('B'))
api.joinRoom(a, {roomId:room, intent:'host'}); api.joinRoom(b, {roomId:room, intent:'join'})
const seed = survey.seedFor(room, 0), sites = survey.townsOf(seed), full = me(a).health
const scores = p => Object.fromEntries(api.myReputation(p).map(r => [r.town.split('/').pop(), r.score])), LIMITS = def.reputation, naught = Object.fromEntries(NAMES.map(n => [n, 0]))
{
  const middle = p => Math.min(...sites.map(({site:s}) => Math.hypot(s.x + s.size / 2 - me(p).x, s.z + s.size / 2 - me(p).z)))
  for (const p of [a, b]) { assert(middle(p) < sites[0].site.size / 2 + 45, 'in at a town'); assert.deepEqual(scores(p), naught, 'none of which knows anything of them') }
  assert(api.myReputation(a).every(r => r.least === LIMITS.least && r.most === LIMITS.most), 'and says how far it goes')
}
a = visit(a, 0, 0); b = visit(b, 0, 0)
assert.equal(seed, pack.seeds[beta ? 1 : 0])
/** Whom a town raids: the nearest of the others. */
const rivalOf = name => { const from = sites.find(s => s.name === name).site, off = s => Math.hypot(s.site.x - from.x, s.site.z - from.z)
  return sites.filter(s => s.name !== name).reduce((p, q) => off(q) < off(p) ? q : p).name }

// ---- 2. Left to themselves ----
const plans = new Map(), blocksOf = work => { if (!plans.has(work)) plans.set(work, unpackBlocks(db.townPlan.key.find(work).blocks)); return plans.get(work) }
const nothing = () => ({gold:0, wood:0, stone:0, ore:0, metal:0, gems:0, food:0, blocks:0, people:0, jobs:0, rides:0, land:0}), spent = Object.fromEntries(NAMES.map(n => [n, nothing()])), first = {}
const before = new Map(), landed = new Set(), trained = new Set(), making = new Set(), kitted = new Set(), known = new Set()
const start = Object.fromEntries(NAMES.map(n => [n, undefined]))
const payroll = new Map() // pay is a personal backpack stack, not the worker's carried mining gold
let agreed = 0, fellWith = Object.fromEntries(NAMES.map(n => [n, {gold:0, wood:0}])), had = new Map()
function books() {
  for (const w of db.townWork.iter()) if (!landed.has(w.key)) { // its ground, paid for once, before it is begun
    landed.add(w.key); const name = w.town.split('/')[1]; if (!start[name]) continue // what stood on the first day
    const {gold} = landOf(def, sites.find(s => s.name === name).plan.works[w.index]); spent[name].gold += gold; spent[name].land += gold
  }
  for (const s of db.townBlocks.iter()) {
    const was = before.get(s.key), name = s.work.split('/')[1]
    if (was === s.state) continue
    before.set(s.key, s.state)
    if (!start[name]) continue // what stood on the first day
    for (let k = 0; k < s.state.length; k++) if (parseInt(s.state[k], 36) > parseInt(was?.[k] ?? '0', 36)) {
      const price = blockOf(def, NAMES.indexOf(name), blocksOf(s.work)[s.section * SECTION + k].id)
      for (const what of ['gold', 'wood', 'stone', 'gems']) spent[name][what] += price[what] ?? 0; spent[name].blocks++
    }
  }
  for (const key of making) if (!db.training.key.find(key)) making.delete(key)
  for (const t of db.training.iter()) {
    if (t.unit.startsWith('ridden:')) continue // what a saved town's riders were given: for nothing
    if (t.unit.startsWith('ride:')) { // a mount or a catapult: paid once, as work on it begins, however long that takes
      if (making.has(t.key)) continue
      making.add(t.key)
      const name = t.town.split('/')[1], {rides} = def.towns.find(d => d.name === name).units.find(u => u.rides?.ridable === t.unit.slice(5))
      for (const [what, n] of Object.entries(rides.cost)) spent[name][what] += n; spent[name].rides++
      continue
    }
    const study = /^(study|known):/.test(t.unit), row = t.key + (study ? '' : t.until)
    if (/^(called|fell|make|forge):/.test(t.unit) || trained.has(row)) continue // whoever is called costs nothing, nor does where somebody fell; a smithy works later than this looks
    trained.add(row)
    const name = t.town.split('/')[1], d = def.towns.find(d => d.name === name), {cost} = study ? d.studies.find(o => o.name === t.unit.slice(6)) : d.units.find(u => u.creature === t.unit)
    for (const [what, n] of Object.entries(cost)) spent[name][what] += n; if (!study) spent[name].people++
  }
  for (const r of db.hiring.iter()) if (r.until && !trained.has(r.key + r.until)) { // there, paid for and learning it: once
    trained.add(r.key + r.until)
    const name = r.town.split('/')[1], {cost} = def.towns.find(d => d.name === name).units.find(u => u.creature === r.unit)
    for (const [what, n] of Object.entries(cost)) spent[name][what] += n; spent[name].jobs++
    const wages = (payroll.get(r.key) ?? 0) + (cost.gold ?? 0)
    payroll.set(r.key, wages)
    const purse = carried(r.key).filter(personalGold)
    assert.equal(purse.reduce((n, i) => n + db.stack.id.find(i.id).amount, 0), wages, r.key + ' keeps the gold of each paid job, to the coin')
    assert(purse.every(i => i.scope === 'pack:npc:' + r.key && !db.issued.id.find(i.id)), r.key + ' owns its wages, not town finds or issued gear')
  }
  const now = new Map([...db.folk.iter()].map(f => [f.key, f]))
  for (const [key, f] of had) if (!now.has(key)) { const n = f.town.split('/')[1]; fellWith[n].gold += f.gold; fellWith[n].wood += f.wood }
  had = now
  for (const name of NAMES) if (!start[name] && town(name)?.born >= def.start.workers) start[name] = {...town(name)}
}
const minutes = 16
/** Everybody new, with what they came with. */
const meet = () => {
  for (const f of db.folk.iter()) if (!known.has(f.key + f.unit) && db.npc.key.find(f.key)?.health) {
    known.add(f.key + f.unit); kitted.add(f.unit)
    // A job that names the least it starts with may begin with that and more of the same set, for as long as the town is short; every other comes with all of one.
    const {kit, gear = kit ?? [{}], least} = unitOf(f), has = Object.fromEntries(worn(f.key).map(i => [i.slot, i.def]))
    if (least) assert(least.every(slot => has[slot]) && gear.some(g => Object.entries(has).every(([slot, d]) => g[slot] === d)), f.unit + ' came with ' + text(has))
    else assert(gear.map(sorted).includes(setOf(f.key)), f.unit + ' came with ' + setOf(f.key))
    if (f.unit.endsWith('-archer')) assert(works(f.town.split('/')[1]).some(w => w.name === 'mill' && w.finished), 'bowyers need the sawmill')
    if (f.unit.endsWith('-healer')) assert(works(f.town.split('/')[1]).some(w => w.name === 'temple' && w.finished), 'healers come from the chapel')
    if (f.unit.endsWith('-caster')) assert(works(f.town.split('/')[1]).some(w => w.name === 'arcane' && w.finished), 'casters come from the spire')
    if (f.unit.endsWith('-crew')) assert(works(f.town.split('/')[1]).some(w => w.name === 'siege' && w.finished), 'crews come from the siege works')
    if (f.unit.endsWith('-rider')) assert(works(f.town.split('/')[1]).some(w => w.name === 'stable' && w.finished), 'riders come from the stable')
  }
}
run(minutes * 60, () => {
  books()
  if (ticks % 20) return
  meet()
  for (const name of NAMES) {
    const mark = (what, yes) => { if (yes) first[name + ' ' + what] ??= Math.round(Number(clock / 1_000_000n) / 60 * 10) / 10 }
    mark('wood', folk(name).some(f => f.wood > 0)); mark('gold', folk(name).some(f => f.gold > 0)); mark('barracks', works(name).some(w => w.name === 'barracks' && w.finished)); mark('raid', town(name)?.raids > 0)
    mark('fighter', folk(name).some(f => f.unit === name + '-fighter'))
  }
  alike(a, b); agreed++
})
for (const name of NAMES) {
  for (const what of ['barracks', 'fighter', ...beta && name === 'ember' ? [] : ['raid']]) assert(first[name + ' ' + what], `${name}: no ${what} in ${minutes} minutes`)
  for (const role of ['worker', 'fighter']) assert(kitted.has(name + '-' + role))
  assert(spent[name].blocks > 1000 && spent[name].people >= 5 && spent[name].land && spent[name].stone > 300, text(spent)) // more stone than it began with
  // Every coin: what came out of the mine less what was paid is what is left.
  assert(first[name + ' wood'] && first[name + ' gold'], name + ' felled and dug'); const t = town(name), s = start[name], hands = folk(name).reduce((n, f) => n + f.gold, 0)
  assert.equal(t.gold + t.warGold + hands, s.gold + s.warGold + (s.ore - t.ore) - spent[name].gold - fellWith[name].gold, name + "'s gold, to the coin")
}
assert([...db.felling.iter()].some(f => !f.left), 'trees came down')
assert.deepEqual([me(a).x, me(a).z, me(a).health, me(b).health], [0, 0, full, full], 'the players by the tower never moved, and were left alone'); assert(Math.hypot(bodyOf(a).x - bodyOf(b).x, bodyOf(a).z - bodyOf(b).z) >= .6, 'side by side, not on one spot')
assert.deepEqual([db.reputation.count(), db.grudge.count()], [0, 0])
notes.push(`${minutes} minutes with the players far from both: ` + NAMES.map(n => `${n} placed ${spent[n].blocks} blocks and trained ${spent[n].people}, barracks at ${first[n + ' barracks'] ?? 'more than ' + minutes} min, first raid at ${first[n + ' raid'] ?? 'more than ' + minutes}`).join('; ') + `; ${agreed} looks alike for both players`)
if (beta) { fs.rmSync(made.out, {recursive:true, force:true}); console.log(notes.join('; ')); process.exit(0) }

// ---- On foot ----
const ctx = () => ({...timer(clock), timestamp:{microsSinceUnixEpoch:clock}})
const scene = () => api.inside.sceneOf(ctx(), room, true)
const at = p => { const m = bodyOf(p); return {x:Math.round(m.x), z:Math.round(m.z), y:m.y} }
/** Walk there on a path found over what stands now, with a player's input. */
function walkTo(p, goal, why) {
  for (let tries = 0; tries < 4; tries++) {
    const s = scene(), g = {columns:s.columns, solid:s.solid}, way = findPath(g, at(p), [goal])
    assert(way, why + ': no way there from ' + text(at(p)))
    for (let i = 0, n = 0; i < way.length && n < way.length * 12 + 200; n++) {
      const go = steer(bodyOf(p), way, i); i = go.at
      if (i >= way.length) return way
      api.stepIntent(p, {sequence:bodyOf(p).sequence + 1, mx:go.mx, mz:go.mz, act:go.act}); run(0.05) // and everybody else goes on: who stands in a doorway makes way
    }
  }
  assert.fail(why + ': stuck at ' + text(bodyOf(p)))
}
const inside = (w, c) => { const all = blocksOf(w.key), xs = all.map(q => q.x), zs = all.map(q => q.z)
  return c.x > Math.min(...xs) && c.x < Math.max(...xs) && c.z > Math.min(...zs) && c.z < Math.max(...zs) }
const site = sites[0].site, base = site.base, hall = works('ember').find(w => w.name === 'hall')
const front = sites[0].plan.works[0].front, door = {x:site.x + front.x, z:site.z + front.z}
const quiet = () => { for (const f of [...db.folk.iter()]) db.npc.key.update({...db.npc.key.find(f.key), health:0}); run(0.3) }
/** What the healers of every town make of their real chances to raise somebody, looked at after each tick, by the engine's own rules (townsfolk.ts call): somebody fell within 8 cells
 *  of them no longer ago than the data says, a foe they can see is within 14 and about as high, there is room to rise there with nothing between, and they are free to act and
 *  have nobody up already. passed: whoever was looked at with such a chance before and after it, and raised nobody. */
function chances() {
  const RAISES = 8, SIGHT = 14, BODY = 1.8, tally = {fell:new Set(), near:new Set(), foe:new Set(), raised:0, passed:[]}, last = new Map(), off = (p, q) => Math.hypot(p.x - q.x, p.z - q.z)
  const {characterOf, sightIn, feudIn, targetOf} = api.inside
  const chance = f => {
    const at = clock + 50_000n, key = 'npc:' + f.key, b = db.npcBody.key.find(f.key), calls = unitOf(f).calls
    const lie = [...db.training.iter()].filter(r => r.unit.startsWith('fell:') && r.until > at).map(r => { const [x, z, y] = r.unit.slice(5).split(',').map(Number); return {x, z, y, id:r.key + r.until} }).filter(g => off(g, b) <= RAISES)
    for (const g of lie) tally.near.add(g.id)
    if (!lie.length) return
    const c = characterOf(ctx(), key), s = scene(), feud = feudIn(ctx(), room), sight = sightIn(ctx(), room, feud), me = targetOf(s.world, c)
    const others = [...db.npcBody.iter()].filter(o => o.key !== f.key && db.npc.key.find(o.key)?.health > 0 && off(o, b) < 30).map(o => { const it = characterOf(ctx(), 'npc:' + o.key); return {it, ...targetOf(s.world, it)} })
    const foe = others.find(o => (o.it.faction && o.it.faction !== c.faction && feud.enemies(c.faction, o.it.faction)) && off(o, me) <= SIGHT && Math.abs(o.y - me.y) <= 2 && !sight.hidden(c, {...o.it, x:o.x, z:o.z}))
    if (!foe) return
    for (const g of lie) tally.foe.add(g.id)
    const wind = db.attack.key.find(key), reel = db.hitState.key.find(key)
    if (b.vy || b.grip || b.readyAt > at || b.downUntil > at || ['windup', 'release'].includes(wind?.phase) || (reel && reel.until > at) || db.toppled.key.find(key)) return
    if ([...db.training.iter()].filter(r => r.unit === 'called:' + f.key).length >= calls.most) return
    const feet = p => targetOf(s.world, {...c, ...p, body:{...b, ...p}}).y
    return lie.find(g => { const down = feet(g); if (Math.abs(down - me.y) > 4) return false
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        const x = Math.round(g.x) + dx, z = Math.round(g.z) + dz, y = standAt({columns:s.columns, solid:s.solid, slopes:s.slopes}, x, z, g.y); if (y === undefined) continue
        const low = feet({x, z, y}), n = Math.ceil(off({x, z}, b) * 4); if (low > down + .6 || low < down - 2.5 || Math.abs(low - me.y) > 2 || [...others, me].some(o => off(o, {x, z}) < 1 && Math.abs(o.y - low) < BODY)) continue
        if (![.7, BODY * .9].some(up => Array.from({length:n}, (_, i) => (i + 1) / n).some(d => s.world.solid(b.x + (x - b.x) * d, me.y + (low - me.y) * d + up, b.z + (z - b.z) * d)))) return true
      }
      return false })
  }
  const look = () => {
    for (const r of db.training.iter()) if (r.unit.startsWith('fell:')) tally.fell.add(r.key + r.until)
    for (const name of NAMES) for (const f of folk(name)) if (f.unit === name + '-healer') {
      const was = last.get(f.key), up = [...db.training.iter()].filter(r => r.unit === 'called:' + f.key).length, now = chance(f)
      if (was && up > was.up) tally.raised++
      else if (was?.chance && now && f.nextAt !== was.nextAt) tally.passed.push(`${f.key.split(':')[1]} at ${clock / 1_000_000n} s: ${was.chance.id}`)
      last.set(f.key, {chance:now, up, nextAt:f.nextAt})
    }
  }
  return {tally, look, chance}
}
/** At once, wherever the battle has got to: a healer the town took on itself is stood on open ground outside a gate, and one of its soldiers strikes one of two more of the rival's,
 *  there for this alone, down beside them. From the blow on it is the healer's own, by the rules: they have as long as the fallen lie there. Only who they raise where that one fell
 *  counts, not whoever is raised elsewhere meanwhile. */
function fallBeside(name, chance, each) {
  const rival = rivalOf(name), body = key => db.npcBody.key.find(key), alive = key => db.npc.key.find(key)?.health > 0, off = (p, q) => Math.hypot(p.x - q.x, p.z - q.z)
  const {fallen} = def.towns.find(t => t.name === name).units.find(u => u.creature === name + '-healer').calls, {plan, site} = sites.find(t => t.name === name)
  const place = (key, c, more = {}) => { db.npcBody.key.update({...body(key), x:c.x, z:c.z, y:c.y, vy:0, crouch:false, grip:0}); db.npc.key.update({...db.npc.key.find(key), x:c.x, z:c.z, ...more}); db.route.key.delete(key) }
  const healer = folk(name).find(f => f.unit === name + '-healer' && !chance(f))?.key, striker = folk(name).find(f => f.unit === name + '-fighter')?.key, model = folk(rival).sort((p, q) => (q.unit === rival + '-fighter') - (p.unit === rival + '-fighter'))[0]?.key
  assert(healer, 'a healer of its own'); assert(striker, 'and a soldier'); assert(model, 'and one of the rival to go by')
  // Seven cells in a row, clear on both sides, as far from everybody and from where anybody fell as there is outside a gate.
  const s = scene(), others = [...db.npcBody.iter()].filter(o => alive(o.key) && ![healer, striker].includes(o.key)).concat([...db.training.iter()].filter(r => r.unit.startsWith('fell:')).map(r => { const [x, z] = r.unit.slice(5).split(',').map(Number); return {x, z} }))
  const row = plan.gates.flatMap(g => { const from = {x:site.x + g.out.x, z:site.z + g.out.z}; from.y = standAt(s, from.x, from.z, site.base)
    const open = new Set(flood({columns:s.columns, solid:s.solid}, from, {inside:(x, z) => off({x, z}, from) < 16}).filter(c => Math.abs(c.y - from.y) < .1).map(c => c.x + ',' + c.z))
    return [...open].map(k => { const [x, z] = k.split(',').map(Number); return {x, z, y:from.y} }).filter(c => [-1, 0, 1].every(dz => [0, 1, 2, 3, 4, 5, 6].every(dx => open.has((c.x + dx) + ',' + (c.z + dz)))))
  }).map(c => ({...c, clear:Math.min(...others.map(o => off(o, {x:c.x + 3, z:c.z})))})).sort((p, q) => q.clear - p.clear || p.x - q.x || p.z - q.z)[0]
  assert(row?.clear > 4, 'open ground outside a gate'); const cell = d => ({x:row.x + d, z:row.z, y:row.y})
  const [falls, stands] = [1, 2].map(n => {
    const spawn = `town:${rival}#${900_000 + n}`, key = room + '/' + spawn
    db.npc.insert({...db.npc.key.find(model), key, spawn, health:3}); db.npcBody.insert({...body(model), key, readyAt:0n, downUntil:0n})
    db.allegiance.insert({...db.allegiance.key.find('npc:' + model), key:'npc:' + key}); db.folk.insert({...db.folk.key.find(model), key, job:'', at:'', gold:0, wood:0, foe:'', shun:'', leg:0, legAt:clock, nextAt:clock, raid:true, climbing:false})
    return key
  })
  // A real blow, as soon as their weapon is in hand: until it lands everybody is held where they are stood.
  const was = [healer, striker].map(key => ({key, ...body(key)})), hold = () => { place(healer, cell(0)); place(striker, cell(3)); place(falls, cell(4), {health:1}); place(stands, cell(5)) }
  for (let i = 0; i < 40 && alive(falls); i++) { hold(); if (body(striker).readyAt <= clock) api.inside.perform(ctx(), api.inside.characterOf(ctx(), 'npc:' + striker), {act:'swing', ax:1000, az:0}, scene()); run(.5, each) }
  assert(!alive(falls), 'one of them falls by a blow'); if (alive(striker)) place(striker, was[1]) // or they would have the other as well
  const fell = clock, up = () => [...db.training.iter()].find(r => r.unit === 'called:' + healer), whom = () => { const r = up(); return r && body(`${room}/town:${name}#${r.key.split('/').pop()}`) }
  for (let s = 0; s < fallen * 10 && !up(); s++) run(.1, each)
  each(); const by = whom(), raised = !!by && off(by, cell(4)) < 3
  for (const {key, ...c} of was) if (alive(key)) place(key, c)
  for (const key of [falls, stands]) { for (const i of carried(key)) db.item.id.delete(i.id); db.npc.key.delete(key); db.npcBody.key.delete(key); db.allegiance.key.delete('npc:' + key); db.folk.key.delete(key) }
  return {raised, after:Number(clock - fell) / 1e6}
}

// ---- 2b. Up again, at the town that likes them best ----
{
  const key = n => room + '/' + n + '/player:' + a.sender.toHexString()
  const set = marks => { for (const n of NAMES) { db.reputation.key.delete(key(n)); if (marks[n]) db.reputation.insert({key:key(n), roomId:room, faction:n, who:'player:' + a.sender.toHexString(), score:marks[n], at:clock}) } }
  const homeOf = p => sites.map(({name, site:s}) => ({name, off:Math.hypot(s.x + s.size / 2 - me(p).x, s.z + s.size / 2 - me(p).z)})).sort((q, r) => q.off - r.off)[0]
  const things = () => text([...db.item.iter()].filter(i => i.owner === a.sender.toHexString()).map(i => [i.id, i.def, i.slot]).sort())
  const sword = db.item.insert({id:0n, roomId:room, def:'sword', owner:'', slot:'', scope:room, x:me(a).x, z:me(a).z}); api.pickUp(a, {itemId:sword.id}); api.moveItem(a, {itemId:sword.id, to:'kit0.mainHand'})
  const had = things(), seen = new Set(); assert(had.includes('kit0.mainHand'), 'with a sword')
  const fall = marks => {
    set(marks); db.player.identity.update({...me(a), health:0}); run(1, () => {}, false)
    const masonry = text([...db.townBlocks.iter()])
    api.actionIntent(a, {sequence:me(a).actionSeq + 1, choice:10})
    assert(me(a).health > 0, 'up again'); const {name, off} = homeOf(a), {x, z, y} = bodyOf(a)
    assert(off < sites[0].site.size / 2 + 45, 'at a town: ' + off); assert(!scene().solid(Math.round(x), Math.round(z)), 'on clear ground')
    for (const q of [...db.npcBody.iter()].filter(q => db.npc.key.find(q.key)?.health).concat([bodyOf(b)])) assert(Math.hypot(q.x - x, q.z - z) >= .99 || Math.abs(q.y - y) > 3, 'clear of everybody')
    const {plan, site} = sites.find(t => t.name === name), s = scene()
    const gates = plan.gates.map(g => ({x:site.x + g.out.x, z:site.z + g.out.z})).map(g => ({...g, y:standAt(s, g.x, g.z, site.base)})) // on the open ground
    assert(findPath(s, at(a), gates), 'with a way to a gate')
    assert.equal(things(), had, 'with all they had'); assert.deepEqual(scores(a), {...naught, ...marks}, 'and what they are known for')
    assert.equal(text([...db.townBlocks.iter()]), masonry, 'the towns stand as they stood')
    return name
  }
  for (const n of NAMES) assert.equal(fall({[n]:5}), n)
  assert.equal(fall({ember:20, tide:-40, briar:19, dusk:-1}), 'ember')
  assert.equal(fall({ember:-300, tide:-120, briar:-121, dusk:-320}), 'tide', 'the best of four that are all after them')
  for (let n = 0; n < 40 && seen.size < 4; n++) seen.add(fall({ember:-7, tide:-7, briar:-7, dusk:-7}))
  assert.equal(seen.size, 4, 'any of the four, when it is all one')
  for (let n = 0; n < 6; n++) assert(['briar', 'dusk'].includes(fall({ember:-7, tide:-7})), 'and never one that likes them less')
  set({}); api.dropItem(a, {itemId:sword.id}); notes.push('whoever falls gets up by a gate of the town that thinks best of them, also when none does, and of any of the four when it is all one, with all they had')
}

// ---- 3. Into the hall and upstairs ----
{
  a = visit(a, door.x, door.z, base); run(0.2, () => {}, false)
  const s = scene(), all = flood({columns:s.columns, solid:s.solid}, at(a), {inside:(x, z) => Math.abs(x - door.x) < 40 && Math.abs(z - door.z) < 40})
  const rooms = all.filter(c => inside(hall, c)), up = rooms.filter(c => c.y >= base + def.tilesets.town.storeyHeight && c.y < base + 2 * def.tilesets.town.storeyHeight)
  const ground = rooms.filter(c => c.y < base + 1)
  assert(ground.length > 60 && up.length > 60, `room to fight in: ${ground.length} cells below, ${up.length} above`)
  // Not to where somebody of the hall's stands and waits: they are not asked to move.
  const stood = [...db.npcBody.iter()].filter(q => db.npc.key.find(q.key)?.health), free = c => !stood.some(q => Math.hypot(q.x - c.x, q.z - c.z) < 1.5 && Math.abs(q.y - c.y) < 3)
  const far = list => list.filter(free).reduce((p, q) => Math.hypot(q.x - door.x, q.z - door.z) > Math.hypot(p.x - door.x, p.z - door.z) ? q : p)
  walkTo(a, far(ground), 'the back of the hall'); const climbed = walkTo(a, far(up), 'the second floor')
  assert(bodyOf(a).y >= base + def.tilesets.town.storeyHeight, 'upstairs')
  assert.equal(me(a).health, full)
  walkTo(a, {...door, y:base}, 'out again')
  notes.push(`a player walked into the hall (${ground.length} open cells), up its stairs (${climbed.length} steps) to the second floor (${up.length}) and out`)
}

// ---- 4. The gate ----
// What happens at the mill, the smithy, the stable, the tower, the chapel and the spire meanwhile, for part 5.
const mended = {shots:new Map(), halos:new Map(), veils:new Set(), hidden:0}, spire = {}, begun = w => [...db.townBlocks.iter()].some(b => b.work === w.key && /[^0]/.test(b.state))
const trade = {loads:0, made:new Map(), smithed:new Set(), taken:new Set(), watch:new Set(), wall:new Set()}, held = key => carried(key).find(i => i.slot === 'kit0.mainHand')
const roomOf = (w, name) => JSON.parse(db.townPlan.key.find(w.key).spots).find(s => s.name.includes(name))
// An archer, or what one can become: somebody who shoots from where they stand.
const looksOut = f => ['archer', 'crossbowman', 'scattergunner'].some(j => f.unit === 'ember-' + j)
let wooden = new Map(), forging = new Map(), pieces = new Set([...db.item.iter()].map(i => i.id))
function trades() {
  const mill = works('ember').find(w => w.name === 'mill' && w.finished), smith = works('ember').find(w => w.name === 'smith' && w.finished), now = new Map()
  for (const f of db.folk.iter()) {
    now.set(f.key, f.wood); const at = db.npcBody.key.find(f.key)
    if (mill && at && !f.wood && wooden.get(f.key) && inside(mill, at) && db.npc.key.find(f.key).health) trade.loads++
  }
  wooden = now
  if (ticks % 20) return
  if (!spire.after && works('ember').some(w => w.name === 'arcane' && begun(w))) { const ring = works('ember').filter(w => w.name === 'ring'); spire.after = {stood:ring.filter(w => w.finished).length, begun:ring.filter(begun).length} }
  meet()
  for (const f of folk('ember')) if (f.job === 'watch' && db.npcBody.key.find(f.key).y > base + 2 * def.tilesets.town.storeyHeight) { assert(looksOut(f), f.unit + ' keeps no watch'); trade.watch.add(f.key) }
  for (const f of folk('ember')) {
    const w = f.job === 'watch' && works('ember').find(w => w.name === 'ring' && f.at.startsWith(w.key + '#')), at = w && db.npcBody.key.find(f.key)
    if (at && inside(w, at) && at.y > base + def.tilesets.town.storeyHeight - 0.2) { assert(looksOut(f), f.unit + ' keeps no watch'); trade.wall.add(f.key) }
  }
  // What the smithy makes goes on one of the town's shelves (the engine's holdings.ts). A piece is the smith's when work on one like it
  // has just come to its end there, and nowhere else in the town.
  const after = new Map([...db.craft.iter()].filter(c => c.paid && c.town === room + '/ember').map(c => [c.key + ' ' + c.until, c])), ended = [...forging].filter(([k]) => !after.has(k)).map(([, c]) => c)
  const makes = (c, item) => def.buildings[db.townWork.key.find(c.work)?.name]?.recipes?.find(r => r.name === c.recipe)?.items?.[item]
  if (smith) for (const c of after.values()) if (c.work === smith.key) trade.smithed.add(c.recipe)
  for (const i of db.item.iter()) if (!pieces.has(i.id)) {
    pieces.add(i.id); const by = i.owner === 'stock:' + room + '/ember' ? ended.filter(c => makes(c, i.def)) : []
    if (by.length && by.every(c => c.work === smith?.key)) trade.made.set(i.id, i.def)
  }
  forging = after
  for (const i of trade.made.keys()) { const who = db.item.id.find(i)?.owner; if (who?.startsWith('npc:' + room + '/town:ember')) trade.taken.add(i) }
}
{
  // Its people finish it, with all it takes in stock and no war on, so fast. On
  // the way the sawmill, the smithy, the stable, the watchtower, the chapel, the first wall and the spire go up (part 5 goes in); wood is short from
  // when the mill stands until the first load is brought to it.
  // A soldier falls every now and then once it does, so there is food for an archer, and for a rider once the stable
  // stands, a healer once the chapel does and a caster once the spire does.
  const lay = () => { for (const n of NAMES) for (const resource of ['stone', 'metal', 'gems']) { const key = `${room}/${n}/stock/${resource}`, row = db.townStock.key.find(key); if (row) db.townStock.key.update({...row, amount:5000, war:1000}); else db.townStock.insert({key, roomId:room, town:`${room}/${n}`, resource, amount:5000, war:1000}) } }
  // The town's outposts are built by the same people, so the spire stands some minutes later than without them.
  for (let m = 0; m < 110 && !(['archer', 'rider', 'healer', 'caster'].every(u => kitted.has('ember-' + u)) && trade.watch.size && trade.wall.size && works('ember').some(w => w.finished && w.name === 'ring')); m++) {
    const milled = works('ember').some(w => w.name === 'mill' && w.finished), short = milled && !trade.loads
    const wanted = milled && !kitted.has('ember-archer') || [['stable', 'rider'], ['temple', 'healer'], ['arcane', 'caster']].some(([at, unit]) => works('ember').some(w => w.name === at && w.finished) && !kitted.has('ember-' + unit))
    const old = wanted && folk('ember').find(f => f.unit === 'ember-fighter')
    if (old) db.npc.key.update({...db.npc.key.find(old.key), health:0})
    for (const n of NAMES) db.town.key.update({...town(n), gold:5000, wood:short ? 0 : 5000, warGold:1000, warWood:1000, raidAt:clock + 3_600_000_000n, raidUntil:folk(n).some(f => f.raid) ? 1n : 0n}) // who is out on one is called home
    lay()
    run(30, trades)
  }
  const gate = works('ember').find(w => w.name === 'ring' && w.finished); assert(gate, 'the first gate stands')
  // One healer waits in the ward until somebody is hurt, goes to them on foot and mends them: see part 5.
  { const temple = works('ember').find(w => w.name === 'temple'), ward = roomOf(temple, 'ward'), body = key => db.npcBody.key.find(key)
    const waits = () => folk('ember').find(f => f.unit === 'ember-healer' && Math.hypot(body(f.key).x - ward.x, body(f.key).z - ward.z) < 4 && Math.abs(body(f.key).y - ward.y) < 1)
    for (let s = 0; s < 120 && !waits(); s++) run(1, trades)
    const healer = waits(); assert(healer, 'a healer waits in the ward'); mended.from = {...body(healer.key)}
    a = visit(a, door.x, door.z, base)
    const hurt = folk('ember').filter(f => f.unit === 'ember-fighter').map(f => f.key).find(k => Math.hypot(body(k).x - ward.x, body(k).z - ward.z) > 8); assert(hurt, 'a fighter somewhere else')
    const whole = wholeOf(folk('ember').find(f => f.key === hurt)); db.npc.key.update({...db.npc.key.find(hurt), health:1}); let last = {...body(healer.key)}
    for (let s = 0; s < 90 && db.npc.key.find(hurt).health < whole; s++) run(1, () => {
      trades(); if (db.veil.key.find('npc:' + hurt)) mended.hidden++; const {x, z} = body(healer.key); assert(Math.hypot(x - last.x, z - last.z) < 1, 'it goes on foot'); last = {x, z}
      for (const p of db.projectile.iter()) if (db.shotBy.id.find(p.id)?.who.match('/town:(tide|briar|dusk)')) continue; /* the others' healers mend their own */ else if (p.kind === 'halo') { assert(!p.vx && !p.vy && !p.vz && mended.shots.size, 'left by a light, and stays'); mended.halos.set(p.id, {...p}) } else if (p.kind === 'veil') mended.veils.add(p.id); else if (p.kind === 'mend') { assert(db.shotBy.id.find(p.id).who.startsWith('npc:' + room + '/town:ember'), 'by one of its own'); mended.shots.set(p.id, {...p}) }
    })
    assert.equal(db.npc.key.find(hurt).health, whole, 'the hurt fighter is whole again'); assert(mended.shots.size >= whole - 1, 'one health a shot'); assert(mended.halos.size >= whole - 1 && mended.halos.size <= mended.shots.size, 'and a halo by whom it mends: ' + mended.halos.size); assert(mended.veils.size && mended.veils.size <= mended.shots.size && mended.hidden, 'who goes unseen a while')
    assert(!NAMES.slice(1).some(n => folk(n).some(f => db.npc.key.find(f.key).health > wholeOf(f))))
    // By now the smithy has taught its people both of its plates, the sawmill and the stable theirs, and they are the better for it.
    const knows = learnt('ember').map(s => s.name); for (const s of ['plate', 'shafts', 'tack', 'plate-two']) assert(knows.includes(s), 'Emberhold has not learnt ' + s + ': ' + knows)
    assert.equal(whole, 6); assert(folk('ember').some(f => f.unit === 'ember-fighter' && db.npc.key.find(f.key).health === 6), 'fighters in both plates') }
  // A caster waits in the study two floors up until Emberhold raids, then goes down and along on foot and hurts one of the rival's with their own bolts: see part 5.
  { const arcane = works('ember').find(w => w.name === 'arcane'), study = roomOf(arcane, 'study'), body = key => db.npcBody.key.find(key), up = 2 * def.tilesets.town.storeyHeight
    const waits = () => folk('ember').find(f => f.unit === 'ember-caster' && Math.hypot(body(f.key).x - study.x, body(f.key).z - study.z) < 4 && Math.abs(body(f.key).y - study.y) < 1)
    assert(study.y >= base + up, 'the study is on the third floor')
    // With every bed taken, the spire takes nobody on until somebody dies or a new home is up.
    for (let s = 0; s < 900 && !waits(); s++) run(1, trades)
    const caster = waits(); assert(caster, 'a caster waits in the study'); const look = () => ({...body(caster.key), floorless:!!db.toppled.key.find('npc:' + caster.key)}); let last = look(), gone = false
    db.town.key.update({...town('ember'), raidAt:clock, raidUntil:0n}); spire.shots = new Map(); spire.sigils = new Set(); spire.eyes = new Set(); spire.hurt = 0; spire.called = new Map()
    // Whoever they call up: one each at most, right beside who called them, for as long as the data says.
    const calls = () => {
      const rows = [...db.training.iter()].filter(r => r.unit.startsWith('called:')), by = rows.map(r => r.unit); assert.equal(new Set(by).size, by.length, 'one each')
      for (const r of rows) { const [, name, , n] = r.key.split('/'), key = `${room}/town:${name}#${n}`, it = body(key), at = body(r.unit.slice(7))
        if (!spire.called.has(key)) {
          const raised = db.folk.key.find(key)?.unit === name + '-raised'; spire.called.set(key, {name, raised, until:r.until, struck:false})
          assert(!it || !at || Math.hypot(it.x - at.x, it.z - at.z) < (raised ? 12 : 7), raised ? 'near the healer who raised them' : 'beside who called them') } }
      for (const s of db.shotBy.iter()) { const c = spire.called.get(s.who.slice(4)); if (c) c.struck = true }
      for (const [key, c] of spire.called) assert(clock <= c.until + 100_000n || !body(key), 'gone when their time is up')
    }
    const hit = p => p.hits > 0
    const raising = chances()
    // On foot all the way, or down with a floor the raiders break under them (on-foot.cjs; fall.test.cjs shows what it lets through).
    for (let s = 0; s < 420 && !(spire.hurt && gone && [...spire.called.values()].some(c => c.struck && !c.raised) && [...spire.called.values()].some(c => c.raised)); s++) run(1, () => {
      trades(); calls(); raising.look(); const at = body(caster.key)
      if (at && db.npc.key.find(caster.key)?.health) { const now = look(), wrong = follows(last, now, (x, z) => scene().columns(x, z)); assert(!wrong, wrong); last = now; if (at.y < base + 1) gone = true }
      for (const p of db.projectile.iter()) if (p.kind === 'sigil') { spire.sigils.add(p.id); assert(!p.vx && !p.vy && !p.vz && spire.shots.size, 'left by a bolt, and stays') } else if (p.kind === 'eye') spire.eyes.add(p.id); else if (p.kind === 'arcane') {
        const who = db.shotBy.id.find(p.id)?.who; if (!spire.shots.has(p.id)) assert(NAMES.some(n => who?.startsWith('npc:' + room + '/town:' + n)), "by a town's own")
        if (!spire.shots.has(p.id) || hit(p) && !hit(spire.shots.get(p.id))) { spire.shots.set(p.id, {...p, ember:who?.includes('town:ember') ?? spire.shots.get(p.id).ember}); if (hit(p) && spire.shots.get(p.id).ember) spire.hurt++ }
      }
    })
    // Whether somebody falls near a healer with a foe of theirs still about is up to the battle. A healer who has the chance has to take it. Where nobody had one it is brought about there and then, and the raising is still theirs alone: one who raises somebody by themselves after this doesn't count.
    const had = raising.tally; spire.raising = `${had.fell.size} fell in the raid, ${had.near.size} within reach of a healer and ${had.foe.size} of those with a foe in sight; ${had.raised} raised by themselves, ${had.passed.length} let pass`
    assert.deepEqual(had.passed, [], 'no healer lets a real chance go by: ' + spire.raising)
    spire.staged = ![...spire.called.values()].some(c => c.raised) && fallBeside('ember', raising.chance, () => { calls(); raising.look() })
    assert(gone, 'the caster came down'); assert(spire.hurt, 'and a bolt of theirs hurt one of the rival: ' + spire.shots.size + ' shots'); assert(spire.sigils.size && spire.sigils.size <= spire.shots.size, 'and they leave a sigil where they land'); assert(spire.eyes.size && spire.eyes.size <= spire.shots.size, 'and an eye over it')
    assert([...spire.called.values()].some(c => c.struck && !c.raised), 'and somebody they called up struck at them: ' + spire.called.size + ' called'); assert([...spire.called.values()].some(c => c.raised), 'and a healer raised somebody who fell')
    if (spire.staged) assert(spire.staged.raised, 'the healer beside whom one fell raised them, not another somewhere else'); assert.deepEqual(had.passed, [], 'nor let one go by after the raid') }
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

// ---- 5. The sawmill, the smithy, the stable, the watchtower, the chapel and the spire ----
{
  const recipes = def.buildings.smith.recipes, mill = works('ember').find(w => w.name === 'mill'), smith = works('ember').find(w => w.name === 'smith'), stable = works('ember').find(w => w.name === 'stable'), tower = works('ember').find(w => w.name === 'tower'), temple = works('ember').find(w => w.name === 'temple'), arcane = works('ember').find(w => w.name === 'arcane')
  assert(arcane?.finished && mill?.finished && smith?.finished && stable?.finished && tower?.finished && temple?.finished, 'all six stand')
  assert(trade.loads > 0, 'wood is put down in the mill')
  assert(kitted.has('ember-archer'), 'archers train once the mill stands')
  assert(kitted.has('ember-rider'), 'and riders once the stable does')
  assert(trade.smithed.size && [...trade.smithed].every(n => recipes.some(r => r.name === n)), 'the smith makes what the data lists: ' + [...trade.smithed])
  assert(trade.made.size && [...trade.made.values()].every(d => recipes.some(r => r.items?.[d])), 'and what it made is there: ' + [...trade.made.values()])
  assert(trade.taken.size, 'and somebody of the town wears what was made there: ' + trade.made.size + ' made')
  assert(trade.watch.size, 'an archer keeps watch from the top of the tower')
  assert(trade.wall.size, 'and another from the walk on the town wall')
  const first = def.order.slice(0, def.order.indexOf('arcane')).filter(n => n === 'ring').length
  assert(first >= 4, 'a stretch of wall and its gate come before the spire'); assert.deepEqual(spire.after, {stood:first, begun:first}, 'the spire went up right after the first wall, before the rest of it')
  const sizes = []
  for (const [w, names] of [[mill, ['stores', 'saws']], [smith, ['forge', 'armory']], [stable, ['stalls', 'tack']], [tower, ['armory', 'lookout']], [temple, ['altar', 'ward', 'scriptorium']], [arcane, ['stillroom', 'library', 'study']]]) {
    const f = sites[0].plan.works[w.index].front, step = {x:site.x + f.x, z:site.z + f.z, y:base}
    a = visit(a, step.x, step.z, base); run(0.2, () => {}, false)
    const s = scene(), open = flood({columns:s.columns, solid:s.solid}, at(a), {inside:(x, z) => Math.abs(x - step.x) < 30 && Math.abs(z - step.z) < 30}).filter(c => inside(w, c) && c.y < base + 1)
    assert(open.length > 60, `room to fight in the ${w.name}: ${open.length} cells`); sizes.push(open.length)
    for (const n of names) walkTo(a, roomOf(w, n), `the ${w.name}'s ${n}`)
    walkTo(a, step, 'out again')
  }
  // A staff or a wand on the ground, as a fallen healer's or caster's lies there: the same shot from a player, who has no side and so nobody to mend.
  const same = (def, theirs) => {
    const it = db.item.insert({id:0n, roomId:room, def, owner:'', slot:'', scope:room, x:me(a).x, z:me(a).z}); api.pickUp(a, {itemId:it.id})
    api.moveItem(a, {itemId:it.id, to:'kit0.mainHand'}); run(1, () => {}, false)
    const had = new Set([...db.projectile.iter()].map(p => p.id)); api.shootIntent(a, {sequence:me(a).actionSeq + 1, ax:0, ay:500_000, az:-866_025})
    const mine = [...db.projectile.iter()].find(p => !had.has(p.id)), speed = p => Math.round(Math.hypot(p.vx, p.vy, p.vz))
    assert(mine, `a player's ${def} shoots`); assert.deepEqual([mine.kind, speed(mine), mine.gravity], [theirs.kind, speed(theirs), theirs.gravity], `the ${def}'s shot is the same as a townsman's`)
    assert.equal(text(api.projectilesInMyRoom(a)), text(api.projectilesInMyRoom(b)), 'told to both players'); run(5, () => {}, false); api.dropItem(a, {itemId:it.id})
  }
  const bolt = [...spire.shots.values()].find(p => p.ember); assert.equal(bolt.kind, 'arcane')
  same('staff', [...mended.shots.values()][0]); same('wand', bolt)
  notes.push(`a healer walked out of the chapel's ward and mended a fighter with ${mended.shots.size} shots of their own kind (${mended.halos.size} halos left, ${mended.veils.size} times unseen), and a player's staff sends the same one`)
  notes.push(`the spire went up after ${first} pieces of wall; a caster came down from its study on foot, ${[...spire.called.values()].filter(c => !c.raised).length} were called up, ${[...spire.called.values()].filter(c => c.raised).length} raised where somebody fell (${spire.raising}${spire.staged ? `; then, right after those 420 seconds, a fall by a healer was staged, who raised them ${spire.staged.after} s later` : ''}), and ${spire.hurt} of the town's bolts hurt ${rivalOf('ember')}'s people on a raid (${spire.shots.size} sent, ${spire.sigils.size} sigils and ${spire.eyes.size} eyes left), and a player's wand sends the same one`)
  notes.push(`${trade.loads} loads of wood put down in the sawmill, ${trade.made.size} pieces made at the smithy (${[...new Set(trade.made.values())].join(' and ')}), ${trade.taken.size} of them worn by its people; riders from the stable, ${trade.watch.size} archers on watch up the tower and ${trade.wall.size} on the wall; a player walked all six, up to the lookout, the chapel's scriptorium and the spire's study (${sizes.join(', ')} open cells)`)
}

// ---- 6. Trading up ----
let veteran, foe
{
  a = visit(a, 0, 0); b = visit(b, 6, 6)
  const worth = def => made.rules.items[def].worth ?? 0
  for (const n of NAMES) db.town.key.update({...town(n), nextAt:clock, gold:5000, wood:5000, warGold:1000, warWood:1000, raidAt:clock + 3_600_000_000n, raidUntil:0n})
  const one = (name, role, def) => folk(name).find(f => f.unit === name + '-' + role && (!def || held(f.key)?.def === def))
  // Of whichever of Emberhold's rivals has both: after the war so far one may have hardly anybody.
  const foes = () => NAMES.slice(1).find(n => one(n, 'fighter', 'sword') && one(n, 'archer', 'bow'))
  for (let s = 0; s < 240 && !(foes() && one('ember', 'fighter')); s++) run(1)
  // One in four comes with a better weapon than those, and others soon take one up: with no such two after
  // all that, a fighter and an archer of one of them are handed the plain ones, to have something to trade up from.
  foe = foes() ?? NAMES.slice(1).find(n => one(n, 'fighter') && one(n, 'archer')); assert(foe, 'a fighter and an archer of one of its rivals')
  const cast = [['fighter', 'sword'], ['archer', 'bow']].map(([role, def]) => {
    const f = one(foe, role, def) ?? one(foe, role), arm = held(f.key)
    if (arm.def !== def) { db.item.id.update({...arm, def}); db.npcBody.key.update({...db.npcBody.key.find(f.key), equipment:'item:' + def}) }
    return f
  })
  // Nobody new, nobody else about.
  for (const n of NAMES) db.town.key.update({...town(n), nextAt:clock + 3_600_000_000n, raidAt:clock + 3_600_000_000n})
  const rival = one('ember', 'fighter'), keep = new Set([...cast, rival].map(f => f.key))
  for (const f of db.folk.iter()) if (!keep.has(f.key)) db.npc.key.update({...db.npc.key.find(f.key), health:0})
  // The two of them walk home, however far off they were: to stand by a gate, or up on the tower.
  { const at = f => db.npcBody.key.find(f.key), {site, plan} = sites.find(s => s.name === foe)
    const home = f => { const b = at(f); return b.y > site.base + 1 || plan.gates.some(g => Math.hypot(b.x - site.x - g.in.x, b.z - site.z - g.in.z) < 12) }
    let still = 0, s = 0
    // What a fight left on their way, or their own smithy has ready, is not for them yet, or one would come home with better than it is about to be offered.
    const clear = () => { for (const i of [...db.item.iter()]) if (!i.owner && i.roomId === room && (Math.hypot(i.x - site.x, i.z - site.z) < 120 || cast.some(f => Math.hypot(i.x - at(f).x, i.z - at(f).z) < 30))) db.item.id.update({...i, x:sites[0].site.x, z:sites[0].site.z}) }
    for (; s < 180 && still < 5; s++) { const was = cast.map(at); clear(); run(1); still = cast.every((f, i) => home(f) && Math.hypot(at(f).x - was[i].x, at(f).z - was[i].z) < .1) ? still + 1 : 0 }
    assert(still === 5, 'both are home: ' + cast.map(f => [at(f).x - site.x, at(f).z - site.z].map(Math.round)).join(' and '))
    notes.push(`the two of ${foe} who trade up were home after ${s} s`) }
  const g = () => { const s = scene(); return {columns:s.columns, solid:s.solid} }
  // One player comes by to watch, not in anybody's way: who stands in a nook of a house has one way out. The other stays far off.
  { const at = db.npcBody.key.find(cast[0].key), {x, z, y} = flood(g(), {x:Math.round(at.x), z:Math.round(at.z), y:at.y}, {inside:(x, z) => Math.hypot(x - at.x, z - at.z) < 13}).filter(n => Math.abs(n.y - at.y) < .1).at(-1)
    a = visit(a, x, z, y); run(1) }
  // Nothing is made, and nothing goes but the oldest gear of the fallen, which
  // the engine clears when more than 40 pieces lie about.
  const all = new Map([...db.item.iter()].map(i => [i.id, i])), kept = () => {
    for (const i of db.item.iter()) assert.equal(all.get(i.id)?.def, i.def, 'nothing is made')
    for (const [i, was] of all) assert(db.item.id.find(i) || !was.owner, `the ${was.def} somebody had is still there`)
  }
  const ends = ['battleaxe', 'longbow'].map((def, k) => {
    const body = db.npcBody.key.find(cast[k].key), from = {x:Math.round(body.x), z:Math.round(body.z), y:body.y}, old = held(cast[k].key)
    assert(worth(def) > worth(old.def))
    // One on watch up the tower comes down for what lies by its door.
    const {site, plan} = sites.find(s => s.name === foe), door = body.y > site.base + 1 && plan.works[works(foe).find(w => w.name === 'tower').index].front
    if (door) Object.assign(from, {x:site.x + door.x, z:site.z + door.z, y:site.base})
    const spot = flood(g(), from, {inside:(x, z) => Math.hypot(x - from.x, z - from.z) < 9}).filter(n => Math.abs(n.y - from.y) < .1 && (door ? Math.hypot(n.x - body.x, n.z - body.z) < 11 : Math.hypot(n.x - from.x, n.z - from.z) > 5))[k * 3]
    assert(spot, 'open ground by the gate')
    const lay = (def, x, z) => { const i = [...db.item.iter()].find(i => i.def === def && !i.owner && i.roomId === room); assert(i, 'a spare ' + def); db.item.id.update({...i, x, z}); return i }
    if (!k) lay('sword', from.x, from.z)   // no better than its own, and at its feet
    return {key:cast[k].key, old, better:lay(def, spot.x, spot.z)}
  })
  // What earlier fights left lying near the two is out of the way, so that there is one better thing for each.
  for (const i of [...db.item.iter()]) if (!i.owner && i.roomId === room && !ends.some(e => e.better.id === i.id) && !(i.def === 'sword' && Math.hypot(i.x - db.npcBody.key.find(ends[0].key).x, i.z - db.npcBody.key.find(ends[0].key).z) < 1)
    && ends.some(e => { const b = db.npcBody.key.find(e.key); return Math.hypot(i.x - b.x, i.z - b.z) < 30 })) db.item.id.update({...i, x:sites[0].site.x, z:sites[0].site.z})
  const last = new Map()
  for (let s = 0; s < 60 && !ends.every(e => held(e.key).id === e.better.id); s++) run(1, () => {
    kept()
    for (const e of ends) {
      const {x, z} = db.npcBody.key.find(e.key), was = last.get(e.key), now = held(e.key); last.set(e.key, {x, z})
      if (was) assert(Math.hypot(x - was.x, z - was.z) < 1, 'it goes on foot')
      assert([e.old.id, e.better.id].includes(now.id), `it trades its ${e.old.def} only for the ${e.better.def}, not a ${now.def}`)
      if (now.id === e.better.id) e.swapped ??= {x, z}
    }
  })
  for (const e of ends) {
    assert.equal(held(e.key).id, e.better.id, `it takes the ${e.better.def}`)
    assert.equal(db.npcBody.key.find(e.key).equipment, 'item:' + e.better.def, 'and has it in hand')
    assert(worn(e.key).length >= 3, 'with the rest of its gear')
    const left = db.item.id.find(e.old.id), {x, z} = e.swapped
    assert(!left.owner && Math.hypot(left.x - x, left.z - z) < 3, `the ${e.old.def} it had lies where it traded`)
  }
  run(20); kept(); for (const e of ends) assert.equal(held(e.key).id, e.better.id, 'and that is that')
  assert.equal(text(api.itemsInMyRoom(a)), text(api.itemsInMyRoom(b)), 'both players are told the same')
  // It fights with what it took up.
  { const at = db.npcBody.key.find(ends[0].key); let cut = false
    const {x, z, y} = flood(g(), {x:Math.round(at.x), z:Math.round(at.z), y:at.y}, {inside:(x, z) => Math.hypot(x - at.x, z - at.z) < 3}).find(n => Math.abs(n.y - at.y) < .1 && Math.hypot(n.x - at.x, n.z - at.z) >= .9) // beside them may be a wall
    db.npc.key.update({...db.npc.key.find(rival.key), x, z, health:50}); db.npcBody.key.update({...db.npcBody.key.find(rival.key), x, z, y})
    for (let s = 0; s < 15 && !cut; s++) run(1, () => { for (const c of db.crescent.iter()) if (c.weapon === 'battleaxe' && db.shotBy.id.find(c.id)?.who === 'npc:' + ends[0].key) cut = true })
    assert(cut, 'it strikes with the battle axe') }
  db.npc.key.update({...db.npc.key.find(rival.key), health:0})
  // A player picks up what it left, by where it lies.
  const left = db.item.id.find(ends[0].old.id); a = visit(a, Math.round(left.x), Math.round(left.z), db.npcBody.key.find(ends[0].key).y); run(.2, () => {}, false)
  api.pickUp(a, {itemId:left.id}); assert.equal(db.item.id.find(left.id).owner, a.sender.toHexString(), 'a player takes up the sword it left')
  api.moveItem(a, {itemId:left.id, to:'kit0.mainHand'}); kept()
  veteran = ends[0]
  notes.push(foe + "'s own fighter and archer walked to a battleaxe and a longbow, left the sword and bow they had, and a player took up the sword")
}

// ---- 7. A killing blow ----
{
  // With the sword it left, on the fighter that has the battle axe now.
  a = visit(a, 0, 0); b = visit(b, 6, 6)

  const v = veteran, set = carried(v.key).map(i => i.id).sort(), lying = () => [...db.item.iter()].filter(i => !i.owner).map(i => i.id)
  assert(carried(v.key).filter(i => !personalGold(i)).length >= 4 && set.includes(v.better.id))
  for (let n = 0; n < 12 && db.npc.key.find(v.key)?.health; n++) {
    assert.equal(db.reputation.count(), 0, 'a wound alone turns nobody')
    db.npc.key.update({...db.npc.key.find(v.key), x:0, z:1}); db.npcBody.key.update({...db.npcBody.key.find(v.key), x:0, z:1, y:0})
    api.windUp(a, {sequence:me(a).actionSeq + 1, ax:0, az:1_000_000, strafe:0}); api.cancelAttack(a); run(1.5, () => {}, false)
  }
  assert(!db.npc.key.find(v.key)?.health, 'it falls')
  const rest = Object.fromEntries(NAMES.map(n => [n, n === foe ? 0 : 20])) // each of the other three thinks better of them
  assert.deepEqual([scores(a), scores(b)], [{...rest, [foe]:-40}, naught], 'only its town turns, only on the killer, and every rival of it thinks better of them')
  assert.equal(db.grudge.count(), 0, 'in place of a grudge')
  assert.deepEqual(set.filter(i => lying().includes(i)), set, 'all it had lies there, the battle axe too')
  assert.equal(db.item.id.find(v.old.id).owner, a.sender.toHexString(), 'and the sword it gave up is still the player\'s')
  assert.equal(text(api.itemsInMyRoom(a)), text(api.itemsInMyRoom(b)))
  // It gets over it a point at a time, in the two minutes this game gives one killing; what the rivals think stays.
  assert.deepEqual(LIMITS, {kill:{loss:40, gain:20}, block:{loss:2, gain:1}, fade:3, least:-320, most:200})
  const since = clock, waited = () => Number(clock - since) / 1e6
  run(60); assert(Math.abs(scores(a)[foe] + 20) <= 1, 'half of it after a minute: ' + scores(a)[foe])
  run(118 - waited()); assert(scores(a)[foe] < 0, 'not a moment sooner')
  run(121 - waited()); assert.deepEqual(scores(a), rest, 'and then it leaves them be')
  notes.push(`a killing blow cost only the killer 40 with ${foe} and earned 20 with each of its three rivals, and left its ${set.length} things; two minutes on ${foe} had let that go`)
}

// ---- 8. A room from before ----
{
  const camp = name => ({name, structure:name + '-camp', enemies:NAMES.filter(n => n !== name), muster:[{x:-1, z:-2}, {x:0, z:-2}, {x:1, z:-2}],
    wave:[{creature:name + '-fighter', equipment:'sword', count:2, health:3, pace:.5, rest:1.2, gear:def.towns.find(t => t.name === name).units.find(u => u.creature === name + '-fighter').gear}], first:1, every:25, cap:6})
  // Its world had the camps, under these numbers (31 and 32 on staging once), and no lodge, which has 31 now.
  const old = build(p => { delete p.towns; delete p.ridables; p.camps = NAMES.map(camp)
    p.structures = p.structures.filter(s => s.name !== 'lodge')
    p.structures.push(...NAMES.map((n, i) => ({id:31 + i, name:n + '-camp', root:true, radius:5, landmark:{min:14, max:18}, flatten:true, object:205}))) })
  people.length = 0
  const was = old.client(id('A')); was.timestamp.microsSinceUnixEpoch = clock; people.push(was)
  old.api.joinRoom(was, {roomId:room, intent:'host'}); run(3, () => {}, true, old)
  const {db} = old, left = [...db.campUnit.iter()].map(u => u.key), kits = [...db.item.iter()].filter(i => left.some(k => i.owner === 'npc:' + k))
  assert(left.length >= 4 && kits.length >= 4 * left.length, 'both camps had sent people out, armed')
  // The player has a thing in hand, and one of the camps' fighters another player's or the ground's.
  const loose = [...db.item.iter()].filter(i => !i.owner && i.def === 'sword' || !i.owner && i.def === 'battleaxe').slice(0, 2); assert.equal(loose.length, 2)
  db.item.id.update({...loose[0], x:0, z:1}); old.api.pickUp(was, {itemId:loose[0].id})
  const mine = db.item.id.find(loose[0].id); assert.equal(mine.owner, was.sender.toHexString())
  const taken = kits.find(i => i.owner === 'npc:' + left[0] && i.slot === 'kit0.mainHand')
  db.item.id.update({...taken, owner:'', slot:'', x:9, z:9}); db.issued.id.delete(taken.id) // laid down, as a trade does
  db.item.id.update({...db.item.id.find(loose[1].id), owner:taken.owner, slot:taken.slot})
  const things = () => Object.fromEntries([...db.item.iter()].filter(i => !i.owner.startsWith('npc:')).map(i => [i.id, text([i.def, i.owner, i.slot, i.x, i.z])]).sort())
  const before = things(), who = text([db.player.identity.find(was.sender).health, db.lastTile.identity.find(was.sender)])
  // The first camp's people are saved under the number the lodge has now.
  const LODGE = pack.structures.find(s => s.name === 'lodge').id
  assert([...db.npc.iter()].some(n => n.structure === LODGE))
  // Published over, as a publish keeps the tables: one look settles it.
  const load = () => require(path.join(world, 'test-module.cjs'))(made.out, db)
  let next = load(), back = was // still connected
  const on = () => { people.length = 0; back.timestamp.microsSinceUnixEpoch = clock; people.push(back) }
  on(); while (ticks % 2 === 0) ticks++
  const campers = () => db.campUnit.count() + left.filter(k => db.npc.key.find(k) || db.npcBody.key.find(k) || db.allegiance.key.find('npc:' + k)).length
  run(.05, () => {}, true, next)
  assert.equal(campers(), 0, "one look, and the camps' members are gone")
  assert(![...db.npc.iter()].some(n => n.structure === LODGE), 'and with them all that was saved under that number')
  const after = things(), dropped = Object.keys(after).filter(i => !(i in before))
  assert.deepEqual(dropped, [String(loose[1].id)], 'what one had found is laid down, once; what they were sent out with goes with them')
  for (const i of Object.keys(before)) assert.equal(after[i], before[i], "a player's things and the ground's stay as they were")
  assert(!kits.some(i => i.id !== taken.id && db.item.id.find(i.id)), 'no kit is left over')
  // Later looks, a reconnect and the same build published again find nothing more to do.
  const same = why => { assert.equal(campers(), 0, why); assert.deepEqual(things(), after, why) }
  run(.05, () => {}, true, next); run(.05, () => {}, true, next); same('a second look')
  next.api.leave(back); back = next.client(was.sender); on(); next.api.joinRoom(back, {roomId:room, intent:'resume'}); run(1, () => {}, true, next); same('a reconnect')
  next = load(); on(); run(30, () => {}, true, next)
  assert.equal(campers(), 0, 'the camps send out nobody more'); for (const i of Object.keys(after)) assert(db.item.id.find(BigInt(i)), 'a second publish')
  assert.equal(text([db.player.identity.find(was.sender).health, db.lastTile.identity.find(was.sender)]), who, 'the player stands where they stood')
  assert.deepEqual([...db.town.iter()].map(t => t.name).sort(), [...NAMES].sort())
  assert(db.folk.count() >= NAMES.length * def.start.workers, 'every town is peopled')
  notes.push(`a saved room gains the towns; on the first look its camps' ${left.length} members and their gear are gone, and nothing of a player's or on the ground moves, then or later`)
  fs.rmSync(old.out, {recursive:true, force:true})
}
fs.rmSync(made.out, {recursive:true, force:true})

// ---- 9. Beta ----
other.then(({code, said}) => {
  assert.equal(code, 0, 'the towns on Beta'); notes.push('on Beta, ' + said.trim())
  console.log('PASS towns: ' + notes.join('; '))
})
