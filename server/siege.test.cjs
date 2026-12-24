// This game's siege works, catapults, pilots, their escorts and stones (server/world.json towns
// and ridables, server/rules.ts breaks), with the pinned engine's real reducers over
// in-memory tables and this game's rules, world and tile catalog.
// node server/siege.test.cjs ENGINE_CHECKOUT
//   1. In towns that begin with all that comes before it and the works
//      themselves, a player walks from the road through its forge and
//      up its stairs to the room above, with room to fight on both floors.
//   2. Each builds one catapult there and then trains one pilot, who carries what the data
//      gives them, and one escort. Two of the towns were saved by the game in which a pilot was a
//      soldier and nobody went along: theirs keep their catapult, their place and what they carry,
//      and take on an escort. When Emberhold raids, a rider rides out, its escort stays by the pilot all the way, and its pilot drives it to the nearest rival, stays a good way off, and
//      its stones break blocks of that town's, whose soldiers are gone, and of nobody else's. Called
//      home it stops, and that town's workers put every block back.
//      On the next raid the pilot falls on the way: the escort goes home on foot, whatever the others do,
//      and is given the next pilot there.
//   3. A siege sling left from before breaks blocks for a player; no bow, staff or wand does.
'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const engine = path.resolve(process.argv[2] || ''), world = path.join(engine, 'network/world'), game = path.join(__dirname, '..')
assert(fs.existsSync(path.join(world, 'test-module.cjs')), 'usage: node server/siege.test.cjs ENGINE_CHECKOUT')
const lock = JSON.parse(fs.readFileSync(path.join(game, 'staging/static-void-package.lock.json'), 'utf8'))
const oldLand = require('./levelled.cjs')(path.join(game, lock.world)) // rooms begun before natural land
const ts = require(path.join(world, 'node_modules/typescript')), pack = JSON.parse(fs.readFileSync(oldLand, 'utf8'))
const def = pack.towns, NAMES = def.towns.map(t => t.name), notes = [], out = fs.mkdtempSync(path.join(os.tmpdir(), 'pn-siege-'))
const before = (() => { // how many works a town has up to and with its siege works, from the plan itself
  const {survey} = stage(out + '/plan', pack), at = t => t.plan.works.findIndex(w => w.name === 'siege')
  for (const seed of pack.seeds) for (const t of survey.townsOf(seed)) assert(survey.raisedAt(t, at(t))?.cubes.length, `${t.name} of ${seed} can build one`)
  const plan = survey.townsOf(pack.seeds[0]).map(t => at(t) + 1)
  assert.equal(new Set(plan).size, 1, 'after the same works: ' + plan); return plan[0]
})()
def.start = {...def.start, gold:4000, wood:4000, built:before}; def.raid = {...def.raid, first:36_000}
// The first two towns begin under the game as it was: riders and pilots were soldiers, and there were no escorts.
const OLD = NAMES.slice(0, 2), past = JSON.parse(JSON.stringify(pack))
for (const t of past.towns.towns) if (OLD.includes(t.name)) { t.units = t.units.filter(u => u.role !== 'escort'); for (const u of t.units) if (['rider', 'pilot'].includes(u.role)) u.role = 'soldier' }
let made = stage(out + '/past', past), {api, client, timer, rolls} = made
const {survey, unpackBlocks, findPath, flood, steer, db} = made
function stage(dir, data, tables) {
  fs.mkdirSync(dir); fs.writeFileSync(dir + '/World.json', JSON.stringify(data))
  require(path.join(world, 'stage.cjs')).stage(dir, {rules:path.join(game, lock.rules), world:dir + '/World.json', catalog:path.join(game, lock.tiles)})
  const program = ts.createProgram(['survey', 'walk', 'items', 'arrow', 'spawns', 'impact', 'sweep', 'rules', 'nav', 'masonry', 'towns'].map(f => dir + '/src/' + f + '.ts'),
    {strict:true, skipLibCheck:true, target:ts.ScriptTarget.ES2020, module:ts.ModuleKind.CommonJS, outDir:dir + '/check'})
  assert.equal(ts.getPreEmitDiagnostics(program).length, 0); program.emit()
  const from = f => require(dir + '/check/' + f + '.js')
  return {...require(path.join(world, 'test-module.cjs'))(dir, tables), survey:from('survey'), ...from('masonry'), ...from('nav')}
}

// ---- A room with one player, and the towns' works, stones and losses as they come ----
const room = 'alpha', id = {name:'A', isEqual(o) { return o === this }, toHexString() { return 'c0ffeeA' }}
let clock = 1_000_000n, ticks = 0, dice = 2463534242, a = client(id)
const roll = () => { dice ^= dice << 13; dice ^= dice >>> 17; dice ^= dice << 5; return (dice >>> 0) / 4294967296 }
const town = n => db.town.key.find(room + '/' + n), body = f => db.npcBody.key.find(f.key)
const works = n => [...db.townWork.iter()].filter(w => w.town === room + '/' + n).sort((p, q) => p.index - q.index)
const work = (n, name) => works(n).find(w => w.name === name)
const folk = (n, unit) => [...db.folk.iter()].filter(f => f.town === room + '/' + n && db.npc.key.find(f.key)?.health && (!unit || f.unit === n + '-' + unit))
// What they have on. What an earlier job left them is theirs too, and in their backpack.
const carried = f => Object.fromEntries([...db.item.iter()].filter(i => i.owner === 'npc:' + f.key && !i.slot.startsWith('pack:')).map(i => [i.slot, i.def]).sort())
const state = n => { const all = new Map(); for (const s of db.townBlocks.iter()) if (s.work.split('/')[1] === n) all.set(s.key, s.state); return all }
const lost = (was, now) => { let n = 0; for (const [k, s] of was) { const t = now.get(k); if (t !== s) for (let i = 0; i < s.length; i++) n += parseInt(t[i], 36) < parseInt(s[i], 36) } return n }
const stones = new Map(), broke = Object.fromEntries(NAMES.map(n => [n, 0])), hits = []  // hits: how far Emberhold's pilot was from the door of each of the rival's works as a block of it was hit
function run(seconds, look = () => {}, people = true) {
  for (let i = 0; i < Math.round(seconds * 20); i++) {
    clock += 50_000n; while (rolls.length < 64) rolls.push(roll())
    a.timestamp.microsSinceUnixEpoch = clock
    const camp = db.campClock.roomId.find(room); if (people && camp && ++ticks % 2 === 0) { api.campTurn(timer(clock), {clock:camp}); look() }
    const attack = db.attackClock.roomId.find(room); if (attack) api.attackTurn(timer(clock), {clock:attack})
    for (const p of db.projectile.iter()) if (p.kind === 'stone') stones.set(p.id, {speed:Math.round(Math.hypot(p.vx, p.vy, p.vz)), gravity:p.gravity, ...stones.get(p.id), by:stones.get(p.id)?.by ?? db.shotBy.id.find(p.id)?.who})
    const shot = db.shotClock.roomId.find(room); if (!shot) continue
    const was = NAMES.map(state), flying = db.projectile.count(); api.shotTurn(timer(clock), {clock:shot})
    if (!flying) continue
    NAMES.forEach((n, k) => {
      const now = state(n); if (!lost(was[k], now)) return
      broke[n] += lost(was[k], now); if (n !== rival) return
      for (const [key, s] of was[k]) if (now.get(key) !== s) for (let i = 0; i < s.length; i++) if (parseInt(now.get(key)[i], 36) < parseInt(s[i], 36)) {
        // What a town builds at an outpost isn't in its own plan, so it has no door in there to measure from. A stone may meet it on the way.
        const at = sites.find(t => t.name === rival), w = db.townWork.key.find(db.townBlocks.key.find(key).work), hit = at.plan.works[w.index]; if (!hit) continue
        const {front} = hit, q = {x:at.site.x + front.x, z:at.site.z + front.z}
        hits.push({key, off:Math.min(...folk('ember', 'crew').filter(f => f.raid).map(f => Math.hypot(q.x - body(f).x, q.z - body(f).z)))})
      }
    })
  }
}
const until = (done, seconds, what, look) => { let s = 0; for (; s < seconds && !done(); s++) run(1, look); assert(done(), what + ' within ' + seconds + ' s'); return s }
a.timestamp.microsSinceUnixEpoch = clock; api.joinRoom(a, {roomId:room, intent:'host'})
// Players come in at a town. This one is by the tower, out of everybody's way.
api.leave(a); db.lastTile.identity.update({...db.lastTile.identity.find(id), x:0, z:0, feet:0, feetSeed:0n}); a = client(id); a.timestamp.microsSinceUnixEpoch = clock; api.joinRoom(a, {roomId:room, intent:'resume'})
const seed = survey.seedFor(room, 0), sites = survey.townsOf(seed)
/** Whom Emberhold raids: the nearest of the others. */
const rival = (() => { const [{site:from}, ...rest] = sites, off = s => Math.hypot(s.site.x - from.x, s.site.z - from.z); return rest.reduce((p, q) => off(q) < off(p) ? q : p).name })()
until(() => NAMES.every(n => work(n, 'siege')?.finished), 120, 'every siege works stands')
/** The catapults of a town that are whole. */
const machines = n => [...db.ridable.iter()].filter(r => r.kind === 'catapult' && r.health && r.home.startsWith(`${room}/${n}/`))

// ---- 2. Crews ----
// Towns begin here with everything built and nothing on any shelf, as no town that built it all by itself ever is: what
// metal comes in would go into gear for everybody else before a catapult. What a crew does is the subject, so each building
// has one set laid out by hand for each place there is, which is what a town keeps by before it sells any. That towns make
// all of it by themselves is in crafts.test.cjs.
const lay = () => { for (const w of [...db.townWork.iter()].filter(w => w.finished))
  for (const [item, floor] of Object.entries(made.api.inside.people.floors(a, w.town, w.key))) for (let i = made.holdings.onShelf(a, w.town, w.key, item).length; i < floor; i++) made.holdings.made(a, room, w.town, item, w.key) }
lay()
const given = new Map() // what each pilot and escort had when first seen: later they may fetch a better blade from the smithy
const meet = () => { for (const n of NAMES) for (const f of [...folk(n, 'crew'), ...folk(n, 'escort')]) if (!given.has(f.key)) given.set(f.key, {unit:f.unit, had:carried(f)}) }
const trained = until(() => NAMES.every(n => folk(n, 'crew').length && (OLD.includes(n) || folk(n, 'escort').length)), 900, 'a pilot trained in each, and an escort where there are any', () => {
  meet()
  for (const n of NAMES) { assert(machines(n).length <= 1 && folk(n, 'crew').length <= 1 && folk(n, 'escort').length <= 1, 'one of each at most'); assert(!folk(n, 'crew').length || machines(n).length, 'built before anybody is trained for it') }
  // A full house has no bed for one: a fighter goes, as fallen ones do, so the town pays for somebody else.
  if (ticks % 600 === 0) for (const n of NAMES) if (!folk(n, 'crew').length || !OLD.includes(n) && !folk(n, 'escort').length) { const f = folk(n, 'fighter')[0]; if (f) db.npc.key.update({...db.npc.key.find(f.key), health:0}) }
})
// The game with these jobs goes on with that room: whoever there is keeps all they have.
const kept = () => ['folk', 'npc', 'item', 'ridable', 'townWork', 'townBlocks', 'training', 'town', 'townStock'].map(t => [t, [...db[t].iter()].map(r => ({...r}))])
const was = kept(), pilots = OLD.map(n => [folk(n, 'crew')[0].key, machines(n)[0].key])
made = stage(out + '/room', pack, db); ({api, client, timer, rolls} = made); a = {...client(id), connectionId:a.connectionId}; a.timestamp.microsSinceUnixEpoch = clock
assert.deepEqual(kept(), was, 'the update changes nothing')
lay() // for the escort's place, which the first two towns have from now on
const joined = until(() => OLD.every(n => folk(n, 'escort').length), 900, 'an escort where there was none before', () => {
  meet()
  assert.deepEqual(OLD.map(n => [folk(n, 'crew')[0]?.key, machines(n)[0]?.key]), pilots, 'the pilots and catapults there were, and no others')
  for (const n of NAMES) assert(folk(n, 'escort').length <= 1, 'one at most')
  if (ticks % 600 === 0) for (const n of OLD) if (!folk(n, 'escort').length) { const f = folk(n, 'fighter')[0]; if (f) db.npc.key.update({...db.npc.key.find(f.key), health:0}) }
})
for (const {unit, had} of given.values()) assert.deepEqual(had, Object.fromEntries(Object.entries(def.towns.flatMap(t => t.units).find(u => u.creature === unit).gear[0]).sort()))
assert.equal(new Set([...given.values()].map(g => g.unit)).size, NAMES.length * 2, 'a pilot and an escort of every town')
for (const n of NAMES) assert(machines(n)[0].parked && !machines(n)[0].rider, 'it waits in its bay')
assert.equal(stones.size, 0, 'nobody shells anything at home')
db.town.key.update({...town('ember'), raidAt:clock, raidUntil:0n})
// Its soldiers take metal, so a squad may still have to be armed before it sets out, the crew with it.
const armedAfter = until(() => folk('ember', 'crew').some(f => f.raid), 900, 'a squad with a crew in it sets out')
const whole = state(rival)
const from = clock; let drove = 0, rode = 0; const beside = []  // how far the escort was from the pilot, while both were out
// What the crews do is the subject, not who wins: nobody armed is left to meet them, and none who march along get
// there to break anything by hand.
const armed = new Set(def.towns.find(t => t.name === rival).units.filter(u => !['folk', 'worker'].includes(u.role ?? 'worker')).map(u => u.creature))
// Nor does anybody mend it meanwhile: a block that takes two stones would be whole again before the second.
const mender = new Set(def.towns.find(t => t.name === rival).units.filter(u => u.role === 'worker' || !u.role).map(u => u.creature))
const unheld = () => { for (const f of folk(rival)) if (mender.has(f.unit)) db.folk.key.update({...db.folk.key.find(f.key), nextAt:clock + 1_000_000n}); for (const f of [...folk(rival).filter(f => armed.has(f.unit)), ...folk('ember').filter(f => f.raid && !['ember-crew', 'ember-escort'].includes(f.unit) && Math.hypot(body(f).x - sites[0].site.x, body(f).z - sites[0].site.z) > 150)]) db.npc.key.update({...db.npc.key.find(f.key), health:0}) }
const breach = () => [...state(rival)].reduce((n, [k, s]) => !whole.has(k) ? n : n + [...s].filter((c, i) => c === '0' && whole.get(k)[i] !== '0').length, 0)
// Its wall goes first where that is in the way, from right before it; a building is shelled from afar.
const ring = new Set(works(rival).filter(w => w.name === 'ring').map(w => w.key)), far = () => hits.filter(h => whole.has(h.key) && !ring.has(h.key.slice(0, h.key.lastIndexOf('/'))))
until(() => broke[rival] >= 6 && breach() && far().length, 400, `blocks of what stood in ${rival} are broken, one right out and one from afar`, () => { unheld(); if (machines('ember')[0]?.rider) drove++; rode += folk('ember', 'rider').some(r => r.raid && [...db.ridable.iter()].some(m => m.kind !== 'catapult' && m.rider === 'npc:' + r.key)); const [p] = folk('ember', 'crew'), [e] = folk('ember', 'escort'); if (p?.raid && e?.raid) beside.push(Math.hypot(body(p).x - body(e).x, body(p).z - body(e).z)) })
assert(drove, 'the pilot drove it there'); assert(rode, 'and a rider rode out')
const close = [...beside].sort((p, q) => p - q)[Math.floor(beside.length / 2)]
assert(beside.length > 20 && close < 8 && Math.max(...beside) < 14, `its escort went along, ${close} cells off and ${Math.max(...beside)} at most`)
const own = () => [...stones.values()].filter(p => p.by?.startsWith(`npc:${room}/town:ember`)).length // the rival's crews lob theirs at the raiders
const took = Number((clock - from) / 1_000_000n), mine = own(); assert(mine, 'by its own stones'); assert(NAMES.every(n => n === rival || !broke[n]), "and nobody else's are touched, nor its own")
const gone = breach()
const nearest = Math.min(...far().map(h => h.off))
 assert(nearest > 8, 'its pilot keeps a distance from the door: ' + nearest)
// Home again; that town's workers put back what it lost.
db.town.key.update({...town('ember'), raidUntil:clock, raidAt:clock + 36_000_000_000n}); run(4)
const holes = lost(whole, state(rival)); assert(holes, 'there are holes to fill')
// On the way its crew still lobs at whoever comes near, so count once it is out of reach of them.
const away = () => folk('ember', 'crew').every(c => folk(rival).every(f => Math.hypot(body(c).x - body(f).x, body(c).z - body(f).z) > 40))
const left = until(() => away() && !own(), 120, 'the crew is on its way home', () => { for (const id of stones.keys()) if (!db.projectile.id.find(id)) stones.delete(id) })
const hit = broke[rival]
const mended = left + until(() => !lost(whole, state(rival)), 900, 'every block is back', () => { if (town(rival).gold < 500 || town(rival).wood < 500) db.town.key.update({...town(rival), gold:4000, wood:4000}) })
assert.equal(broke[rival], hit, 'and nobody breaks more of it meanwhile')
notes.push(`pilots trained after ${trained} s, escorts in the towns saved before after ${joined}, and all set out after ${armedAfter} more, the escort ${close.toFixed(1)} cells from its pilot as a rule and ${Math.max(...beside).toFixed(1)} at most; ${broke[rival]} blocks of ${rival}'s hit by ${mine} stones, ${gone} of them right out, ${took} s into a raid, from ${nearest.toFixed(1)} cells or more from its door, and ${holes} mended in ${mended} s`)
// Out again, and this time their pilot falls on the way. The escort is off the raid at once, on foot and with nobody
// else to follow, while the rest go on; it is back in town before it goes with anybody, and then that is the next pilot.
{
  const on = f => db.folk.key.find(f.key)?.raid, up = f => !!db.npc.key.find(f.key)?.health, ward = f => db.minding.key.find(f.key)?.who, {site} = sites[0]
  const off = f => Math.hypot(Math.max(site.x - body(f).x, 0, body(f).x - site.x - site.size), Math.max(site.z - body(f).z, 0, body(f).z - site.z - site.size))
  const quiet = () => { for (const f of folk(rival)) if (armed.has(f.unit)) db.npc.key.update({...db.npc.key.find(f.key), health:0}) }
  until(() => folk('ember', 'crew').some(p => !on(p)) && folk('ember', 'escort').some(e => !on(e) && ward(e) === 'npc:' + folk('ember', 'crew')[0].key), 900, 'pilot and escort are home, and together')
  db.town.key.update({...town('ember'), raidAt:clock, raidUntil:0n})
  until(() => [...folk('ember', 'crew'), ...folk('ember', 'escort')].filter(f => on(f) && off(f) > 100).length === 2, 900, 'both far out', quiet)
  const [pilot] = folk('ember', 'crew'), [escort] = folk('ember', 'escort'), start = off(escort); assert.equal(ward(escort), 'npc:' + pilot.key)
  db.npc.key.update({...db.npc.key.find(pilot.key), health:0}); run(2, quiet)
  assert(up(escort) && !on(escort) && !ward(escort), 'the escort is off the raid and minds nobody'); assert(folk('ember').some(f => on(f)), 'which goes on')
  let most = start
  const back = 2 + until(() => off(escort) === 0, 600, 'the escort is back in town', () => {
    quiet(); assert(up(escort), 'alive'); if (off(escort)) { assert(!on(escort) && !ward(escort), 'with nobody else before they are home'); most = Math.max(most, off(escort)) }
  })
  assert(most < start + 30, `straight home, never on towards the rival: ${most} cells out after ${start}`)
  db.town.key.update({...town('ember'), raidUntil:clock, raidAt:clock + 36_000_000_000n})
  const next = until(() => folk('ember', 'crew').some(p => p.key !== pilot.key && ward(escort) === 'npc:' + p.key), 1200, 'a new pilot, and the same escort by them', () => { quiet(); if (town('ember').gold < 500) db.town.key.update({...town('ember'), gold:4000, wood:4000}) })
  assert(up(escort), 'the same one'); notes.push(`its pilot dead ${start.toFixed(0)} cells from home, the escort was back in town ${back} s later, and by the next pilot after ${next} more`)
}

// ---- 1. Inside, with a player's own input ----
const {site, plan} = sites[0], works0 = work('ember', 'siege'), front = plan.works[works0.index].front, door = {x:site.x + front.x, z:site.z + front.z, y:site.base}
api.leave(a); db.lastTile.identity.update({...db.lastTile.identity.find(id), x:door.x, z:door.z, feet:door.y, feetSeed:BigInt(db.room.roomId.find(room).seedIndex)})
a = client(id); a.timestamp.microsSinceUnixEpoch = clock; api.joinRoom(a, {roomId:room, intent:'resume'})
for (const f of [...db.folk.iter()]) db.npc.key.update({...db.npc.key.find(f.key), health:0}) // the walk is the subject; nobody in the way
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
{
  const all = unpackBlocks(db.townPlan.key.find(works0.key).blocks), xs = all.map(q => q.x), zs = all.map(q => q.z), up = site.base + def.tilesets.town.storeyHeight
  const open = flood(scene(), at(), {inside:(x, z) => Math.abs(x - door.x) < 30 && Math.abs(z - door.z) < 30}).filter(c => c.x > Math.min(...xs) && c.x < Math.max(...xs) && c.z > Math.min(...zs) && c.z < Math.max(...zs))
  const below = open.filter(c => c.y < site.base + 1).length, above = open.filter(c => c.y >= up && c.y < up + def.tilesets.town.storeyHeight).length
  assert(below > 40 && above > 40, `room to fight in: ${below} cells below, ${above} above`)
  const forge = JSON.parse(db.townPlan.key.find(works0.key).spots).find(s => s.name.includes('forge')); assert(forge, 'a forge')
  walkTo(forge, 'forge')
  const far = open.filter(c => c.y >= up && c.y < up + 1).sort((p, q) => Math.hypot(q.x - me().x, q.z - me().z) - Math.hypot(p.x - me().x, p.z - me().z))[0]
  walkTo(far, 'upstairs'); assert(at().y >= up, 'up there')
  walkTo(door, 'out again'); notes.push(`a player walked its forge and upper room (${below} open cells below, ${above} above)`)
}

// ---- 3. The same sling, and everything else that shoots, from a player at its front wall ----
{
  const wall = unpackBlocks(db.townPlan.key.find(works0.key).blocks).map(q => ({...q, d:Math.hypot(q.x - door.x, q.z - door.z)})).filter(q => q.d > 2.5 && q.y >= site.base + 1 && q.y < site.base + 3).sort((p, q) => p.d - q.d)[0]
  const count = {}
  for (const def of ['bow', 'longbow', 'staff', 'wand', 'sling']) {
    const it = db.item.insert({id:0n, roomId:room, def, owner:'', slot:'', scope:room, x:at().x, z:at().z}); api.pickUp(a, {itemId:it.id})
    api.moveItem(a, {itemId:it.id, to:'kit0.mainHand'}); api.setDrawn(a, {drawn:true}); run(7, () => {}, false)
    const was = broke.ember, had = db.projectile.count(), dx = wall.x - me().x, dy = wall.y - me().y - 1, dz = wall.z - me().z, l = Math.hypot(dx, dy, dz) * 1.001
    api.shootIntent(a, {sequence:db.player.identity.find(id).actionSeq + 1, ax:Math.round(dx / l * 1e6), ay:Math.round(dy / l * 1e6), az:Math.round(dz / l * 1e6)})
    assert.equal(db.projectile.count(), had + 1, def + ' shoots'); run(3, () => {}, false); count[def] = broke.ember - was; api.dropItem(a, {itemId:it.id})
  }
  assert(count.sling > 0, 'a stone breaks a wall'); delete count.sling
  assert(Object.values(count).every(n => !n), 'and nothing else does: ' + JSON.stringify(count))
  const theirs = [...stones.values()][0], my = [...stones.values()].at(-1); assert.deepEqual([my.speed, my.gravity], [theirs.speed, theirs.gravity], 'the same stone as a crew sends')
  notes.push("a player's sling breaks a wall with the same stone, no bow, staff or wand does")
}
fs.rmSync(out, {recursive:true, force:true})
console.log(notes.join('; ')); console.log('PASS siege')
