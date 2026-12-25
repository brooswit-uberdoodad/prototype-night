// node server/combat.test.cjs ENGINE_CHECKOUT
// The pinned engine's real reducers over in-memory tables (its
// network/world/test-module.cjs), with this game's rules, world pack and tile
// catalog, for the melee wiring the client uses: one press (windUp) that lands
// the strike's crescent through sweepHit once the drawn weapon's own wind-up has
// run on the room's attack clock, held repeats and letting go (cancelAttack),
// the Bash control (shield bash while blocking, a kick otherwise) and this
// game's reaction odds. The checkout needs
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
    const hands = db.gearClock.roomId.find('alpha')
    if (hands) api.gearTurn(timer(clock), {clock:hands})
    // The strike's crescent flies on the room's shot clock and hits what it
    // reaches (Static Void sweep.ts).
    const shots = db.shotClock.roomId.find('alpha')
    if (shots) api.shotTurn(timer(clock), {clock:shots})
  }
}
// A crescent still in flight when the wind-up's ticks run out (the slowest
// wind-ups strike on the last of them) flies on until it stops, on the shot
// clock alone.
const flying = () => [...db.crescent.iter()].some(c => db.projectile.id.find(c.id)?.stopped === 0n)
function fly() {
  for (let i = 0; i < 20 && flying(); i++) {
    tick(50_000n)
    const shots = db.shotClock.roomId.find('alpha')
    if (shots) api.shotTurn(timer(clock), {clock:shots})
  }
  assert(!flying(), 'the crescent stops')
}
// Until what was just drawn, stowed or swapped is in hand (server/rules.ts
// hold): no attack starts and no shield goes up before that.
function ready() {
  for (let i = 0; i < 40 && db.gearClock.roomId.find('alpha'); i++) land(50_000n)
  assert(!db.gearClock.roomId.find('alpha'), 'the hands are free again')
}
// Facing east, at the creature. strafe: -1 left (A), 1 right (D), which no
// longer picks a side. A click: the press commits one attack, which lands by
// itself after the drawn weapon's wind-up (server/rules.ts items[].swing);
// the release that follows changes nothing.
const east = {ax:1_000_000, az:0}, west = {ax:-1_000_000, az:0}
function swing(strafe = 0, facing = east) {
  tick()
  const before = me().actionSeq
  api.windUp(a, {sequence:before + 1, ...facing, strafe})
  assert.equal(me().actionSeq, before + 1, 'the press used its sequence')
  api.releaseAttack(a, {...facing, strafe})
  land()
  fly()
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

// Players come in at a town, and the room's weapons lie there. This one goes to
// the creature by the tower, and all that lies there with them, laid out alike.
api.joinRoom(a, {roomId:'alpha', intent:'host'})
const {x:townX, z:townZ} = me()
api.leave(a)
db.lastTile.identity.update({...db.lastTile.identity.find(A), x:0, z:0, feet:0, feetSeed:0n})
for (const it of [...db.item.iter()].filter(i => !i.owner)) db.item.id.update({...it, x:it.x - townX, z:it.z - townZ})
api.joinRoom(a, {roomId:'alpha', intent:'resume'})
assert.deepEqual([me().x, me().z], [0, 0], 'by the tower')
fresh = me().health

// Empty hands punch, right and left in turn, for a point each.
face()
const punch = swing()
assert.deepEqual([punch.weapon, punch.side, punch.hits], ['fists', 'rl', 1], 'empty hands punch the creature')
assert.equal(creature().health, 2, 'for one point')
face()
assert.deepEqual([swing().weapon, swingRow().side], ['fists', 'lr'], 'then the other fist')

// Leave kit 2 selected and empty while equipping the sword in kit 1.
// Selecting kit 1 makes the sword active without any separate draw action.
api.setKit(a, {kit:1}); ready()
arm('sword')
face()
assert.equal(swing().weapon, 'fists', 'with the empty kit selected it is a punch')
api.setKit(a, {kit:0}); ready()
assert.equal(stance().activeKit, 0)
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
assert.deepEqual([first.side, second.side], ['rl','rl'], 'both swings cut right to left')
// Movement never picks the side: cuts stay right to left while strafing left,
// right or switching between them.
face()
const strafed = [-1, -1, 1, 1, -1, 0, 1].map(strafe => swing(strafe, west).side)
for (const side of strafed) assert.equal(side, 'rl', 'fixed cut while strafing')
face()
swing()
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
// B is a shield bash: Impact 1 and no damage, so a flinch on the spot whatever is rolled.
arm('sword'); arm('shield', 'kit0.offHand')
api.setBlocking(a, {blocking:true})
assert.equal(stance().blocking, false, 'not before the shield is in hand')
ready()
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
assert.equal(hit().state, 'flinch', 'the shield bash makes it flinch')
assert.deepEqual([creature().x, creature().z], [bashFrom.x, bashFrom.z], 'a shield bash shoves nothing')
assert.equal(creature().health, 3)

// Shield down, the same B is a grounded kick: Impact 2, so a stagger, which
// throws the creature a cell back.
api.setBlocking(a, {blocking:false})
face()
const kickFrom = {x:creature().x, z:creature().z}
bash()
assert.equal(seen.at(-1).cause, 'kick')
assert.equal(seen.at(-1).impact, 2, 'a kick carries Impact 2')
assert.equal(hit().cause, 'kick')
assert.equal(hit().state, 'stagger', 'the kick staggers it')
assert.deepEqual([creature().x, creature().z], [kickFrom.x + 1, kickFrom.z], 'and throws it one cell east')

// Back into kit 1's main hand: a weapon already carried, else one off the ground.
function wield(def) {
  const owned = [...db.item.iter()].find(i => i.def === def && i.owner !== '' && i.slot !== 'kit0.mainHand')
  if (!owned) { if (![...db.item.iter()].some(i => i.def === def && i.slot === 'kit0.mainHand')) arm(def); return }
  const holding = [...db.item.iter()].find(i => i.slot === 'kit0.mainHand' && i.owner !== '')
  if (holding) api.moveItem(a, {itemId:holding.id, to:'pack:' + stowed++})
  api.moveItem(a, {itemId:owned.id, to:'kit0.mainHand'})
}

// One press, then holding, with the engine's own clock and this game's sword
// timing (wind-up 200 ms, cut 20 ms, recovery 330 ms). Facing away from the
// creature, so no counter or reaction interrupts the timeline.
const mine = () => db.attack.key.find('player:' + A.toHexString())
const press = (strafe = 0) => api.windUp(a, {sequence:me().actionSeq + 1, ...west, strafe})
const letGo = () => { api.cancelAttack(a, {}); api.releaseAttack(a, {...west, strafe:0}) }
const sword = rules.items.sword.swing, axeTiming = rules.items.battleaxe.swing
const cycle = t => t.windupMicros + t.activeMicros + t.recoveryMicros
// The client's held loop (Static Void's StaticVoidMeleeHold): a new press as
// each strike lands, which the server holds to begin the moment the recovery
// allows. Returns when each strike landed (clock micros) and its side.
function hold(micros, strafes = [0]) {
  const strikes = [], sides = [], weapons = []
  let seq = swingRow().seq, n = 0
  press(strafes[n++ % strafes.length])
  for (let t = 0n; t < micros; t += 10_000n) {
    tick(10_000n)
    const row = db.attackClock.roomId.find('alpha')
    if (row) api.attackTurn(timer(clock), {clock:row})
    if (swingRow().seq !== seq) {
      seq = swingRow().seq; strikes.push(clock); sides.push(swingRow().side); weapons.push(swingRow().weapon)
      press(strafes[n++ % strafes.length])
    }
  }
  return {strikes, sides, weapons}
}
const near = (got, want, what) => assert(got >= want - 10_000n && got <= want + 10_000n, `${what}: ${got} micros, not ${want}`)

// A tap: released at once, it still winds up and lands once, one wind-up later.
wield('sword'); face(); tick()
const tapSeq = swingRow().seq, pressedAt = clock
press(); api.releaseAttack(a, {...west, strafe:0})
assert.equal(mine().side, 'rl', 'the wind-up telegraphs the fixed cut direction')
land(150_000n)
assert.equal(swingRow().seq, tapSeq, 'no strike before the wind-up has run')
land(100_000n)
assert.equal(swingRow().seq, tapSeq + 1, 'tap once: the strike lands by itself after the wind-up')
near(clock - pressedAt, 250_000n, 'tap once: landed by the next 50 ms tick after 200 ms')
land(2_000_000n)
assert.equal(swingRow().seq, tapSeq + 1, 'tap once: exactly one attack')

// Held: back-to-back attacks one wind-up + cut + recovery apart (550 ms),
// with no extra click and never more than one press waiting.
tick()
const held = hold(2_060_000n)
assert.equal(held.strikes.length, 4, `held repeat: four strikes in 2.06 s (got ${held.strikes.length})`)
for (let i = 1; i < held.strikes.length; i++) near(held.strikes[i] - held.strikes[i - 1], cycle(sword), 'held repeat spacing')
for (const side of held.sides) assert.equal(side, 'rl', 'held repeats keep the cut direction')
assert(mine().phase === 'release' && mine().startsAt > clock, 'the next repeat waits out the recovery, nothing piled up behind it')
// Letting go in the recovery drops the waiting repeat: nothing more swings.
const stoppedAt = swingRow().seq
letGo()
land(1_500_000n)
assert.equal(swingRow().seq, stoppedAt, 'release stops: the repeat that had not begun never swings')

// Letting go during a wind-up: that committed attack completes, nothing after.
tick()
const committed = swingRow().seq
press(); land(100_000n)
letGo()
land(1_500_000n)
assert.equal(swingRow().seq, committed + 1, 'release mid wind-up: the committed attack lands, and only it')

// Holding while strafing left, right and back again: the cut direction stays fixed.
tick()
const strafing = hold(2_500_000n, [-1, 1, 1, -1, -1, 1])
letGo(); land(1_500_000n)
assert(strafing.sides.length >= 4, 'held while strafing: still repeats')
for (const side of strafing.sides) assert.equal(side, 'rl', 'held while strafing: fixed cut')

// The battle axe winds up and recovers longer: 1.02 s between held cuts.
const shield = [...db.item.iter()].find(i => i.slot === 'kit0.offHand' && i.owner !== '')
if (shield) api.moveItem(a, {itemId:shield.id, to:'pack:' + stowed++}) // two hands for the axe
wield('battleaxe'); face(); tick()
const axeHeld = hold(2_500_000n)
letGo(); land(2_000_000n)
assert(axeHeld.strikes.length >= 2, 'the battle axe repeats too')
near(axeHeld.strikes[1] - axeHeld.strikes[0], cycle(axeTiming), 'battle axe spacing')
assert(cycle(axeTiming) > cycle(sword), 'two-handed attacks come slower than the sword')

// A cancel (lost focus or pointer lock) before a buffered press begins drops
// it, so recapturing the pointer never swings.
wield('sword'); face(); tick()
const before = swingRow().seq
press(); land(100_000n); press()
assert.equal(mine().phase, 'release')
land(250_000n)
assert.equal(swingRow().seq, before + 1, 'the first lands')
api.cancelAttack(a, {})
land(1_500_000n)
assert.equal(swingRow().seq, before + 1, 'recapture: the buffered press was dropped on the loss')

// Swapping to the empty kit lowers the shield and frees the hands to punch.
if (shield) api.moveItem(a, {itemId:shield.id, to:'kit0.offHand'})
ready()
api.setBlocking(a, {blocking:true})
assert.equal(stance().blocking, true, 'the shield is back up')
api.setKit(a, {kit:1})
assert.equal(stance().blocking, false, 'swapping to the empty kit lowers the shield')
face()
const stowing = swingRow().seq
api.windUp(a, {sequence:me().actionSeq + 1, ...east, strafe:0})
assert.equal(swingRow().seq, stowing, 'no punch while the sword is still being put away')
ready()
assert.equal(swing().weapon, 'fists', 'an empty kit leaves the fists')

// Held with free hands: right and left in turn, on the fists' own timing.
face(); tick()
const fists = hold(2_000_000n)
letGo(); land(1_500_000n)
assert(fists.strikes.length >= 4, `held punches repeat (got ${fists.strikes.length})`)
fists.strikes.forEach((at, i) => {
  assert.equal(fists.weapons[i], 'fists')
  if (!i) return
  near(at - fists.strikes[i - 1], cycle(rules.fists.swing), 'held punch spacing')
  assert.notEqual(fists.sides[i], fists.sides[i - 1], 'held punches change hands')
})

// A sword and a knife take turns: the main hand right to left, the off hand
// left to right, each winding up and recovering by its own numbers.
if (shield) api.moveItem(a, {itemId:shield.id, to:'pack:' + stowed++})
arm('knife', 'kit0.offHand')
api.setKit(a, {kit:0})
ready()
const knife = rules.items.knife.swing
face(); tick()
const pair = hold(2_500_000n, [-1, 1, 0])
letGo(); land(1_500_000n)
assert(pair.strikes.length >= 4, `a held pair repeats (got ${pair.strikes.length})`)
pair.strikes.forEach((at, i) => {
  assert.equal(pair.sides[i], pair.weapons[i] === 'sword' ? 'rl' : 'lr', 'each hand keeps its own side')
  if (!i) return
  assert.notEqual(pair.weapons[i], pair.weapons[i - 1], 'the hands take turns')
  const [last, next] = pair.weapons[i] === 'knife' ? [sword, knife] : [knife, sword]
  near(at - pair.strikes[i - 1], last.activeMicros + last.recoveryMicros + next.windupMicros, 'the ' + pair.weapons[i] + ' after the other hand')
})

// Another player where the creature stood: with the shield up B bashes them, with
// it down it kicks them. (Whom it spares, and walls: Static Void's kick.test.cjs.)
const b = client(id('B'))
api.joinRoom(b, {roomId:'alpha', intent:'join'})
face(); tick()
const spot = {x:creature().x, z:creature().z}, other = 'player:' + b.sender.toHexString()
db.entity.roomId.update({...creature(), health:0})
db.player.identity.update({...db.player.identity.find(b.sender), ...spot})
db.explorer.identity.update({...db.explorer.identity.find(b.sender), ...spot})
db.motion.identity.update({...db.motion.identity.find(b.sender), ...spot, y:me().y ?? db.motion.identity.find(A).y, vy:0})
api.moveItem(a, {itemId:shield.id, to:'kit0.offHand'})
ready()
for (const [blocking, cause] of [[true, 'bash'], [false, 'kick']]) {
  api.setBlocking(a, {blocking})
  assert.equal(stance().blocking, blocking)
  db.hitState.key.delete(other)
  db.motion.identity.update({...db.motion.identity.find(b.sender), ...spot})
  bash()
  assert.equal(db.hitState.key.find(other)?.cause, cause, `a ${cause} meets another player`)
  assert.equal(db.player.identity.find(b.sender).health, 3, 'and takes no health')
}

console.log('PASS combat: empty selected kits punch right and left in turn on their own timing; a sword and a knife take turns, each on its own; a drawn sword hits once and uses the fixed cut, ' +
  'also while strafing; behind misses; the battle axe sweeps wider; the mace carries Impact 1; each swing names the weapon that swung, even after a kit change; B is a shield bash ' +
  'while blocking and a shoving kick otherwise, at the creature or another player; the creature telegraphs its counter before it lands; a tap swings once after the sword\'s 200 ms wind-up; ' +
  'holding repeats 550 ms apart with no backlog and fixed cuts while strafing; letting go stops the next attack and completes a committed one; ' +
  'the battle axe repeats 1.02 s apart; a cancel drops a buffered press; swapping to the empty kit lowers the shield')
