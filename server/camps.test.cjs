// The rival camps of this game's world pack (server/world.json camps), with the
// pinned engine's real reducers over in-memory tables and this game's rules,
// world and tile catalog.
// node server/camps.test.cjs ENGINE_CHECKOUT
// The checkout is the engine commit staging/static-void-package.lock.json
// locks, with network/world/node_modules (ci/engine.sh). On every seed both
// camps stand near the start, clear of the tower and of each other, and:
//   1. they send out two fighters and an archer each, who cross the ground and
//      fight each other with swings and arrows, and leave a bystander alone;
//   2. a player's killing blow (a sword's crescent, then an arrow) turns only
//      that camp on only that player, later waves included, and a camp left
//      alone fills up to its cap and stops.
// The engine's own network/world/camps.test.cjs covers the rules one by one.
'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const engine = path.resolve(process.argv[2] || '')
const world = path.join(engine, 'network/world')
assert(fs.existsSync(path.join(world, 'test-module.cjs')), 'usage: node server/camps.test.cjs ENGINE_CHECKOUT')
const game = path.join(__dirname, '..')
const lock = JSON.parse(fs.readFileSync(path.join(game, 'staging/static-void-package.lock.json'), 'utf8'))
const ts = require(path.join(world, 'node_modules/typescript'))

const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pn-camps-'))
require(path.join(world, 'stage.cjs')).stage(out, {rules:path.join(game, lock.rules),
  world:path.join(game, lock.world), catalog:path.join(game, lock.tiles)})
const program = ts.createProgram(['survey', 'walk', 'items', 'arrow', 'spawns', 'impact', 'sweep', 'rules'].map(f => out + '/src/' + f + '.ts'),
  {strict:true, skipLibCheck:true, target:ts.ScriptTarget.ES2020, module:ts.ModuleKind.CommonJS, outDir:out + '/check'})
const errors = ts.getPreEmitDiagnostics(program)
assert.equal(errors.length, 0, ts.formatDiagnostics(errors, {getCanonicalFileName:f => f, getCurrentDirectory:() => out, getNewLine:() => '\n'}))
program.emit()

const {api, client, timer, db, survey} = require(path.join(world, 'test-module.cjs'))(out)
const pack = JSON.parse(fs.readFileSync(path.join(game, lock.world), 'utf8'))
const {landmarks} = require(out + '/check/structures.js')
const [ember, tide] = pack.camps
assert.deepEqual([ember.name, tide.name], ['ember', 'tide'])
for (const camp of [ember, tide]) {
  assert.equal(camp.wave.filter(u => u.equipment === 'bow').reduce((n, u) => n + u.count, 0), 1, 'one archer a wave')
  assert(camp.wave.some(u => u.equipment !== 'bow'), 'and fighters')
}

let clock = 0n, ticks = 0
const people = []
const id = name => ({name, isEqual(o) { return o === this }, toHexString() { return 'c0ffee' + name }})
const person = name => { const p = client(id(name)); p.timestamp.microsSinceUnixEpoch = clock; people.push(p); return p }
const me = p => db.player.identity.find(p.sender)
const keyOf = p => 'player:' + p.sender.toHexString()
const inRoom = room => [...db.campUnit.iter()].filter(u => db.npc.key.find(u.key)?.roomId === room)
const units = (room, camp) => inRoom(room).filter(u => !camp || u.camp === camp)
const living = (room, camp) => units(room, camp).map(u => db.npc.key.find(u.key)).filter(n => n?.health)
const campOf = key => key.startsWith('npc:') ? db.campUnit.key.find(key.slice(4))?.camp : undefined
// One room's clocks, 50 ms at a time: camps every 100 ms, attacks and shots.
function run(room, seconds, look = () => {}, camps = true) {
  for (let i = 0; i < seconds * 20; i++) {
    clock += 50_000n
    for (const p of people) p.timestamp.microsSinceUnixEpoch = clock
    const camp = db.campClock.roomId.find(room); if (camps && camp && ++ticks % 2 === 0) api.campTurn(timer(clock), {clock:camp})
    const attack = db.attackClock.roomId.find(room); if (attack) api.attackTurn(timer(clock), {clock:attack})
    const shot = db.shotClock.roomId.find(room); if (shot) api.shotTurn(timer(clock), {clock:shot})
    look()
  }
}

// ---- 1. On every seed the camps stand, and fight each other ----
const wave = pack.camps.flatMap(c => c.wave.flatMap(u => Array(u.count).fill(u.creature))).sort()
const WORLD = 100   // server/rules.ts encounterRequest: the room's next world
const played = new Set(), notes = []
const room = 'alpha', a = person('first')
api.joinRoom(a, {roomId:room, intent:'host'})
pack.seeds.forEach((_, index) => {
  if (index) api.actionIntent(a, {sequence:me(a).actionSeq + 1, choice:WORLD})   // on to the next world
  const seed = survey.seedFor(room, index), sites = survey.campSites(seed)
  played.add(seed)
  assert.deepEqual(sites.map(s => s.camp.name), ['ember', 'tide'], 'both camps stand on seed ' + seed)
  const roots = pack.structures.filter(s => s.root && s.landmark).sort((a, b) => a.id - b.id)
  const spots = landmarks(seed, {sample:() => 0}, roots)   // where, not how high
  for (const a of spots) for (const b of spots) if (a.id < b.id) {
    const reach = roots.find(r => r.id === a.id).radius + roots.find(r => r.id === b.id).radius
    assert(Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z)) > reach, `seed ${seed}: landmarks ${a.id} and ${b.id} overlap`)
  }

  assert.equal(units(room).length, 0, 'nobody comes along from the last world')
  const start = me(a).health, seen = {crescent:new Set(), arrow:new Set(), hurt:new Set()}, health = new Map()
  let first
  run(room, 60, () => {
    if (!first && living(room).length) first = living(room).map(n => n.creature).sort()
    for (const n of living(room)) {
      if (health.has(n.key) && n.health < health.get(n.key)) seen.hurt.add(campOf('npc:' + n.key))
      health.set(n.key, n.health)
    }
    for (const u of units(room)) {
      assert(!u.foe || u.foe.startsWith('npc:'), u.key + ' is after ' + u.foe)
      assert.notEqual(campOf(u.foe), u.camp, 'never its own camp')
    }
    for (const s of db.shotBy.iter()) seen[db.projectile.id.find(s.id).kind === 'crescent' ? 'crescent' : 'arrow'].add(s.faction)
    for (const camp of pack.camps) assert(living(room, camp.name).length <= camp.cap, 'under the cap')
    assert.equal(me(a).health, start, `seed ${seed}: the bystander is left alone`)
  })
  assert.deepEqual(first, wave, `seed ${seed}: a full wave from each camp`)
  for (const [what, camps] of Object.entries(seen)) assert.deepEqual([...camps].sort(), ['ember', 'tide'], `seed ${seed}: ${what} on both sides`)
  assert.equal(db.grudge.count(), 0, 'nobody holds anything against a bystander')
  notes.push(seed + ':' + [...db.camp.iter()].filter(c => c.roomId === room).map(c => c.name + ' sent ' + c.sent).join(' '))
})
assert.equal(played.size, pack.seeds.length, 'every seed was played')

// ---- 2. Retaliation and the cap ----
const b = person('second')
api.leave(a); assert.equal(units(room).length, 0, 'an empty room keeps nobody')
api.joinRoom(a, {roomId:room, intent:'host'}); api.joinRoom(b, {roomId:room, intent:'join'})
const full = me(a).health
const put = (p, x, z) => {
  db.player.identity.update({...me(p), x, z}); db.lastTile.identity.delete(p.sender)
  const m = db.motion.identity.find(p.sender); if (m) db.motion.identity.update({...m, x, z})
}
function wield(p, def) {
  const it = [...db.item.iter()].find(i => i.def === def && !i.owner && i.roomId === room); assert(it, def)
  put(p, it.x, it.z); api.pickUp(p, {itemId:it.id}); api.moveItem(p, {itemId:it.id, to:'kit0.mainHand'}); api.setDrawn(p, {drawn:true})
}
const campRow = name => [...db.camp.iter()].find(c => c.name === name && c.roomId === room)
const due = (name, at) => db.camp.key.update({...campRow(name), nextAt:at})
const quiet = name => { for (const n of living(room, name)) db.npc.key.update({...n, health:0}); due(name, clock + 3_600_000_000n) }
const place = (n, x, z) => {
  db.npc.key.update({...db.npc.key.find(n.key), x, z}); db.npcBody.key.update({...db.npcBody.key.find(n.key), x, z})
  db.campUnit.key.update({...db.campUnit.key.find(n.key), wx:x, wz:z})
}
run(room, 0.2); wield(a, 'sword'); wield(b, 'bow')
due('ember', clock); due('tide', clock); run(room, 0.3)
assert.equal(living(room).length, wave.length)
put(a, 0, 0); put(b, -2, 0)
const victim = living(room, 'ember').find(n => n.creature === 'ember-fighter')
place(victim, 0, 1)
let swings = 0
while (db.npc.key.find(victim.key).health) {
  assert.equal(db.grudge.count(), 0, 'a wound alone turns nobody'); assert(++swings <= 5, 'the sword reaches it')
  if (db.npc.key.find(victim.key).z !== 1) place(db.npc.key.find(victim.key), 0, 1)
  api.windUp(a, {sequence:me(a).actionSeq + 1, ax:0, az:1_000_000, strafe:0}); api.cancelAttack(a); run(room, 1.5, () => {}, false)
}
const grudges = () => [...db.grudge.iter()].map(g => g.faction + '>' + g.who).sort()
assert.deepEqual(grudges(), ['ember>' + keyOf(a)], 'only the camp whose member fell, only the killer')
quiet('tide'); run(room, 0.3)
const early = new Set(units(room, 'ember').map(u => u.key)), late = new Set()
let hits = 0
due('ember', clock + 5_000_000n)
run(room, 45, () => {
  for (const u of units(room, 'ember')) { assert(['', keyOf(a)].includes(u.foe), 'after ' + u.foe); if (u.foe && !early.has(u.key)) late.add(u.key) }
  if (me(a).health < full) { hits++; db.player.identity.update({...me(a), health:full}) }   // keep A up: this is about who
  assert.equal(me(b).health, full, 'the other player is left alone')
})
assert(hits > 0, 'ember comes for the killer'); assert(late.size > 0, 'members sent out later too')

quiet('ember'); due('tide', clock); run(room, 0.3)
const archer = living(room, 'tide').find(n => n.creature === 'tide-archer')
put(a, -4, 0); put(b, 0, 0); place(archer, 0, 2); db.npc.key.update({...db.npc.key.find(archer.key), health:1})
api.shootIntent(b, {sequence:me(b).actionSeq + 1, ax:0, ay:-196, az:981}); run(room, 1, () => {}, false)
assert.equal(db.npc.key.find(archer.key).health, 0, 'the arrow lands')
assert.deepEqual(grudges(), ['ember>' + keyOf(a), 'tide>' + keyOf(b)], 'tide turns on the archer alone')

quiet('tide'); db.grudge.key.delete([...db.grudge.iter()].find(g => g.faction === 'ember').key); due('ember', clock)
let most = 0
run(room, ember.every * 4, () => { most = Math.max(most, living(room, 'ember').length); assert(units(room, 'ember').length <= ember.cap) })
assert.equal(most, ember.cap, 'an unopposed camp fills up to its cap and no further')
console.log('PASS rival camps on every seed: they fight each other and leave a bystander alone; a killing blow turns only that camp on only that player, later waves too; an idle camp stops at ' + ember.cap)
if (process.env.VERBOSE) console.log(notes.join('\n'))
