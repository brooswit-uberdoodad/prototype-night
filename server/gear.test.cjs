// What the rival camps' members carry, drop and pick up (server/world.json
// camps, each wave's gear and scavenge; server/rules.ts items and their worth),
// with the pinned engine's real reducers over in-memory tables and this game's
// rules, world and tile catalog.
// node server/gear.test.cjs ENGINE_CHECKOUT
// The checkout is the engine commit staging/static-void-package.lock.json
// locks, with network/world/node_modules (ci/engine.sh).
//   1. On every seed, with nobody interfering: each member arrives with one of
//      its sets, whoever falls leaves exactly what it had, once, some of the
//      others trade up to it, and two players are told the same all along.
//   2. The staging checklist, step by step: a player kills a fighter, the gear
//      drops, another fighter walks to the better weapon, fights with it, and
//      the player picks up the sword it left.
// The engine's own network/world/gear.test.cjs covers the rules one by one.
'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const engine = path.resolve(process.argv[2] || '')
const world = path.join(engine, 'network/world')
assert(fs.existsSync(path.join(world, 'test-module.cjs')), 'usage: node server/gear.test.cjs ENGINE_CHECKOUT')
const game = path.join(__dirname, '..')
const lock = JSON.parse(fs.readFileSync(path.join(game, 'staging/static-void-package.lock.json'), 'utf8'))
const ts = require(path.join(world, 'node_modules/typescript'))

const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pn-gear-'))
require(path.join(world, 'stage.cjs')).stage(out, {rules:path.join(game, lock.rules),
  world:path.join(game, lock.world), catalog:path.join(game, lock.tiles)})
const program = ts.createProgram(['survey', 'walk', 'items', 'arrow', 'spawns', 'impact', 'sweep', 'rules'].map(f => out + '/src/' + f + '.ts'),
  {strict:true, skipLibCheck:true, target:ts.ScriptTarget.ES2020, module:ts.ModuleKind.CommonJS, outDir:out + '/check'})
const errors = ts.getPreEmitDiagnostics(program)
assert.equal(errors.length, 0, ts.formatDiagnostics(errors, {getCanonicalFileName:f => f, getCurrentDirectory:() => out, getNewLine:() => '\n'}))
program.emit()

const {api, client, timer, db, survey, rules, rolls} = require(path.join(world, 'test-module.cjs'))(out)
const pack = JSON.parse(fs.readFileSync(path.join(game, lock.world), 'utf8'))
const worth = def => rules.items[def].worth ?? 0

let clock = 0n, ticks = 0
const room = 'alpha', people = []
const id = name => ({name, isEqual(o) { return o === this }, toHexString() { return 'c0ffee' + name }})
const person = name => { const p = client(id(name)); p.timestamp.microsSinceUnixEpoch = clock; people.push(p); return p }
const me = p => db.player.identity.find(p.sender)
const hex = p => p.sender.toHexString()
const item = i => db.item.id.find(i)
const units = camp => [...db.campUnit.iter()].filter(u => !camp || u.camp === camp)
const living = camp => units(camp).map(u => db.npc.key.find(u.key)).filter(n => n?.health)
const carried = key => [...db.item.iter()].filter(i => i.owner === 'npc:' + key)
const held = key => carried(key).find(i => i.slot === 'kit0.mainHand')
const ground = () => [...db.item.iter()].filter(i => i.owner === '')
const text = v => JSON.stringify(v, (_, x) => typeof x === 'bigint' ? String(x) : x)
const seen = p => api.itemsInMyRoom(p).filter(i => !i.owner || i.owner.startsWith('npc:')).map(text).sort()
// The server's dice, the same on every run (xorshift): which set each member
// gets and how each hit is taken.
let dice = 2463534242
const roll = () => { dice ^= dice << 13; dice ^= dice >>> 17; dice ^= dice << 5; return (dice >>> 0) / 4294967296 }
function run(seconds, look = () => {}, camps = true) {
  for (let i = 0; i < seconds * 20; i++) {
    clock += 50_000n
    while (rolls.length < 64) rolls.push(roll())
    for (const p of people) p.timestamp.microsSinceUnixEpoch = clock
    const camp = db.campClock.roomId.find(room); if (camps && camp && ++ticks % 2 === 0) api.campTurn(timer(clock), {clock:camp})
    const attack = db.attackClock.roomId.find(room); if (attack) api.attackTurn(timer(clock), {clock:attack})
    const shot = db.shotClock.roomId.find(room); if (shot) api.shotTurn(timer(clock), {clock:shot})
    look()
  }
}

// ---- 1. Every seed, left to themselves ----
const WORLD = 100   // server/rules.ts encounterRequest: the room's next world
const a = person('A'), b = person('B')
api.joinRoom(a, {roomId:room, intent:'host'}); api.joinRoom(b, {roomId:room, intent:'join'})
const setOf = n => text(Object.fromEntries(carried(n.key).map(i => [i.slot, i.def]).sort()))
const sets = new Map(pack.camps.flatMap(c => c.wave.map(u => [u.creature, u.gear.map(g => text(Object.fromEntries(Object.entries(g).sort())))])))
const totals = {sent:0, fell:0, upgrades:0, used:0, starter:0}, issued = new Set()
pack.seeds.forEach((_, index) => {
  if (index) api.actionIntent(a, {sequence:me(a).actionSeq + 1, choice:WORLD})
  const seed = survey.seedFor(room, index), had = new Map(), dead = new Set(), traded = new Map()
  const starters = new Set(ground().map(i => i.id))
  let moment = 0
  run(90, () => {
    for (const u of units()) {
      const n = db.npc.key.find(u.key), before = had.get(u.key), now = carried(u.key)
      if (!n) continue
      if (!before && n.health) {
        totals.sent++; for (const i of now) issued.add(i.def)
        assert(sets.get(n.creature).includes(setOf(n)), `seed ${seed}: ${n.creature} came with ${setOf(n)}`)
      }
      if (!n.health) {
        if (before && !dead.has(u.key)) {
          // The very items it had a moment ago, on the ground (or already
          // taken by whoever stood there), and nothing left on the body.
          dead.add(u.key); totals.fell++
          assert(before.length >= 4, 'it fell with a whole set')
          for (const i of before) { const it = item(i.id); assert(it && it.owner !== 'npc:' + u.key, `seed ${seed}: ${i.def} fell`); assert.equal(it.def, i.def) }
        }
        assert.equal(now.length, 0, 'the fallen carry nothing'); assert.equal(db.npcBody.key.find(u.key)?.equipment ?? '', '')
        continue
      }
      const [was, is] = [before, now].map(l => l?.find(i => i.slot === 'kit0.mainHand'))
      assert(is, 'a fighter is never left empty-handed')
      if (was && was.id !== is.id) {
        totals.upgrades++; if (starters.has(is.id)) totals.starter++
        traded.set(u.key, is.def)
        assert(worth(is.def) > worth(was.def), `seed ${seed}: ${was.def} for ${is.def} is no upgrade`)
        assert.equal(item(was.id).owner === 'npc:' + u.key, false, `the ${was.def} it had is somebody's to collect`)
        assert.equal(was.def.includes('bow'), is.def.includes('bow'), 'archers stay archers')
      }
      had.set(u.key, now)
    }
    for (const c of db.crescent.iter()) {
      const who = db.shotBy.id.find(c.id)?.who?.replace('npc:', '')
      if (traded.get(who) === c.weapon) { totals.used++; traded.delete(who) }
    }
    if (++moment % 20 === 0) assert.deepEqual(seen(a), seen(b), 'both players are told the same')
  })
  assert(dead.size > 0, `seed ${seed}: somebody fell`)
})
assert(totals.upgrades > 0, 'left alone, somebody finds something better')
assert(totals.used > 0, 'and strikes with it')
for (const def of ['sword', 'katana', 'bow', 'longbow']) assert(issued.has(def), `a ${def} was sent out`)
if (process.env.VERBOSE) console.log(totals)

// ---- 2. The staging checklist ----
const campRow = name => [...db.camp.iter()].find(c => c.name === name && c.roomId === room)
const due = (name, at) => db.camp.key.update({...campRow(name), nextAt:at})
const never = () => clock + 3_600_000_000n
const put = (p, x, z) => {
  db.player.identity.update({...me(p), x, z}); db.lastTile.identity.delete(p.sender)
  const m = db.motion.identity.find(p.sender); if (m) db.motion.identity.update({...m, x, z})
}
const place = (key, x, z) => {
  db.npc.key.update({...db.npc.key.find(key), x, z}); db.npcBody.key.update({...db.npcBody.key.find(key), x, z})
  db.campUnit.key.update({...db.campUnit.key.find(key), wx:x, wz:z, thinkAt:0n, loot:0n, lootAt:0n})
}
const swing = (p, ax, az) => { api.windUp(p, {sequence:me(p).actionSeq + 1, ax:ax * 1_000_000, az:az * 1_000_000, strafe:0}); api.cancelAttack(p) }
for (const c of pack.camps) { for (const n of living(c.name)) db.npc.key.update({...n, health:0}); due(c.name, never()) }
for (const p of [a, b]) db.player.identity.update({...me(p), health:rules.initialPlayerHealth})
run(0.3)
const starter = ground().find(i => i.def === 'greatsword' ) ?? ground().find(i => i.def === 'battleaxe'); assert(starter)
put(a, starter.x, starter.z); api.pickUp(a, {itemId:starter.id}); api.moveItem(a, {itemId:starter.id, to:'kit0.mainHand'}); api.setDrawn(a, {drawn:true})
for (const i of ground()) { db.item.id.delete(i.id); db.issued.id.delete(i.id) }   // a clear field, so what lies there fell there
const send = (camp, chance) => {
  due(camp, clock); clock += 50_000n; rolls.length = 0; for (let i = 0; i < 200; i++) rolls.push(chance)
  api.campTurn(timer(clock), {clock:db.campClock.roomId.find(room)}); due(camp, never()); rolls.length = 0
  const [one, ...rest] = living(camp).sort((p, q) => q.creature.includes('fighter') - p.creature.includes('fighter'))
  for (const n of rest) db.npc.key.update({...n, health:0}); return one
}
const victim = send('ember', 0.9), finder = send('tide', 0.1)
assert.deepEqual([held(victim.key).def, held(finder.key).def], ['katana', 'sword'])
put(a, 0, 0); put(b, -8, -8); place(victim.key, 0, 1); place(finder.key, 7, 1)
db.npc.key.update({...db.npc.key.find(victim.key), health:1})
const set = carried(victim.key).map(i => i.id).sort(), katana = held(victim.key).id, old = held(finder.key).id
swing(a, 0, 1); run(1.2, () => {}, false)
assert.equal(db.npc.key.find(victim.key).health, 0, 'the player kills it')
assert.deepEqual(ground().map(i => i.id).sort(), set, 'katana, helmet, coat and boots lie there')
assert.deepEqual(seen(a), seen(b))
const coat = ground().find(i => i.def === 'ember_coat')
api.pickUp(a, {itemId:coat.id}); api.moveItem(a, {itemId:coat.id, to:'chest'}); assert.deepEqual([item(coat.id).owner, item(coat.id).slot], [hex(a), 'chest'], 'a player can wear the coat')
put(a, -8, -6)
run(12)
assert.equal(item(katana).owner, 'npc:' + finder.key, 'the other fighter walks over and takes the katana')
assert.equal(item(old).owner, '', 'and leaves its sword there'); assert.deepEqual(seen(a), seen(b))
const spot = db.npcBody.key.find(finder.key)
db.grudge.insert({key:`${room}/tide/player:${hex(a)}`, roomId:room, faction:'tide', who:'player:' + hex(a)})
put(a, Math.round(spot.x) + 1, Math.round(spot.z))
let cut
run(5, () => { for (const c of db.crescent.iter()) if (db.shotBy.id.find(c.id)?.who === 'npc:' + finder.key) cut = c.weapon })
assert.equal(cut, 'katana', 'it fights with it')
put(b, Math.round(item(old).x), Math.round(item(old).z)); api.pickUp(b, {itemId:old})
assert.equal(item(old).owner, hex(b), 'and the sword it left can still be picked up')
console.log(`PASS gear on every seed: ${totals.sent} sent out with real items, ${totals.fell} fell and left exactly those, ${totals.upgrades} traded up (never sideways) and struck with it; the staging checklist from kill to old sword`)
