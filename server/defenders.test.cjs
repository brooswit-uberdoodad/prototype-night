// The towns' militia yard, guardhouse, militia and guards (server/world.json
// towns), with the pinned engine's real reducers over in-memory tables and this
// game's rules, world and tile catalog.
// node server/defenders.test.cjs ENGINE_CHECKOUT
//   1. What each costs: gold for all in arms, wood and never metal for militia,
//      metal for guards and for soldiers. Militia carry a club and guards a shield.
//   2. Every town on every seed has room for both buildings.
//   3. In towns that begin with all that comes before them, both fill their
//      places, and everybody carries what the data gives them. A player walks
//      into both and a cottage from the road, with room to stand in each.
//   4. When their town marches they stay. Militia come out from their
//      places indoors and put a raider on the green down, guards put down one
//      they meet on their round, and both go back to what they did.
'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const engine = path.resolve(process.argv[2] || ''), world = path.join(engine, 'network/world'), game = path.join(__dirname, '..')
assert(fs.existsSync(path.join(world, 'test-module.cjs')), 'usage: node server/defenders.test.cjs ENGINE_CHECKOUT')
const lock = JSON.parse(fs.readFileSync(path.join(game, 'staging/static-void-package.lock.json'), 'utf8'))
const oldLand = require('./levelled.cjs')(path.join(game, lock.world)) // rooms begun before natural land
const ts = require(path.join(world, 'node_modules/typescript')), pack = JSON.parse(fs.readFileSync(oldLand, 'utf8'))
const def = pack.towns, NAMES = def.towns.map(t => t.name), PLACES = ['yard', 'guardhouse'], notes = [], out = fs.mkdtempSync(path.join(os.tmpdir(), 'pn-defenders-'))
const unit = (n, ...roles) => def.towns.find(t => t.name === n).units.filter(u => roles.includes(u.role)), RAID = ['soldier', 'rider', 'pilot', 'escort']

// ---- 1. What they cost ----
const price = require('./kit-price.cjs')(def)
for (const n of NAMES) {
  const [[militia], [guard]] = [unit(n, 'militia'), unit(n, 'guard')]
  assert.deepEqual([militia.at, guard.at], PLACES, n + ' trains each in its own building')
  const its = price(militia); assert(its.gold && its.wood && !its.metal, n + "'s militia cost gold and wood, and no metal")
  for (const u of [guard, ...unit(n, ...RAID)]) assert(price(u).gold && price(u).metal, u.creature + ' costs gold and metal')
  assert(militia.equipment === 'club' && militia.gear.every(g => g['kit0.mainHand'] === 'club'), 'a wooden club')
  assert(guard.gear.every(g => g['kit0.offHand'] === 'shield'), 'a shield')
}

// ---- 2. Room for both ----
const before = (() => { // how many works a town has once both stand
  const {survey} = stage(out + '/plan', pack), last = t => Math.max(...PLACES.map(p => t.plan.works.findIndex(w => w.name === p)))
  for (const seed of pack.seeds) for (const t of survey.townsOf(seed)) for (const p of PLACES)
    assert(survey.raisedAt(t, t.plan.works.findIndex(w => w.name === p))?.cubes.length, `${t.name} of ${seed} can build its ${p}`)
  notes.push(`room for both in ${NAMES.length} towns on ${pack.seeds.length} seeds`)
  return Math.max(...survey.townsOf(pack.seeds[0]).map(last)) + 1
})()
def.start = {...def.start, gold:4000, wood:4000, metal:1000, food:1000, built:before}; def.raid = {...def.raid, first:36_000}
const {survey, unpackBlocks, findPath, flood, steer, api, client, timer, db, rolls} = stage(out + '/room', pack)
function stage(dir, data) {
  fs.mkdirSync(dir); fs.writeFileSync(dir + '/World.json', JSON.stringify(data))
  require(path.join(world, 'stage.cjs')).stage(dir, {rules:path.join(game, lock.rules), world:dir + '/World.json', catalog:path.join(game, lock.tiles)})
  const program = ts.createProgram(['survey', 'walk', 'items', 'arrow', 'spawns', 'impact', 'sweep', 'rules', 'nav', 'masonry', 'towns'].map(f => dir + '/src/' + f + '.ts'),
    {strict:true, skipLibCheck:true, target:ts.ScriptTarget.ES2020, module:ts.ModuleKind.CommonJS, outDir:dir + '/check'})
  assert.equal(ts.getPreEmitDiagnostics(program).length, 0); program.emit()
  const from = f => require(dir + '/check/' + f + '.js')
  return {...require(path.join(world, 'test-module.cjs'))(dir), survey:from('survey'), ...from('masonry'), ...from('nav')}
}

// ---- 3. A room with one player, far off, and the towns filling their places ----
const room = 'alpha', id = {name:'A', isEqual(o) { return o === this }, toHexString() { return 'c0ffeeA' }}
let clock = 1_000_000n, ticks = 0, dice = 2463534242, a = client(id)
const roll = () => { dice ^= dice << 13; dice ^= dice >>> 17; dice ^= dice << 5; return (dice >>> 0) / 4294967296 }
const town = n => db.town.key.find(room + '/' + n), body = f => db.npcBody.key.find(f.key), now = f => db.folk.key.find(f.key), npc = f => db.npc.key.find(f.key)
const work = (n, name) => [...db.townWork.iter()].find(w => w.town === room + '/' + n && w.name === name)
const folk = (n, name) => [...db.folk.iter()].filter(f => f.town === room + '/' + n && npc(f)?.health && (!name || f.unit === n + '-' + name))
// Whom the town itself has: an outpost of theirs has its own.
const held = n => ['militia', 'guard'].map(k => folk(n, k).filter(f => !db.posted.key.find(f.key))), off = (p, q) => Math.hypot(p.x - q.x, p.z - q.z)
// What they have on. What an earlier job left them is theirs too, and in their backpack.
const carried = f => Object.fromEntries([...db.item.iter()].filter(i => i.owner === 'npc:' + f.key && !i.slot.startsWith('pack:')).map(i => [i.slot, i.def]).sort())
const packed = f => [...db.item.iter()].filter(i => i.owner === 'npc:' + f.key && i.slot.startsWith('pack:') && def.towns.some(t => t.units.some(u => u.gear?.some(g => Object.values(g).includes(i.def))))).map(i => i.def)
function run(seconds, look = () => {}, people = true) {
  for (let i = 0; i < Math.round(seconds * 20); i++) {
    clock += 50_000n; while (rolls.length < 64) rolls.push(roll())
    a.timestamp.microsSinceUnixEpoch = clock
    const camp = db.campClock.roomId.find(room); if (people && camp && ++ticks % 2 === 0) { api.campTurn(timer(clock), {clock:camp}); look() }
    const attack = db.attackClock.roomId.find(room); if (attack) api.attackTurn(timer(clock), {clock:attack})
    const shot = db.shotClock.roomId.find(room); if (shot) api.shotTurn(timer(clock), {clock:shot})
  }
}
const until = (done, seconds, what, look) => { let s = 0; for (; s < seconds && !done(); s++) run(1, look); assert(done(), what + ' within ' + seconds + ' s'); return s }
a.timestamp.microsSinceUnixEpoch = clock; api.joinRoom(a, {roomId:room, intent:'host'})
const sites = survey.townsOf(survey.seedFor(room, 0))
/** Whom Emberhold raids: the nearest of the others. */
const rival = (() => { const [{site:from}, ...rest] = sites, off = s => Math.hypot(s.site.x - from.x, s.site.z - from.z); return rest.reduce((p, q) => off(q) < off(p) ? q : p).name })()
until(() => NAMES.every(n => PLACES.every(p => work(n, p)?.finished)), 120, 'both buildings stand in every town')
// Every shelf is empty then. Nobody gets anything here but what the towns make.
// The hall takes on some of each too.
const many = ['militia', 'guard'].map(r => unit('ember', r)[0].places + (def.buildings.hall.jobs?.['ember-' + r] ?? 0))
const first = new Map() // what each had on their first day in each job, militia who become guards too: a guard may fetch a better blade from the smithy later
const filled = until(() => NAMES.every(n => held(n).every((all, i) => all.length === many[i])), 900, 'every place is filled', () => {
  for (const n of NAMES) for (const f of held(n).flat()) if (!first.has(f.key + f.unit)) first.set(f.key + f.unit, [f.unit, carried(f), body(f).equipment, packed(f)])
})
for (const [who, had, wields, kept] of first.values()) {
  const u = def.towns.flatMap(t => t.units).find(u => u.creature === who)
  // Militia may begin with the least their job names, a club, and with more of the same set where there is some: workers
  // wear those coats and boots as well. A guard has all of theirs, the coat and boots they wore before among it.
  if (u.role === 'militia') assert(u.least.every(slot => had[slot]) && Object.entries(had).every(([slot, item]) => u.gear[0][slot] === item), who + ' carries some of what they are given: ' + JSON.stringify(had))
  else {
    assert.deepEqual(had, Object.fromEntries(Object.entries(u.gear[0]).sort()), who + ' carries what they are given')
    assert(kept.includes('club'), who + ' keeps the club they had: ' + kept)
  }
  assert.equal(wields, 'item:' + u.equipment)
}
for (const n of NAMES) assert.equal([...first.values()].filter(([who]) => who === n + '-guard').length, many[1], n + ': every guard was looked at on their first day')
for (const n of NAMES) for (const f of held(n)[0]) assert.equal(carried(f)['kit0.mainHand'], 'club', 'militia keep to their clubs')
notes.push(`${many[0]} militia with clubs and ${many[1]} guards with shields in each after ${filled} s`)

// ---- 4. They hold the town ----
// Those on a lookout stay behind, and so does whoever is being taught: neither is part of a band.
const staying = () => [...db.townWork.iter()].filter(w => w.town === room + '/ember' && w.finished).reduce((n, w) => n + (def.buildings[w.name]?.watch ?? 0), 0)
const armed = until(() => folk('ember').filter(f => unit('ember', ...RAID).some(u => u.creature === f.unit) && !db.hiring.key.find(f.key)).length >= def.raid.size + staying(), 900, 'Emberhold has a band to send'); notes.push(`a band to send ${armed} s later`)
db.town.key.update({...town('ember'), raidAt:clock, raidUntil:0n}); let marched = 0
until(() => folk('ember').some(f => f.raid), 120, 'Emberhold marches')
run(60, () => { marched += held('ember').flat().filter(f => now(f)?.raid).length })
assert.equal(marched, 0, 'without its militia and guards')
assert(folk('ember').filter(f => f.raid).every(f => unit('ember', ...RAID, 'healer').some(u => u.creature === f.unit)))
// Now Emberhold's soldiers are gone, and only these are left to fight for it.
for (const f of folk('ember')) if (f.raid || unit('ember', ...RAID).some(u => u.creature === f.unit)) db.npc.key.update({...npc(f), health:0})
db.town.key.update({...town('ember'), raidUntil:0n, raidAt:clock + 36_000_000_000n})
for (const n of NAMES) for (const r of [...db.training.iter()]) if (r.town === room + '/' + n) db.training.key.delete(r.key)
run(1); for (const f of [...db.folk.iter()]) if (unit('ember', ...RAID).some(u => u.creature === f.unit) && f.town === room + '/ember' && npc(f)) db.npc.key.update({...npc(f), health:0})
const near = (role, by, at) => { // a raider turns up there, or beside one of them, and stands there until it is down
  const all = () => held('ember')[role]
  until(() => folk(rival, 'fighter').length && all().some(by), 600, rival + ' has a fighter, and Emberhold somebody at their place')
  const foe = folk(rival, 'fighter')[0], spot = at ?? {...body(all().find(by))}, there = new Set(), begun = clock
  db.npc.key.update({...npc(foe), health:20, x:Math.round(spot.x), z:Math.round(spot.z)}); db.npcBody.key.update({...body(foe), x:spot.x, z:spot.z, y:spot.y, vy:0, grip:0})
  db.folk.key.update({...now(foe), nextAt:clock + 900_000_000n})
  // Workers hit back at a raider beside them. That alone doesn't settle it: it keeps its health until one of those who hold the town is there.
  until(() => !npc(foe)?.health, 240, 'the raider is down', () => { if (!npc(foe)?.health) return; for (const f of all()) if (off(body(f), body(foe)) < 3) there.add(f.key); if (!there.size) db.npc.key.update({...npc(foe), health:20}) })
  assert(there.size, 'by somebody of theirs')
  until(() => held('ember').flat().every(f => !now(f).foe && !now(f).job.startsWith('call')), 90, 'and they go back to what they did')
  return [there.size, Number((clock - begun) / 1_000_000n)]
}
const posts = f => now(f).job === 'wait' && db.station.key.find(f.key), {site:{x:hx, z:hz, base}, plan:{muster}} = sites[0]
const [clubs, green] = near(0, posts, {x:hx + muster.x, z:hz + muster.z, y:base}), [shields, beat] = near(1, f => now(f).job === 'round')
notes.push(`none of them marched; ${clubs} militia came out from their places indoors and put a raider on the green down and ${shields} on guard one on their round, all at rest again after ${green} and ${beat} s`)

// ---- Inside both and a cottage, with a player's own input ----
const {site, plan} = sites[0], frontOf = p => { const {front} = plan.works[work('ember', p).index]; return {x:site.x + front.x, z:site.z + front.z, y:site.base} }
for (const f of [...db.folk.iter()]) if (npc(f)) db.npc.key.update({...npc(f), health:0}) // the walk is the subject; nobody in the way
run(.3); for (const n of NAMES) db.town.key.update({...town(n), nextAt:clock + 36_000_000_000n})
const me = () => db.motion.identity.find(id), at = () => ({x:Math.round(me().x), z:Math.round(me().z), y:me().y})
const scene = () => { const s = api.inside.sceneOf({...timer(clock), timestamp:{microsSinceUnixEpoch:clock}}, room, true); return {columns:s.columns, solid:s.solid} }
function walkTo(goal, why) {
  for (let tries = 0; tries < 4; tries++) {
    const way = findPath(scene(), at(), [goal]); assert(way, why + ': no way there from ' + JSON.stringify(at()))
    for (let i = 0, n = 0; i < way.length && n < way.length * 12 + 200; n++) {
      const go = steer(me(), way, i); i = go.at; if (i >= way.length) return
      api.stepIntent(a, {sequence:me().sequence + 1, mx:go.mx, mz:go.mz, act:go.act}); run(.05, () => {}, false)
    }
  }
  assert.fail(why + ': stuck at ' + JSON.stringify(at()))
}
const open = [...PLACES, 'house'].map(p => {
  const door = frontOf(p); api.leave(a); db.lastTile.identity.update({...db.lastTile.identity.find(id), x:door.x, z:door.z, feet:door.y, feetSeed:BigInt(db.room.roomId.find(room).seedIndex)})
  a = client(id); a.timestamp.microsSinceUnixEpoch = clock; api.joinRoom(a, {roomId:room, intent:'resume'}); run(.3, () => {}, false)
  const all = unpackBlocks(db.townPlan.key.find(work('ember', p).key).blocks), xs = all.map(q => q.x), zs = all.map(q => q.z)
  const cells = flood(scene(), at(), {inside:(x, z) => Math.abs(x - door.x) < 25 && Math.abs(z - door.z) < 25})
    .filter(c => c.x > Math.min(...xs) && c.x < Math.max(...xs) && c.z > Math.min(...zs) && c.z < Math.max(...zs) && c.y < site.base + 1)
  assert(cells.length >= 15, `room to stand in the ${p}: ${cells.length} cells`)
  walkTo(cells.sort((q, r) => off(r, door) - off(q, door))[0], p); walkTo(door, 'out of the ' + p)
  return cells.length
})
notes.push(`a player walked into both and a cottage (${open.join(", ")} open cells)`)
fs.rmSync(out, {recursive:true, force:true})
console.log(notes.join('; ')); console.log('PASS defenders')
