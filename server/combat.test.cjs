// node server/combat.test.cjs ENGINE_CHECKOUT
// The pinned engine's real reducers over in-memory tables (its
// network/world/test-module.cjs), with this game's rules, world pack and tile
// catalog, for the melee wiring the client uses: a press (windUp) and a
// release (releaseAttack) that land the front-arc sweep through sweepHit once
// the wind-up has run on the room's attack clock, the Bash control (shield bash while blocking, a kick
// otherwise) and this game's reaction odds. The checkout needs
// network/world/node_modules (ci/engine.sh).
'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const engine = path.resolve(process.argv[2] || '')
const world = path.join(engine, 'network/world')
assert(fs.existsSync(path.join(world, 'test-module.cjs')), 'usage: node server/combat.test.cjs ENGINE_CHECKOUT')
const game = path.join(__dirname, '..')
const lock = JSON.parse(fs.readFileSync(path.join(game, 'staging/static-void-package.lock.json'), 'utf8'))
const ts = require(path.join(world, 'node_modules/typescript'))

const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pn-combat-'))
require(path.join(world, 'stage.cjs')).stage(out, {rules:path.join(game, lock.rules),
  world:path.join(game, lock.world), catalog:path.join(game, lock.tiles)})
const program = ts.createProgram(['survey', 'walk', 'items', 'arrow', 'spawns', 'impact', 'sweep', 'rules'].map(f => out + '/src/' + f + '.ts'),
  {strict:true, skipLibCheck:true, target:ts.ScriptTarget.ES2020, module:ts.ModuleKind.CommonJS, outDir:out + '/check'})
const errors = ts.getPreEmitDiagnostics(program)
assert.equal(errors.length, 0, ts.formatDiagnostics(errors, {getCanonicalFileName:f => f, getCurrentDirectory:() => out, getNewLine:() => '\n'}))
program.emit()

const {api, client, timer, db, rules, rolls} = require(path.join(world, 'test-module.cjs'))(out)
assert.equal(rules.kitsOnly, true, 'server/rules.ts turns kitsOnly on')
assert.equal(typeof rules.sweepHit, 'function', 'server/rules.ts exports sweepHit, so the client swings')
// What the engine hands this game's reaction odds, hit by hit.
const seen = []
const odds = rules.reactionOdds
rules.reactionOdds = hit => { seen.push({...hit}); return odds(hit) }

const id = name => ({name, isEqual(o) { return o === this }, toHexString() { return 'c0ffee' + name }})
const A = id('A')
const a = client(A)
const me = () => db.player.identity.find(A)
const creature = () => db.entity.roomId.find('alpha')
const stance = () => db.stance.identity.find(A)
const swingRow = () => db.swing.identity.find(A)
let fresh
const hit = () => db.hitState.key.find('creature:alpha')
let clock = 0n
const tick = (micros = 2_000_000n) => { clock += micros; a.timestamp.microsSinceUnixEpoch = clock }
function goTo(x, z) {
  // Toward the target, stepping round whatever stands in the way (the creature
  // can block the straight line), never straight back to the cell just left.
  let last
  for (let i = 0; i < 200 && (me().x !== x || me().z !== z); i++) {
    tick(100_000n)
    const dx = Math.sign(x - me().x), dz = Math.sign(z - me().z)
    const toward = [[dx, 0], [0, dz]].filter(([mx, mz]) => mx || mz)
    const round = [[0, 1], [0, -1], [1, 0], [-1, 0]].filter(m => !toward.some(t => t[0] === m[0] && t[1] === m[1]))
    const from = me().x + ',' + me().z
    for (const [mx, mz] of [...toward, ...round]) {
      if (last === (me().x + mx) + ',' + (me().z + mz)) continue
      try { api.moveIntent(a, {dx:mx, dy:mz}); break } catch (e) { if (!/Blocked/.test(e.message)) throw e }
    }
    last = from
  }
  assert.deepEqual([me().x, me().z], [x, z], 'walked to ' + x + ',' + z)
}
// A fresh, unhurt creature with no reaction running, and the player just west of it.
function face() {
  db.entity.roomId.update({...creature(), health:3})
  if (hit()) db.hitState.key.delete('creature:alpha')
  // Nor a counter armed or winding up from the last exchange, and the player
  // as unhurt as they joined.
  if (db.reaction.roomId.find('alpha')) db.reaction.roomId.delete('alpha')
  if (db.attack.key.find('creature:alpha')) db.attack.key.delete('creature:alpha')
  if (db.hitState.key.find('player:' + A.toHexString())) db.hitState.key.delete('player:' + A.toHexString())
  if (fresh !== undefined) db.player.identity.update({...me(), health:fresh})
  goTo(creature().x - 1, creature().z)
}
// The room's attack clock, run in 50 ms ticks for a while (a released swing
// lands once its wind-up has run).
function land(micros = 400_000n) {
  for (let t = 0n; t < micros; t += 50_000n) {
    tick(50_000n)
    const row = db.attackClock.roomId.find('alpha')
    if (row) api.attackTurn(timer(clock), {clock:row})
  }
}
// Facing east, at the creature. strafe: -1 left (A), 1 right (D). A click:
// mouse down winds up, mouse up commits the swing, which lands after the
// wind-up (server/rules.ts sweep.windupMicros).
const east = {ax:1_000_000, az:0}
function swing(strafe = 0, facing = east) {
  tick()
  const before = me().actionSeq
  api.windUp(a, {sequence:before + 1, ...facing, strafe})
  assert.equal(me().actionSeq, before + 1, 'the press used its sequence')
  api.releaseAttack(a, {...facing, strafe})
  land()
  return swingRow()
}
function bash() {
  tick()
  api.bashIntent(a, {sequence:me().actionSeq + 1, ...east})
}
const groundItem = def => [...db.item.iter()].find(i => i.def === def && i.owner === '')
let stowed = 0
function arm(def, slot = 'kit0.mainHand') {
  const back = {x:me().x, z:me().z}
  const holding = [...db.item.iter()].find(i => i.slot === slot && i.owner !== '')
  if (holding) api.moveItem(a, {itemId:holding.id, to:'pack:' + stowed++})
  const it = groundItem(def)
  assert(it, 'a ' + def + ' lies on the ground')
  goTo(it.x, it.z)
  api.pickUp(a, {itemId:it.id})
  api.moveItem(a, {itemId:it.id, to:slot})
  assert.equal(db.item.id.find(it.id).slot, slot, def + ' in ' + slot)
  goTo(back.x, back.z)
}

api.joinRoom(a, {roomId:'alpha', intent:'host'})
fresh = me().health

// Empty hands swing nothing.
face()
const s0 = swing()
assert(!s0 || s0.hits === 0, 'empty hands hit nothing')
assert.equal(creature().health, 3)

// The ground sword in kit 1, holstered: still nothing. Drawn: it hits, and
// swings alternate right to left, then left to right.
arm('sword')
face()
swing()
assert.equal(creature().health, 3, 'a holstered sword hits nothing')
api.setDrawn(a, {drawn:true})
assert.equal(stance().drawn, true)
face()
const first = swing()
assert.equal(first.hits, 1, 'the drawn sword hits the creature')
assert.equal(first.weapon, 'sword')
assert.equal(creature().health, 2, 'for one point')
// The wound arms the creature's counter, which it telegraphs on the shared
// rig before it lands (server/rules.ts counterWindupMicros): a wind-up row
// replicated ahead of the strike, never a damage event first.
const tell = db.attack.key.find('creature:alpha')
assert(tell, 'the creature winds up its counter')
assert.equal(tell.phase, 'windup')
assert.equal(tell.target, 'creature')
assert.equal(tell.windup, 600_000n, 'for 0.6 s')
const unhurt = me().health
land(100_000n)
assert.equal(me().health, unhurt, 'no damage while it winds up')
land(400_000n)
assert.equal(db.attack.key.find('creature:alpha').phase, 'strike', 'then it strikes')
assert.equal(me().health, unhurt - 1, 'and the strike lands')
face()
const second = swing()
assert.notEqual(second.side, first.side, 'swings alternate sides')
assert.deepEqual([first.side, second.side].sort(), ['lr', 'rl'])
// Strafing picks the side: left forces right to left, right forces left to right.
face()
assert.equal(swing(-1).side, 'rl', 'strafing left swings right to left')
assert.equal(swing(-1).side, 'rl', 'every time')
assert.equal(swing(1).side, 'lr', 'strafing right swings left to right')
assert.equal(seen.at(-1).impact, 0, 'a sword carries no Impact')
const swordArc = first.arc
// Turned away from the creature, the swing misses.
face()
swing(0, {ax:-1_000_000, az:0})
assert.equal(swingRow().hits, 0, 'a swing behind misses')
assert.equal(creature().health, 3)

// The battle axe (Cleave 2) sweeps a wider arc; the hand axe doesn't.
arm('battleaxe'); face()
const axe = swing()
assert.equal(axe.hits, 1)
assert.equal(axe.weapon, 'battleaxe', 'the swing names the battle axe')
assert(axe.arc > swordArc, `the battle axe arc (${axe.arc}) is wider than the sword's (${swordArc})`)
arm('handaxe'); face()
assert.equal(swing().arc, swordArc, 'the hand axe pierces but sweeps the sword\'s arc')

// The mace carries Impact 1 into the reaction odds, for the same damage.
arm('mace'); face()
const mace = swing()
assert.equal(mace.hits, 1)
assert.equal(mace.weapon, 'mace', 'the swing names the mace')
assert.equal(seen.at(-1).impact, 1, 'a mace hit carries Impact 1')
assert.equal(seen.at(-1).damage, 1, 'and the same one point of damage')

// The swing row keeps the weapon that swung after the kit changes: the
// client reports this confirmed weapon, not whatever is drawn when it arrives.
const sent = swing()
assert.equal(sent.weapon, 'mace')
arm('katana')
assert.equal(swingRow().weapon, 'mace', 'a kit change after the swing leaves its weapon as it was')
assert.equal(swingRow().seq, sent.seq)
face()
assert.equal(swing().weapon, 'katana', 'the next swing names the katana')

// The Bash control. A shield in kit 1's off hand: right mouse raises it, and
// B is a shield bash (no shove). A roll of 0 lands the worst reaction.
arm('sword'); arm('shield', 'kit0.offHand')
api.setBlocking(a, {blocking:true})
assert.equal(stance().blocking, true, 'the drawn shield blocks')
face()
const bashFrom = {x:creature().x, z:creature().z}
rolls.push(0)
bash()
assert.equal(seen.at(-1).cause, 'bash')
assert.equal(seen.at(-1).weapon, 'shield')
assert.equal(seen.at(-1).damage, 0, 'a bash does no damage')
assert.equal(hit().cause, 'bash')
assert.notEqual(hit().state, 'normal', 'the shield bash rolled a reaction')
assert.deepEqual([creature().x, creature().z], [bashFrom.x, bashFrom.z], 'a shield bash shoves nothing')
assert.equal(creature().health, 3)

// Shield down, the same B is a grounded kick: Impact 2, and it shoves the
// creature back even when it rolls nothing.
api.setBlocking(a, {blocking:false})
face()
const kickFrom = {x:creature().x, z:creature().z}
bash()
assert.equal(seen.at(-1).cause, 'kick')
assert.equal(seen.at(-1).impact, 2, 'a kick carries Impact 2')
assert.equal(hit().cause, 'kick')
assert.deepEqual([creature().x, creature().z], [kickFrom.x + 1, kickFrom.z], 'the kick shoved the creature one cell east')

// Holding readies the swing without striking, however long; letting go swings
// once. A press during the recovery waits: it winds up as the recovery ends
// and still swings only when let go. Cancelling (the window lost focus or
// pointer lock) drops a readied swing unswung.
const mine = () => db.attack.key.find('player:' + A.toHexString())
const press = () => api.windUp(a, {sequence:me().actionSeq + 1, ...east, strafe:0})
const letGo = () => api.releaseAttack(a, {...east, strafe:0})
face(); tick()
const held = swingRow().seq
press()
land(1_500_000n)
assert.equal(swingRow().seq, held, 'holding never strikes')
assert.equal(mine().phase, 'windup', 'the wind-up stays readied')
letGo()
land(100_000n)
assert.equal(swingRow().seq, held + 1, 'letting go swings once')
press()
assert(mine().delay > 0n, 'a press in the recovery waits for it to end')
land(800_000n)
assert.equal(mine().phase, 'windup', 'then winds up')
assert.equal(swingRow().seq, held + 1, 'without swinging while still held')
face()
letGo()
land(400_000n)
assert.equal(swingRow().seq, held + 2, 'then swings once on release')
land(1_500_000n)
assert.equal(swingRow().seq, held + 2, 'with no repeat')
face(); tick()
press()
api.cancelAttack(a, {})
land(1_500_000n)
letGo()
land(400_000n)
assert.equal(swingRow().seq, held + 2, 'a cancelled wind-up never swings, even let go afterwards')

// Holstering lowers the shield and ends the swing.
api.setBlocking(a, {blocking:true})
api.setDrawn(a, {drawn:false})
assert.equal(stance().blocking, false, 'holstering lowers the shield')
face()
swing()
assert.equal(creature().health, 3, 'a holstered kit swings nothing')

console.log('PASS combat: empty or holstered hands swing nothing; a drawn sword hits once, alternates sides and ' +
  'follows strafing; behind misses; the battle axe sweeps wider; the mace carries Impact 1; each swing names the weapon that swung, even after a kit change; B is a shield bash ' +
  'while blocking and a shoving kick otherwise; the creature telegraphs its counter before it lands; holding readies ' +
  'without striking, release swings once, a press in the recovery winds up after it and waits for release, a cancel ' +
  'drops it; holstering lowers the shield')
