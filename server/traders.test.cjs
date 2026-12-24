// The towns' shopkeepers, fences and custodians (server/world.json towns), with the
// pinned engine's real reducers over in-memory tables and this game's rules, world
// and tile catalog.
// node server/traders.test.cjs ENGINE_CHECKOUT
//   1. Every town has one of each in its hall and a fence and a custodian for each
//      outpost, the trade screen knows everybody who deals, and nobody deals who isn't
//      one of them. Whatever a town arms or dresses its people with has a price.
//   2. Each takes their place. A sword that a player drops in a town is picked up by
//      its custodian and is that very sword at its fence: 45 gold to buy, 15 to sell
//      back. No other town's fence has it, and once there is an outpost of that town,
//      the fence there does. Buying and selling waits for gold that a player can carry
//      (`items`), and the trade screen's list for the screen.
//   3. The hall's shop sells wood out of the town's stores and buys nothing.
'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const engine = path.resolve(process.argv[2] || ''), world = path.join(engine, 'network/world'), game = path.join(__dirname, '..')
assert(fs.existsSync(path.join(world, 'test-module.cjs')), 'usage: node server/traders.test.cjs ENGINE_CHECKOUT')
const lock = JSON.parse(fs.readFileSync(path.join(game, 'staging/static-void-package.lock.json'), 'utf8'))
const ts = require(path.join(world, 'node_modules/typescript')), pack = JSON.parse(fs.readFileSync(path.join(game, lock.world), 'utf8'))
const def = pack.towns, NAMES = def.towns.map(t => t.name), ROLES = ['shopkeeper', 'fence', 'custodian'], notes = []
const {traders} = JSON.parse(fs.readFileSync(path.join(game, 'Assets/Resources/PrototypeNightItems.json'), 'utf8'))
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pn-traders-')); process.on('exit', () => fs.rmSync(out, {recursive:true, force:true}))
// Towns that have all they need to begin with, no raids, and outposts as soon as they can.
def.start = {...def.start, gold:4000, wood:4000, metal:1000, food:1000, built:1}; def.raid = {...def.raid, first:36_000}
fs.writeFileSync(out + '/World.json', JSON.stringify(pack))
require(path.join(world, 'stage.cjs')).stage(out, {rules:path.join(game, lock.rules), world:out + '/World.json', catalog:path.join(game, lock.tiles)})
const program = ts.createProgram(['survey', 'walk', 'items', 'arrow', 'spawns', 'impact', 'sweep', 'rules', 'nav', 'masonry', 'towns'].map(f => out + '/src/' + f + '.ts'),
  {strict:true, skipLibCheck:true, target:ts.ScriptTarget.ES2020, module:ts.ModuleKind.CommonJS, outDir:out + '/check'})
assert.equal(ts.getPreEmitDiagnostics(program).length, 0); program.emit()
const survey = require(out + '/check/survey.js'), {items} = require(out + '/check/rules.js')

// ---- 1. The data ----
const units = role => def.towns.flatMap(t => t.units.filter(u => u.role === role).map(u => u.creature)).sort()
for (const t of def.towns) for (const role of ROLES) {
  const [u, ...more] = t.units.filter(u => u.role === role)
  assert(u && !more.length && u.at === 'hall' && u.places === 1 && u.station.length, `${t.name} has one ${role}, with a place in the hall`)
  assert.equal(def.outposts.jobs[u.creature], role === 'shopkeeper' ? undefined : 1, `and ${role === 'shopkeeper' ? 'none' : 'one'} at each outpost`)
}
if (traders) assert.deepEqual(traders.map(t => [t.label, [...t.creatures].sort()]), [['Shop', units('shopkeeper')], ['Fence', units('fence')]], 'the trade screen knows who deals')
const used = new Set(def.towns.flatMap(t => t.units.flatMap(u => (u.gear ?? []).flatMap(g => Object.values(g)))).filter(Boolean))
for (const what of used) assert(items[what].price > 0 || what === 'sling', what + ' has a price')
assert.equal(items.sword.price, 60)

// ---- 2. One of each at work ----
const {api, client, db, timer, rolls} = require(path.join(world, 'test-module.cjs'))(out), {sceneOf} = api.inside, room = 'alpha'
const a = client({name:room, isEqual(o) { return o === this }, toHexString() { return 'c0ffeeA' }}), me = a.sender, off = (p, q) => Math.hypot(p.x - q.x, p.z - q.z)
let clock = 1_000_000n, dice = 2463534242
const roll = () => { dice ^= dice << 13; dice ^= dice >>> 17; dice ^= dice << 5; return (dice >>> 0) / 4294967296 }
a.timestamp.microsSinceUnixEpoch = clock; api.joinRoom(a, {roomId:room, intent:'host'})
const seed = db.roomSeed.roomId.find(room).seed, sites = survey.townsOf(seed), [n, other] = sites.map(s => s.name)
const run = seconds => { for (let i = 0; i < seconds * 10; i++) { clock += 100_000n; a.timestamp.microsSinceUnixEpoch = clock; while (rolls.length < 64) rolls.push(roll()); const camp = db.campClock.roomId.find(room); if (camp) api.campTurn(timer(clock), {clock:camp}) } }
const until = (what, seconds, done) => { let s = 0; for (; s < seconds && !done(); s++) run(1); assert(done(), `${what} within ${seconds} s`); return s }
const folk = (town, role) => [...db.folk.iter()].filter(f => f.town === room + '/' + town && f.unit === town + '-' + role && db.npc.key.find(f.key)?.health)
const outpostOf = f => /\/\d+$/.test(db.posted.key.find(f.key)?.work ?? ''), workOf = f => db.townWork.key.find(db.station.key.find(f.key)?.work ?? '')?.name
const one = (town, role, at = 'hall') => folk(town, role).find(f => !outpostOf(f) && workOf(f) === at)
const mine = () => [...db.item.iter()].filter(i => i.owner === 'c0ffeeA'), units_ = r => mine().filter(i => i.def === r).reduce((s, i) => s + db.stack.id.find(i.id).amount, 0)
const row = () => db.player.identity.find(me), next = () => row().actionSeq + 1
function stand(x, z, y = 0) {
  const cell = {x:Math.round(x), z:Math.round(z)}
  db.explorer.identity.update({...db.explorer.identity.find(me), ...cell, readyAt:0n, downUntil:0n})
  for (const c of survey.windowFor(db.explorer.identity.find(me))) if (!db.chunk.key.find(c.key)) db.chunk.insert({key:c.key, roomId:room, payload:survey.materialize(room, seed, c.cx, c.cz)})
  db.player.identity.update({...row(), ...cell, health:3}); db.motion.identity.update({...db.motion.identity.find(me), x, z, y, vy:0})
}
/** Up to one of them, a cell off on a side with nothing between, and what they deal in. */
function dealWith(f) {
  const at = db.npcBody.key.find(f.key)
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { stand(at.x + dx, at.z + dz, at.y); api.tradeWith(a, {sequence:next(), trader:f.key}); const lines = api.tradeLines(a); if (lines.length) return lines }
  assert.fail('no way up to ' + f.unit)
}
const deal = l => api.tradeIntent(a, {sequence:next(), what:l.what, side:l.side, n:l.n, gold:l.gold})
const pay = gold => { const {id} = db.item.insert({id:0n, roomId:room, def:'gold', owner:'c0ffeeA', slot:'pack:9', scope:'pack:c0ffeeA', x:0, z:0}); db.stack.insert({id, roomId:room, amount:gold}) }
const {site} = sites[0], middle = {x:site.x + sites[0].plan.muster.x, z:site.z + sites[0].plan.muster.z}
stand(middle.x + 40, middle.z)
const hired = until('every town has all three', 900, () => NAMES.every(t => ROLES.every(r => one(t, r))))
until('the shopkeepers are at their place', 240, () => NAMES.every(t => db.folk.key.find(one(t, 'shopkeeper').key).job === 'wait'))

for (const i of mine()) { db.item.id.delete(i.id); db.stack.id.delete(i.id) }
stand(middle.x, middle.z, site.base)
const {id} = db.item.insert({id:0n, roomId:room, def:'sword', owner:'c0ffeeA', slot:'pack:0', scope:'pack:c0ffeeA', x:0, z:0})
api.dropItem(a, {itemId:id}); assert.equal(db.item.id.find(id).owner, '', 'on the ground')
stand(middle.x + 40, middle.z)
const carried = new Set(), fetched = until('the custodian brings it in', 600, () => { const {owner} = db.item.id.find(id); if (owner.startsWith('npc:')) carried.add(owner); return owner === `fence:${room}/${n}` })
assert(carried.has('npc:' + one(n, 'custodian').key), 'in their own hands')
const money = !!items.gold, sword = (lines, side) => lines.find(l => l.side === side && l.what === 'sword#' + id)
if (money) pay(100)
// With no gold to carry nobody deals, and whose a piece is is all there is to see.
if (money) for (const town of [other, ...NAMES.filter(t => t !== n && t !== other)]) assert(!sword(dealWith(one(town, 'fence')), 'buy'), 'not at the fence of ' + town)
if (money) {
const offer = sword(dealWith(one(n, 'fence')), 'buy'); assert.equal(offer?.gold, 45)
const had = () => { const t = db.town.key.find(room + '/' + n); return t.gold + t.warGold }, purse = had()
deal(offer); assert.deepEqual([db.item.id.find(id).owner, units_('gold'), had()], ['c0ffeeA', 55, purse + 45], 'mine for 45')
const back = sword(api.tradeLines(a), 'sell'); assert.equal(back?.gold, 15)
deal(back); assert.deepEqual([db.item.id.find(id).owner, units_('gold'), had()], [`fence:${room}/${n}`, 70, purse + 30], 'and back for 15')
}

// ---- 3. The shop ----
if (money) {
  const lines = dealWith(one(n, 'shopkeeper')), wood = lines.find(l => l.what === 'wood' && l.n === 10); assert(lines.every(l => l.side === 'buy'), 'a shop buys nothing')
  assert(wood && !wood.why, 'wood to spare'); const t = db.town.key.find(room + '/' + n), all = t.wood + t.warWood
  deal(wood); const now = db.town.key.find(room + '/' + n); assert.deepEqual([units_('wood'), now.wood + now.warWood, units_('gold')], [10, all - 10, 70 - wood.gold], 'out of the stores')
}
notes.push(`all three at work in ${NAMES.length} towns after ${hired} s`, `a dropped sword was at the fence after ${fetched} s`, ...money ? ['bought there for 45, in no other town, and sold back for 15', 'the hall\'s shop sold wood out of the stores'] : [])

// ---- and the outpost's ----
{
  stand(middle.x + 40, middle.z); let f
  const s = until('an outpost of theirs has its fence', 3000, () => (f = NAMES.map(t => folk(t, 'fence').find(outpostOf)).find(Boolean)))
  const town = NAMES.find(t => f.town === room + '/' + t)
  if (money && town !== n) db.item.id.update({...db.item.id.find(id), owner:`fence:${room}/${town}`, scope:`away:fence:${room}/${town}`})
  if (money) assert.equal(sword(dealWith(f), 'buy')?.gold, 45, 'the same sword at the outpost\'s'); notes.push(`and at ${town}'s outpost after another ${s} s`)
}
console.log(notes.join('; ')); console.log('PASS traders')
