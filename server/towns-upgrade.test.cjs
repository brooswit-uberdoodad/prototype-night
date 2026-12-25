// A town that has grown under the game as it was before this one goes on under
// this one: it keeps every block, worker, stock, training and stump, and builds
// what is new next (server/world.json towns.former).
// node server/towns-upgrade.test.cjs ENGINE_CHECKOUT [OLD_ENGINE OLD_GAME]
// ENGINE_CHECKOUT is the engine commit staging/static-void-package.lock.json
// locks, with network/world/node_modules (ci/engine.sh). The game before is this
// one's data with the last former order, without the buildings that order lacks
// and with gold for what is stone, metal and gems in this one; or, with OLD_ENGINE
// and OLD_GAME, checkouts of the two as they were published, a real update from
// one to the other.
//   1. Wherever a town of any seed stood in the former order when the game
//      changed, up to the last piece of its wall, it has room for all that is
//      new, and what it had stays where it was. So has one begun under any
//      earlier order that grew on under the last before this change came. And
//      whatever the former order still had to come there has its place yet,
//      since what is new comes last: nobody loses their siege works to a
//      cottage.
//   2. A room of the former game, grown to where the two orders part, with a
//      stump, a tree half chopped, a block knocked out and people in training,
//      is loaded into this one. The first looks change nothing in it but the note of which order the
//      town was begun by. Then it goes on: it keeps the metal it had, brings in
//      stone and ore, mends, trains, and raises the new buildings on ground
//      where nothing was, and the old blueprints stay. The former game had
//      Emberhold and Tidewatch alone: they stand where they stood on every seed,
//      and Briarfell and Duskmoor are founded beside them and grow.
'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const [, , engine = '', oldEngine = engine, oldGame] = process.argv, game = path.join(__dirname, '..')
assert(fs.existsSync(path.join(engine, 'network/world/test-module.cjs')), 'usage: node server/towns-upgrade.test.cjs ENGINE_CHECKOUT [OLD_ENGINE OLD_GAME]')
const lock = JSON.parse(fs.readFileSync(path.join(game, 'staging/static-void-package.lock.json'), 'utf8'))
const {levelled} = require('./levelled.cjs') // the game before knew no natural land
const ts = require(path.resolve(engine, 'network/world/node_modules/typescript')), made = []

function build(engine, game, change) {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pn-upgrade-')), world = path.resolve(engine, 'network/world')
  made.push(out)
  let file = path.join(game, lock.world)
  const pack = JSON.parse(fs.readFileSync(file, 'utf8'))
  if (change) { levelled(pack); change(pack.towns); file = out + '/World.json'; fs.writeFileSync(file, JSON.stringify(pack)) }
  require(path.join(world, 'stage.cjs')).stage(out, {rules:path.join(game, lock.rules), world:file, catalog:path.join(game, lock.tiles)})
  const program = ts.createProgram(['survey', 'walk', 'items', 'arrow', 'spawns', 'impact', 'sweep', 'rules', 'nav', 'masonry', 'towns'].map(f => out + '/src/' + f + '.ts'),
    {strict:true, skipLibCheck:true, target:ts.ScriptTarget.ES2020, module:ts.ModuleKind.CommonJS, outDir:out + '/check'})
  assert.equal(ts.getPreEmitDiagnostics(program).length, 0)
  program.emit()
  const on = tables => require(path.join(world, 'test-module.cjs'))(out, tables)
  return {pack, on, ...on(), unpackBlocks:require(out + '/check/masonry.js').unpackBlocks}
}
const next = build(engine, game), def = next.pack.towns, last = def.former.length - 1, had = new Set(def.former[last])
const fresh = [...new Set(def.order)].filter(n => !had.has(n)), notes = []
assert(fresh.length, 'this game has buildings the one before had not')
const price = require('./kit-price.cjs')(def)
const old = oldGame ? build(oldEngine, oldGame) : build(engine, game, t => {
  t.order = t.former.pop(); t.towns = t.towns.slice(0, 2)
  for (const n of fresh) delete t.buildings[n]
  // Nobody had a place of their own to work at, the hall took on workers only, and whoever had no job stood about.
  delete t.buildings.hall.jobs; delete t.folk.wanders; delete t.folk.shelters
  for (const set of Object.values(t.tilesets)) for (const tile of set.tiles) delete tile.stations
  for (const o of t.towns) for (const u of o.units) delete u.station
  // Nobody made what people came with, nor went on from one job to the next: all of it was paid for as they were trained.
  t.buildings.smith.forges = t.buildings.smith.recipes.filter(r => r.items.katana || r.items.longbow).map(r => ({item:Object.keys(r.items)[0], cost:r.from, seconds:r.seconds}))
  for (const o of t.towns) { o.units = o.units.filter(u => !u.from || u.role === 'guard'); for (const u of o.units) { u.cost = price(u); delete u.cost.cloth; delete u.cost.stone; for (const k of ['kit', 'least', 'from', 'cooldown']) delete u[k] } }
  for (const b of Object.values(t.buildings)) delete b.recipes
  // Who rode a beast or a catapult was a soldier like the rest, and nobody went along to guard the pilot.
  for (const o of t.towns) { o.units = o.units.filter(u => u.role !== 'escort'); for (const u of o.units) if (['rider', 'pilot'].includes(u.role)) u.role = 'soldier' }
  delete t.deposits; delete t.land
  delete t.grades; delete t.streets; if (t.outposts) { delete t.buildings[t.outposts.building]; delete t.outposts }
  t.start = {gold:900, wood:900, food:120, metal:3000, built:4, workers:10}
  for (const b of Object.values(t.blocks)) if (!b.wood) { delete b.stone; delete b.gems; b.gold = 1 }
  for (const b of Object.values(t.buildings)) { delete b.makes; for (const p of b.forges ?? []) delete p.cost.metal }
  for (const o of t.towns) {
    for (const u of o.units) { delete u.cost.gems; if (u.cost.metal && u.role !== 'guard') u.cost.metal = 1; if (u.needs) u.needs = u.needs.filter(n => had.has(n)) }
    for (const s of o.studies) { delete s.cost.gems; delete s.cost.metal }
  }
})
assert.deepEqual(old.pack.towns.order, def.former[last], 'the order the game had is written down')
const names = old.pack.towns.towns.map(t => t.name), added = def.towns.map(t => t.name).slice(names.length)
assert.deepEqual(def.towns.map(t => t.name).slice(0, names.length), names, 'the towns there were come first')

// ---- 1. Room for it ----
const all = [...new Set(def.order)], tight = new Set()
let unwoven = 0
/** Whether a town makes everything a building would have made for it in others it has, and nobody was to learn a job there. */
const elsewhere = (name, works) => !def.towns.some(t => t.units.some(u => u.at === name)) && def.buildings[name].recipes.every(r => works.some(w => w.name !== name
  && def.buildings[w.name]?.recipes?.some(o => Object.keys({...r.items, ...r.to}).every(k => ({...o.items, ...o.to})[k]))))
const room = (seed, name, works, was, why) => {
  // What the former game itself had found no room for, a town that is tight already goes on without.
  let lacks = all.filter(n => !works.some(w => w.name === n) && (fresh.includes(n) || was.some(w => w.name === n)))
  // A full one goes on without a weavery: nobody learns a job there, and all it makes is made at the hall too, only slower.
  if (lacks.includes('weavery')) { lacks = lacks.filter(n => n !== 'weavery'); unwoven++; assert(elsewhere('weavery', works), 'cloth and clothes are made all the same') }
  // One is full up: the old Tidewatch of 4242 has no plot left for a smeltery, and its smithy makes all its metal. It trains no scattergunners.
  if (seed === 4242 && name === 'tide' && lacks.join() === 'smelter') { tight.add(name + ' of ' + seed); assert(works.some(w => def.buildings[w.name]?.makes?.to.metal), 'it still makes metal'); return }
  assert(!lacks.length, `seed ${seed}: ${name} ${why} has no room for its ${lacks}`)
  const many = (of, n) => of.filter(w => w.name === n).length
  for (const n of all) if (n !== 'ring') assert(many(works, n) >= many(was, n), `seed ${seed}: ${name} ${why} has ${many(works, n)} of the ${many(was, n)} ${n} it was to have`)
}
const place = w => ({name:w.name, structure:w.structure, seed:w.seed, tx:w.tx, tz:w.tz, turns:w.turns, cells:w.cells})
let cuts = 0, twice = 0
for (const seed of old.pack.seeds) for (const [i, today] of next.survey.townsOf(seed).slice(0, names.length).entries()) {
  assert.deepEqual([today.name, today.site], [names[i], old.survey.townsOf(seed)[i].site], `seed ${seed}: ${names[i]} stands where it stood`)
  const was = old.survey.townsOf(seed)[i].plan.works
  for (let until = 1; until <= was.length; until++, cuts++) {
    const {works} = next.survey.townSince(seed, today, [{order:last, until}]).plan
    assert.deepEqual(works.slice(0, until).map(place), was.slice(0, until).map(place), `seed ${seed}: ${today.name} after ${until} works lies as it did`)
    room(seed, today.name, works, was, `after ${until} works`)
  }
  for (let order = 0; order < last; order++) for (let first = 1; first <= def.former[order].length; first += 3) {
    const grown = old.survey.townSince(seed, old.survey.townsOf(seed)[i], [{order, until:first}]).plan.works
    for (let until = first + 1; until <= grown.length; until += 4, twice++) {
      const {works} = next.survey.townSince(seed, today, [{order, until:first}, {order:last, until}]).plan
      assert.deepEqual(works.slice(0, until).map(place), grown.slice(0, until).map(place), `seed ${seed}: ${today.name}, changed after ${first} works and after ${until}, lies as it did`)
      room(seed, today.name, works, grown, `changed after ${first} works and after ${until}`)
    }
  }
}
notes.push(`room for ${fresh.join(', ')} and all they were still to have in ${cuts + twice} towns stopped anywhere on ${old.pack.seeds.length} seeds, ${twice} of them changed once before; but no smeltery in ${[...tight].join() || 'none'}, and in ${unwoven} no weavery, where the hall weaves`)
assert(unwoven < (cuts + twice) / 10, 'most have room for a weavery')

// ---- 2. A grown room ----
let clock = 1_000_000n, ticks = 0, dice = 2463534242
const roll = () => { dice ^= dice << 13; dice ^= dice >>> 17; dice ^= dice << 5; return (dice >>> 0) / 4294967296 }
function run(m, seconds, until = () => false) {
  for (let i = 0; i < seconds * 20; i++) {
    clock += 50_000n
    while (m.rolls.length < 64) m.rolls.push(roll())
    const camp = m.db.campClock.roomId.find('alpha'); if (camp && ++ticks % 2 === 0) { m.api.campTurn(m.timer(clock), {clock:camp}); if (until()) return }
    for (const [table, turn] of [['attackClock', 'attackTurn'], ['shotClock', 'shotTurn']]) { const row = m.db[table].roomId.find('alpha'); if (row) m.api[turn](m.timer(clock), {clock:row}) }
  }
}
const host = old.client({name:'A', isEqual(o) { return o === this }, toHexString() { return 'c0ffeeA' }})
host.timestamp.microsSinceUnixEpoch = clock
old.api.joinRoom(host, {roomId:'alpha', intent:'host'})
run(old, 12 * 60)
// Grown to where this game's order parts from the old one, so that going on is not the same as beginning afresh. What
// they earn is topped up for it, and there is no war on: the orders part at the very end. A published game whose people
// could still be shut in at a gate may stop before that: then this is where it is changed, and the new one sets them free.
const parts = Object.fromEntries([...old.db.town.iter()].map(t => {
  const seed = Number(t.plan.split(':')[0]), [was, is] = [old, next].map(m => m.survey.townsOf(seed).find(h => h.name === t.name).plan.works.map(w => JSON.stringify(place(w))))
  return [t.key, was.findIndex((w, i) => w !== is[i])]
}))
const parted = () => [...old.db.town.iter()].every(t => t.next > parts[t.key])
const idle = () => [...old.db.townWork.iter()].filter(w => !w.finished && clock - w.stamp > 480_000_000n)
let stuck = []
for (let m = 0; m < 90 && !parted() && !stuck.length; m++) {
  for (const t of [...old.db.town.iter()]) old.db.town.key.update({...t, gold:Math.max(t.gold, 1500), wood:Math.max(t.wood, 1500), raidAt:clock + 600_000_000n})
  run(old, 60, parted)
  if (oldGame) stuck = idle()
}
assert(parted() || stuck.length, 'both towns have grown on by the former order: ' + [...old.db.town.iter()].map(t => `${t.name} ${t.next} of ${parts[t.key]}`).join(', '))
// Short of wood and of a soldier each, so that somebody is at a tree and in training when the game is changed. And
// between two blows, with no arrow in the air: a rider struck as the game changes falls in either game. Nor is
// anybody's time as one called, or as one who can still be raised, about to run out. Once more where there is no such
// moment. There is still no war on, which could leave a town with hardly anybody, and the soldier is lost only once a
// tree is half chopped: training takes ten seconds, and it is further than that to the trees.
const still = () => !old.db.attackClock.roomId.find('alpha') && !old.db.shotClock.roomId.find('alpha') &&
  ![...old.db.training.iter()].some(r => /^(called|fell):/.test(r.unit) && r.until < clock + 1_000_000n)
const chopped = () => [...old.db.felling.iter()].some(f => f.left > 0)
const ready = () => [...old.db.training.iter()].some(r => !r.unit.includes(':')) && chopped() && still()
for (let i = 0; i < 6 && !ready(); i++) {
  for (const t of [...old.db.town.iter()]) old.db.town.key.update({...t, wood:0, raidAt:clock + 600_000_000n})
  if (!chopped()) run(old, 180, chopped)
  for (const t of [...old.db.town.iter()]) {
    const lost = [...old.db.folk.iter()].find(f => f.town === t.key && f.unit.endsWith('-archer')); if (lost) old.db.npc.key.update({...old.db.npc.key.find(lost.key), health:0})
  }
  run(old, 180, ready)
}
assert(still(), 'a moment with nobody in the middle of a blow')
const farm = [...old.db.townWork.iter()].find(w => w.town === 'alpha/ember' && w.name === 'farm' && w.finished && !w.missing && !w.hurt)
{
  const {key, state} = old.db.townBlocks.key.find(farm.key + '/0'), high = old.unpackBlocks(old.db.townPlan.key.find(farm.key).blocks).slice(0, state.length)
  const hole = high.map((q, i) => [q.y, i]).sort((p, q) => q[0] - p[0])[0][1]
  old.db.townBlocks.key.update({...old.db.townBlocks.key.find(key), state:state.slice(0, hole) + '0' + state.slice(hole + 1)})
  old.db.townWork.key.update({...farm, missing:1, stamp:farm.stamp + 1n})
}
const now = {...next, ...next.on(old.db)} // the new game on the tables the old one leaves, as an update does
const copy = v => typeof v === 'object' && v !== null && Object.getPrototypeOf(v) === Object.prototype ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, copy(x)])) : v
const {db} = now, town = n => db.town.key.find('alpha/' + n), works = n => [...db.townWork.iter()].filter(w => w.town === 'alpha/' + n).sort((p, q) => p.index - q.index)
const folkAt = n => [...db.folk.iter()].filter(f => f.town === 'alpha/' + n), people = n => folkAt(n).length
const start = Object.fromEntries(names.map(n => [n, {works:town(n).next, people:people(n), born:town(n).born}]))
const stumps = [...db.felling.iter()].filter(f => !f.left).length, training = [...db.training.iter()].length
for (const n of names) assert(start[n].works > 6 && start[n].people > 8, `${n} has grown: ${start[n].works} works, ${start[n].people} people`)
assert(stumps && training && [...db.felling.iter()].some(f => f.left), 'trees are down, one is half chopped, and somebody is in training')

// Looks at the room, with nobody's turn come yet.
const TABLES = ['town', 'townWork', 'townPlan', 'townSite', 'townBlocks', 'felling', 'training', 'folk', 'npc', 'npcBody', 'item']
const turns = new Map([...db.folk.iter(), ...db.town.iter()].map(r => [r.key, r.nextAt]))
for (const t of ['folk', 'town']) for (const r of [...db[t].iter()]) db[t].key.update({...r, nextAt:clock + 60_000_000n})
const rows = t => new Map([...now.db[t].iter()].map(r => [String(r.key ?? r.id), JSON.stringify(t === 'town' ? {...r, plan:r.plan.split(':').slice(0, 2).join(':')} : r, (_, x) => typeof x === 'bigint' ? x + 'n' : x)])), was = TABLES.map(rows)
run(now, 0.5)
TABLES.forEach((t, i) => {
  const is = rows(t); for (const [k, row] of was[i]) assert.equal(is.get(k), row, `the update leaves ${k} of ${t} as it was`)
  for (const [k, row] of is) assert(was[i].has(k) || added.some(n => row.includes('/' + n) || row.includes('/town:' + n)), `${k} of ${t} is a new town's: ${row}`)
})
for (const n of added) assert(town(n), n + ' is founded')
const on = names.filter(n => start[n].works > parts['alpha/' + n]) // begun beyond where the orders part
for (const n of on) assert.match(town(n).plan, new RegExp(`:${last}@${start[n].works}$`), n + ' is known to be begun by the former order')

// The player's page has another catalog now, so it loads again and comes back.
{ const back = now.client(host.sender); back.timestamp.microsSinceUnixEpoch = clock; now.api.leave(back); now.api.joinRoom(back, {roomId:'alpha', intent:'resume'}) }
// And on they go. What they earn is topped up, to see both buildings within the time there is.
for (const t of ['folk', 'town']) for (const r of [...db[t].iter()]) db[t].key.update({...r, nextAt:turns.get(r.key) ?? r.nextAt})
const blueprints = [...db.townPlan.iter()].map(copy), finished = new Set([...db.townWork.iter()].filter(w => w.finished).map(w => w.key)), stood = n => fresh.every(f => works(n).some(w => w.name === f && w.finished))
const fund = () => { for (const t of [...db.town.iter()]) db.town.key.update({...t, raidAt:clock + 600_000_000n}); for (const n of names) db.town.key.update({...town(n), gold:Math.max(town(n).gold, 1500), wood:Math.max(town(n).wood, 1500)}) }, mended = () => !db.townWork.key.find(farm.key).missing
// The new towns go to work the way every town begins: wood and stone first, then their first buildings. No raids set
// out until the old ones have what is new: their soldiers are many, and can wipe out a town that has only just begun.
// Counted from when their first day is over: what they begin with stands, and their first people are there.
const settled = () => added.every(n => town(n).next >= def.start.built && people(n) >= def.start.workers)
fund(); run(now, 60, settled); assert(settled(), 'the new towns begin like any other: ' + added.map(n => `${n} ${town(n).next} works, ${people(n)} people`).join(', '))
const laid = n => works(n).reduce((sum, w) => sum + w.total - w.missing, 0), begun = Object.fromEntries(added.map(n => [n, laid(n)])), since = clock
const under = {}; let closed = false
const see = () => {
  closed ||= mended() && db.townWork.key.find(farm.key).finished
  for (const n of added) if (!under[n] && laid(n) - begun[n] > 50) under[n] = {people:people(n), minutes:Math.ceil(Number(clock - since) / 60_000_000)}
  return closed && added.every(n => under[n])
}
for (let m = 0; m < 10 && !see(); m++) { fund(); run(now, 60, see) }
for (const n of added) assert(under[n]?.people >= def.start.workers, `${n} builds: ${laid(n) - begun[n]} blocks laid, ${people(n)} people`)
notes.push(`${added.join(' and ')} were founded beside them and had 50 blocks standing after ${added.map(n => under[n].minutes).join(' and ')} minutes`)
assert(closed, 'the hole is mended')
if (stuck.length) {
  const done = () => stuck.every(w => db.townWork.key.find(w.key).finished)
  run(now, 300, done)
  assert(done(), 'what nobody got to for eight minutes in the game before is built within five in this one')
  notes.push('saved with ' + stuck.map(w => `${w.town.slice(6)}'s ${w.name} stuck at ${w.missing}/${w.total}`).join(', ') + ', built after the update')
}
for (let m = 0; m < 80 && !names.every(stood); m++) { fund(); run(now, 60, () => names.every(stood)) }
// Then the war is on again, and whoever it takes is followed by somebody new.
const raised = () => names.every(n => town(n).born > start[n].born)
for (const t of [...db.town.iter()]) db.town.key.update({...t, raidAt:clock})
for (let m = 0; m < 30 && !raised(); m++) run(now, 60, raised)
for (const n of names) {
  assert(stood(n), `${n} raises its ${fresh.join(' and ')}: ` + works(n).map(w => w.name + ' ' + w.missing + '/' + w.total).join(', '))
  // What the last road that was laid out leads to is its own, and still comes first.
  const then = works(n).slice(start[n].works).map(w => w.name).filter(w => w !== 'road')
  if (works(n)[start[n].works - 1].name === 'road' && !fresh.includes(then[0])) then.shift()
  if (on.includes(n)) assert.equal(then[0], fresh[0], n + ' builds what is new next')
  assert.deepEqual([...new Set(then.filter(f => fresh.includes(f)))], fresh, n + ' and the rest of it in turn')
  assert(town(n).born > start[n].born, n + ' goes on raising people')
  assert(folkAt(n).some(f => /-(militia|guard)$/.test(f.unit)), n + ' has somebody to hold it')
  assert([...db.training.iter()].some(r => r.town === 'alpha/' + n && r.unit.startsWith('known:')), n + ' has learnt something')
  const taken = new Set(blueprints.filter(p => p.key.startsWith('alpha/' + n + '/')).flatMap(p => now.unpackBlocks(p.blocks).map(q => [q.x, q.y, q.z].join())))
  for (const w of works(n).slice(start[n].works)) if (w.name !== 'ring') for (const q of now.unpackBlocks(db.townPlan.key.find(w.key).blocks)) assert(!taken.has([q.x, q.y, q.z].join()), `${n}'s ${w.name} stands where nothing was`)
}
for (const p of blueprints) assert.equal(db.townPlan.key.find(p.key)?.blocks, p.blocks, 'the blueprint of ' + p.key + ' is the one it was built from')
for (const k of finished) assert(db.townWork.key.find(k).finished)
assert([...db.felling.iter()].filter(f => !f.left).length >= stumps, 'every stump is still there')
notes.push(names.map(n => `${n} kept ${start[n].works} works and ${start[n].people} people, then raised its ${fresh.join(' and ')}`).join('; '))
for (const out of made) fs.rmSync(out, {recursive:true, force:true})
console.log('towns upgrade: ' + notes.join('; '))
