// node server/sprint.test.cjs ENGINE_CHECKOUT
// The pinned engine's real reducers over in-memory tables (its
// network/world/test-module.cjs), with this game's rules, world pack and tile
// catalog, for the sprint John asked for (sprint and skills in rules.ts): held,
// it builds up from 1.5 to 3 times the walking speed in 4 seconds, a turn takes
// speed off as his formula has it, and letting go walks at once and starts the
// next one over. No NPC has any of a player's skills. While it lasts and until its recovery
// is over a sword, a bow, a kick and a raised shield are refused and none of
// them starts later; then each works again, as the weapon always did. The
// engine's own sprint.test.cjs covers NPCs, stairs, climbing and reconnecting.
// The checkout needs network/world/node_modules (ci/engine.sh).
'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const engine = path.resolve(process.argv[2] || '')
const world = path.join(engine, 'network/world')
assert(fs.existsSync(path.join(world, 'test-module.cjs')), 'usage: node server/sprint.test.cjs ENGINE_CHECKOUT')
const game = path.join(__dirname, '..')
const lock = JSON.parse(fs.readFileSync(path.join(game, 'staging/static-void-package.lock.json'), 'utf8'))
const ts = require(path.join(world, 'node_modules/typescript'))

const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pn-sprint-'))
require(path.join(world, 'stage.cjs')).stage(out, {rules:path.join(game, lock.rules),
  world:path.join(game, lock.world), catalog:path.join(game, lock.tiles)})
const program = ts.createProgram(['survey', 'walk', 'items', 'arrow', 'spawns', 'impact', 'sweep', 'rules'].map(f => out + '/src/' + f + '.ts'),
  {strict:true, skipLibCheck:true, target:ts.ScriptTarget.ES2020, module:ts.ModuleKind.CommonJS, outDir:out + '/check'})
const errors = ts.getPreEmitDiagnostics(program)
assert.equal(errors.length, 0, ts.formatDiagnostics(errors, {getCanonicalFileName:f => f, getCurrentDirectory:() => out, getNewLine:() => '\n'}))
program.emit()

const {api, client, timer, db, rules, walk} = require(path.join(world, 'test-module.cjs'))(out)
const {turnRate, recoveryMicros} = rules.sprint, {STEP, TICK_SECONDS, SPRINT} = walk
const START = 1.5, TOP = 3, SECONDS = 4
assert.deepEqual([...api.sprintRulesView({db})].map(r => [r.speed, r.recovery]), [[START * walk.SPEED, recoveryMicros]], 'every client is told where it starts and the recovery')
assert.deepEqual([...api.sprintSkillsView({db})].map(({sprint, acceleration, juke, turnRate}) => ({sprint, acceleration, juke, turnRate})),
  [{sprint:rules.skills.sprint, acceleration:0, juke:0, turnRate}], 'and a player\'s skills and what a turn costs')

// The players' sprint is theirs alone: nobody in the world pack has any, and only the Rogues have a skill at all.
const pack = JSON.parse(fs.readFileSync(path.join(game, lock.world), 'utf8'))
const units = pack.towns.towns.flatMap(t => [...t.units, ...t.called ?? []])
assert(units.length && units.every(u => !u.skills?.sprint && (!u.skills || u.creature.endsWith('-rogue'))), 'no NPC sprints')

const p = client({name:'A', isEqual(o) { return o === this }, toHexString() { return 'c0ffeeA' }})
const me = () => db.player.identity.find(p.sender), attack = () => db.attack.key.find('player:c0ffeeA')
// When this player may act again: a kick sets it.
const lease = () => db.explorer.identity.find(p.sender).readyAt
const shots = () => [...db.projectile.iter()].length
let clock = 0n, sequence = 0
const later = micros => { clock += micros; p.timestamp.microsSinceUnixEpoch = clock }
const where = () => db.motion.identity.find(p.sender)
// One 50 ms tick of input, as the client sends it. Turns back and forth, so
// the open ground at the start is enough.
let along = 1000
function step(act) {
  later(walk.TICK_MICROS)
  const from = where()?.x ?? me().x
  api.stepIntent(p, {sequence:++sequence, mx:along, mz:0, act})
  const gone = Math.abs(where().x - from)
  along = -along
  return gone
}
const turn = () => {
  const row = db.attackClock.roomId.find('alpha')
  if (row) api.attackTurn(timer(clock), {clock:row})
  const flying = db.shotClock.roomId.find('alpha')
  if (flying) api.shotTurn(timer(clock), {clock:flying})
}
// Whatever was asked for has had time to happen.
const settle = () => { for (let i = 0; i < 20; i++) { later(50_000n); turn() } }
function kit(def, slot) {
  const it = [...db.item.iter()].find(i => i.def === def && i.owner === '')
  assert(it, 'a ' + def + ' lies on the ground')
  db.item.id.update({...it, owner:'c0ffeeA', slot, x:0, z:0})
}
const face = {ax:0, az:1_000_000}
const next = () => me().actionSeq + 1
const tries = {
  sword: () => api.windUp(p, {sequence:next(), ...face, strafe:0}),
  bow: () => api.shootIntent(p, {sequence:next(), ax:0, ay:600, az:800}),
  kick: () => api.bashIntent(p, {sequence:next(), ...face}),
}
const near = (a, b) => Math.abs(a - b) < 1 / 512

api.joinRoom(p, {roomId:'alpha', intent:'host'})
later(5_000_000n)
kit('sword', 'kit0.mainHand'); kit('shield', 'kit0.offHand'); kit('bow', 'kit1.mainHand')
api.setKit(p, {kit:1}); later(3_000_000n); api.setKit(p, {kit:0}); later(3_000_000n)

const walked = step(0), ran = step(walk.SPRINT)
assert(near(walked, walk.STEP), 'walking is as fast as ever: ' + walked)
assert(near(ran, START * STEP), 'a sprint starts at half as fast again: ' + ran)
assert(near(step(0), walk.STEP), 'letting go walks from the next tick')

// Straight on, or turned by so many degrees, from the same open spot each tick.
const home = {...where()}
let way = 0
function pace(degrees = 0, act = SPRINT) {
  way += degrees
  later(walk.TICK_MICROS)
  db.motion.identity.update({...where(), x:home.x, z:home.z})
  const from = where(), a = way * Math.PI / 180
  api.stepIntent(p, {sequence:++sequence, mx:Math.round(1000 * Math.cos(a)), mz:Math.round(1000 * Math.sin(a)), act})
  return Math.hypot(where().x - from.x, where().z - from.z) / STEP
}
const about = (a, b) => Math.abs(a - b) < .02
const ticks = Math.round(SECONDS / TICK_SECONDS)
// Long enough to be back at full speed from the slowest a turn leaves.
const full = () => { for (let i = 0; i < ticks; i++) pace(); assert(about(pace(), TOP), 'back at full speed') }
assert(about(pace(), START), 'it starts at 1.5')
for (let i = 1; i <= ticks; i++) { const now = pace(), want = START + (TOP - START) * i / ticks; assert(about(now, want), `tick ${i}: ${now}, not ${want}`) }
assert(about(pace(), TOP), 'and stays at 3 times the walk')
const gain = (TOP - START) / ticks, cost = degrees => degrees / (turnRate * TICK_SECONDS)
// What John asked for after trying it: half a walk for 45 degrees, one for 90
// and two for turning right round, less the tick's own build-up, and never
// slower than it started.
for (const [degrees, off] of [[45, .5], [90, 1], [180, 2]]) {
  assert(near(cost(degrees), off), `${degrees} degrees cost ${cost(degrees)}, not ${off}`)
  const slowed = pace(degrees)
  assert(about(slowed, Math.max(START, TOP + gain - off)), `${degrees} degrees in a tick leave ${slowed}`)
  assert(about(pace(), slowed + gain), 'and it builds up again')
  full()
}
// The same corner over half a second costs as much, less what it builds up.
for (let i = 0; i < 9; i++) pace(9)
assert(about(pace(9), TOP + 10 * gain - 1), 'a corner costs the same a little at a time')
full()
// Steering gently costs a full sprint nothing: 30 degrees a second, for a second.
for (let i = 0; i < 20; i++) { const now = pace(1.5); assert(about(now, TOP), `steering gently: ${now}`) }
for (let i = 0; i < 40; i++) { const now = pace(180); assert(about(now, START), `turning right round every tick keeps it where it started: ${now}`) }
full()
assert(about(pace(0, 0), 1), 'letting go walks')
assert(about(pace(), START), 'and the next sprint starts over')
pace(0, 0)
db.motion.identity.update({...where(), x:home.x, z:home.z})

for (const weapon of ['sword', 'bow', 'kick']) {
  // The last weapon's arrow comes down first.
  for (let i = 0; i < 200 && shots(); i++) { later(50_000n); turn() }
  later(3_000_000n)
  api.setKit(p, {kit:weapon === 'bow' ? 1 : 0})
  const ask = tries[weapon], flying = shots(), swings = db.swing.identity.find(p.sender)?.seq
  const before = lease()
  const nothing = when => {
    assert.equal(lease(), before, weapon + ' ' + when)
    assert.equal(shots(), flying, weapon + ' ' + when)
    assert.notEqual(attack()?.phase, 'release', weapon + ' ' + when)
  }
  for (let i = 0; i < 4; i++) { step(walk.SPRINT); ask(); nothing('while sprinting') }
  if (weapon === 'sword') {
    api.setGuard(p, {blocking:true, ...face})
    assert(!db.stance.identity.find(p.sender).blocking, 'no guard while sprinting')
  }
  const ends = clock + recoveryMicros
  step(0); ask(); nothing('just after')
  later(ends - 1n - clock); ask(); nothing('a moment before the recovery ends')
  settle(); nothing('later by itself')
  // And from the end of a sprint exactly: it works.
  step(walk.SPRINT); later(recoveryMicros)
  const was = shots()
  ask()
  if (weapon === 'kick') assert(lease() > clock, 'the kick starts once the recovery is over')
  if (weapon === 'bow') assert.equal(shots(), was + 1, 'the arrow flies')
  if (weapon === 'sword') {
    assert.equal(attack().phase, 'release', 'the sword winds up')
    settle()
    assert.notEqual(db.swing.identity.find(p.sender)?.seq, swings, 'and swings')
    // A wind-up is dropped by starting to sprint, and the shield comes down.
    later(3_000_000n)
    api.setGuard(p, {blocking:true, ...face})
    assert(db.stance.identity.find(p.sender).blocking, 'the shield is up')
    const landed = db.swing.identity.find(p.sender).seq
    ask()
    assert.equal(attack().phase, 'release')
    step(walk.SPRINT)
    assert(!db.stance.identity.find(p.sender).blocking, 'sprinting lowers the shield')
    settle()
    assert.equal(db.swing.identity.find(p.sender).seq, landed, 'sprinting drops the wind-up')
  }
}

console.log(`PASS sprint: ${START * walk.SPEED} cells a second building up to ${TOP * walk.SPEED} in ${SECONDS} s against ${walk.SPEED} walking, a turn costing ${cost(45)} of a walk for 45 degrees, ${cost(90)} for 90 and ${cost(180)} for 180, never under ${START}, and gentle steering nothing; sword, bow, kick and shield refused during it and for ${Number(recoveryMicros) / 1e6} s after, none starting later, each working once it is over; a wind-up is dropped and the shield lowered as it starts`)
