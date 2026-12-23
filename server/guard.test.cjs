// node server/guard.test.cjs ENGINE_CHECKOUT
// The pinned engine's real reducers over in-memory tables (its
// network/world/test-module.cjs), with this game's rules, world pack and tile
// catalog, for the shield guard John asked for (meleeBlockArc in rules.ts):
// a strike from the front into a raised shield is blocked (no damage, no
// reaction, the guard stays up, one block row per strike); from behind or with
// the shield lowered it lands; a flinch, stagger or knockdown from a hit the
// shield didn't take drops the guard, which can't be raised again until the
// reaction ends; arrows are never blocked. The checkout needs
// network/world/node_modules (ci/engine.sh).
'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const engine = path.resolve(process.argv[2] || '')
const world = path.join(engine, 'network/world')
assert(fs.existsSync(path.join(world, 'test-module.cjs')), 'usage: node server/guard.test.cjs ENGINE_CHECKOUT')
const game = path.join(__dirname, '..')
const lock = JSON.parse(fs.readFileSync(path.join(game, 'staging/static-void-package.lock.json'), 'utf8'))
const ts = require(path.join(world, 'node_modules/typescript'))

const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pn-guard-'))
require(path.join(world, 'stage.cjs')).stage(out, {rules:path.join(game, lock.rules),
  world:path.join(game, lock.world), catalog:path.join(game, lock.tiles)})
const program = ts.createProgram(['survey', 'walk', 'items', 'arrow', 'spawns', 'impact', 'sweep', 'rules'].map(f => out + '/src/' + f + '.ts'),
  {strict:true, skipLibCheck:true, target:ts.ScriptTarget.ES2020, module:ts.ModuleKind.CommonJS, outDir:out + '/check'})
const errors = ts.getPreEmitDiagnostics(program)
assert.equal(errors.length, 0, ts.formatDiagnostics(errors, {getCanonicalFileName:f => f, getCurrentDirectory:() => out, getNewLine:() => '\n'}))
program.emit()

const {api, client, timer, db, rules, rolls, survey} = require(path.join(world, 'test-module.cjs'))(out)
assert.equal(rules.meleeBlockArc, 60, 'server/rules.ts turns melee blocking on')

const id = name => ({name, isEqual(o) { return o === this }, toHexString() { return 'c0ffee' + name }})
const A = id('A'), B = id('B'), C = id('C')
const a = client(A), b = client(B), c = client(C)
const me = p => db.player.identity.find(p.sender)
const creature = () => db.entity.roomId.find('alpha')
const stance = p => db.stance.identity.find(p.sender)
const blockOf = p => db.block.identity.find(p.sender)
const hitOf = p => db.hitState.key.find('player:' + p.sender.toHexString())
let clock = 0n
const later = (micros = 2_000_000n) => { clock += micros; for (const p of [a, b, c]) p.timestamp.microsSinceUnixEpoch = clock }
// Cell by cell, round what stands in the way: walls, the creature and the other players.
const go = require(path.join(world, 'fixtures/go.cjs'))
const goTo = (p, x, z) => go({api, me, tick:() => later(100_000n)}, p, x, z)
function arm(p, def, slot = 'kit0.mainHand') {
  const it = [...db.item.iter()].find(i => i.def === def && i.owner === '')
  assert(it, 'a ' + def + ' lies on the ground')
  goTo(p, it.x, it.z)
  api.pickUp(p, {itemId:it.id})
  api.moveItem(p, {itemId:it.id, to:slot})
  assert.equal(db.item.id.find(it.id).slot, slot, def + ' in ' + slot)
}
const north = {ax:0, az:1_000_000}, south = {ax:0, az:-1_000_000}, east = {ax:1_000_000, az:0}, west = {ax:-1_000_000, az:0}
const guard = (p, face, up = true) => api.setGuard(p, {blocking:up, ...face})
// A click: the press commits one attack, which lands once the drawn weapon's
// wind-up has run on the room's attack clock (50 ms ticks).
const swing = (p, face) => {
  later()
  api.windUp(p, {sequence:me(p).actionSeq + 1, ...face, strafe:0})
  for (let t = 0n; t < 400_000n; t += 50_000n) {
    later(50_000n)
    const row = db.attackClock.roomId.find('alpha')
    if (row) api.attackTurn(timer(clock), {clock:row})
    // Its crescent flies on the room's shot clock (Static Void sweep.ts).
    const shots = db.shotClock.roomId.find('alpha')
    if (shots) api.shotTurn(timer(clock), {clock:shots})
  }
  return db.swing.identity.find(p.sender)
}
const heal = p => db.player.identity.update({...me(p), health:rules.initialPlayerHealth})

// Players come in at a town, and the room's weapons lie there. These go to the
// creature by the tower, and all that lies there with the first, laid out alike.
const join = (p, intent) => {
  api.joinRoom(p, {roomId:'alpha', intent})
  const from = {x:me(p).x, z:me(p).z}
  api.leave(p)
  db.lastTile.identity.update({...db.lastTile.identity.find(p.sender), x:0, z:0, feet:0, feetSeed:0n})
  if (intent === 'host') for (const it of [...db.item.iter()].filter(i => !i.owner)) db.item.id.update({...it, x:it.x - from.x, z:it.z - from.z})
  api.joinRoom(p, {roomId:'alpha', intent:'resume'})
  assert(Math.hypot(me(p).x, me(p).z) < 6, 'by the tower')
}
join(a, 'host')
// A with a sword, B with a sword and a shield, C with a bow. Each joins once the
// one before has theirs, or somebody could be standing where it lies.
arm(a, 'sword'); api.setDrawn(a, {drawn:true})
join(b, 'join')
arm(b, 'sword'); arm(b, 'shield', 'kit0.offHand'); api.setDrawn(b, {drawn:true})
join(c, 'join')
arm(c, 'bow'); api.setDrawn(c, {drawn:true})

// Arrows are never blocked: C shoots the creature from the start while B
// guards right beside it, facing C.
const target = creature()
goTo(c, 0, 0); goTo(b, 1, 1)
guard(b, {ax:-1_000_000, az:-1_000_000})
assert.equal(stance(b).blocking, true, 'B raised the shield')
const height = (x, z) => {
  const row = db.chunk.key.find('alpha:' + Math.floor(x / survey.size) + ':' + Math.floor(z / survey.size))
  return survey.heightAt(survey.surfaceOf(row.payload), x, z)
}
const eye = height(0, 0) + 1.5, ty = height(target.x, target.z) + 0.9, l = Math.hypot(target.x, ty - eye, target.z)
const before = target.health
later(); api.shootIntent(c, {sequence:me(c).actionSeq + 1, ax:Math.round(target.x / l * 1000), ay:Math.round((ty - eye) / l * 1000), az:Math.round(target.z / l * 1000)})
for (let i = 1; i <= 30 && db.shotClock.roomId.find('alpha'); i++)
  api.shotTurn(timer(clock + BigInt(i) * 100_000n), {clock:db.shotClock.roomId.find('alpha')})
assert.equal(creature().health, before - 1, 'the arrow lands on the creature as before')
assert.equal(me(b).health, rules.initialPlayerHealth, 'and on no player')
assert.equal(blockOf(b), undefined, 'an arrow is never a block')
guard(b, south, false)
later(3_000_000n)

// B stands north of A; A faces north at B.
const bx = 0, bz = 2
goTo(b, bx, bz); goTo(a, bx, bz - 1)

// From the front into the raised shield: blocked.
guard(b, south)
rolls.push(0)
let row = swing(a, north)
assert.equal(row.hits, 1, 'the blade met the shield')
assert.equal(me(b).health, rules.initialPlayerHealth, 'a front strike into the shield deals nothing')
assert.equal(hitOf(b), undefined, 'and no reaction, even on a roll of 0')
assert.deepEqual(rolls.splice(0), [0], 'no reaction was rolled')
assert.equal(stance(b).blocking, true, 'a clean block keeps the guard')
assert.deepEqual([blockOf(b).seq, blockOf(b).by, blockOf(b).cause, blockOf(b).swing], [1, A.toHexString(), 'swing', row.seq])
row = swing(a, north)
assert.equal(blockOf(b).seq, 2, 'each strike is one block'); assert.equal(blockOf(b).swing, row.seq)

// A tab on an older build raises with the one-argument setBlocking: the
// shield goes up with no facing, so the strike lands, and it lowers again.
guard(b, south, false)
api.setBlocking(b, {blocking:true})
assert.equal(stance(b).blocking, true, 'the older call still raises the shield')
row = swing(a, north)
assert.equal(me(b).health, rules.initialPlayerHealth - 1, 'with no facing it blocks nothing')
api.setBlocking(b, {blocking:false})
assert.equal(stance(b).blocking, false, 'and the older call lowers it')
heal(b)

// From behind: it lands. Lowered: it lands.
guard(b, north)
row = swing(a, north)
assert.equal(me(b).health, rules.initialPlayerHealth - 1, 'struck from behind')
heal(b)
guard(b, south, false)
row = swing(a, north)
assert.equal(me(b).health, rules.initialPlayerHealth - 1, 'struck with the shield lowered')
assert.equal(blockOf(b).seq, 2)

// A flinch, stagger or knockdown from a hit the shield didn't take (from
// behind) drops the guard; it can't be raised again, even facing A, until the
// reaction is over. A sword hit on full health: rolls under 1/18 knock down,
// under 1/6 stagger, under 1/3 flinch.
const windows = {flinch:300_000n, stagger:600_000n, knockdown:1_500_000n}
for (const [r, state] of [[0.25, 'flinch'], [0.1, 'stagger'], [0.01, 'knockdown']]) {
  later(3_000_000n); heal(b); goTo(b, bx, bz); goTo(a, bx, bz - 1)
  guard(b, north)
  assert.equal(stance(b).blocking, true, 'guarding before the ' + state)
  rolls.push(r)
  swing(a, north)
  assert.equal(hitOf(b).state, state, 'a hit from behind rolled a ' + state)
  assert.equal(stance(b).blocking, false, 'the ' + state + ' drops the guard')
  guard(b, south)
  assert.equal(stance(b).blocking, false, 'no guard during the ' + state)
  later(windows[state] + 1n)
  guard(b, south)
  assert.equal(stance(b).blocking, true, 'the guard rises again after the ' + state)
  guard(b, south, false)
}

// As near as two can get: characters are solid, so A walks up to B until B stops
// them, and guarding is the same there. From the front into the shield is
// blocked; from behind, and with the shield lowered, it lands.
const spot = p => db.motion.identity.find(p.sender)
later(3_000_000n); heal(b); goTo(b, bx, bz); goTo(a, bx, bz - 1); guard(b, south)
const held = {x:spot(b).x, z:spot(b).z}
for (let i = 0; i < 30; i++) { later(50_000n); api.stepIntent(a, {sequence:spot(a).sequence + 1, mx:0, mz:1000, act:0}) }
const gap = spot(b).z - spot(a).z
assert(gap >= 0.6 - 1 / 64 && gap < 0.7, 'A stands right against B, in front: ' + gap)
assert.deepEqual({x:spot(b).x, z:spot(b).z}, held, 'and B is not pushed')
const blocks = blockOf(b).seq
row = swing(a, north)
assert.equal(row.hits, 1, 'touching, the blade met the shield')
assert.deepEqual([me(b).health, blockOf(b).seq, stance(b).blocking], [rules.initialPlayerHealth, blocks + 1, true], 'touching, the shield takes a strike from the front')
guard(b, north); swing(a, north)
assert.deepEqual([me(b).health, blockOf(b).seq], [rules.initialPlayerHealth - 1, blocks + 1], 'touching, a strike from behind lands')
later(3_000_000n); guard(b, south, false); swing(a, north)
assert.deepEqual([me(b).health, blockOf(b).seq], [rules.initialPlayerHealth - 2, blocks + 1], 'touching, a strike with the shield lowered lands')

console.log('PASS guard: a front strike into a raised shield deals nothing, rolls nothing and keeps the guard, one block per strike; ' +
  'from behind or lowered it lands; flinch, stagger and knockdown drop the guard and refuse it until recovery; arrows are never blocked; the one-argument setBlocking of older builds still raises and lowers, with no facing; the same standing right against each other')
