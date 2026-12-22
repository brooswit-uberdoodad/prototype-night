// node server/sprint.test.cjs ENGINE_CHECKOUT
// The pinned engine's real reducers over in-memory tables (its
// network/world/test-module.cjs), with this game's rules, world pack and tile
// catalog, for the sprint John asked for (sprint in rules.ts): holding it goes
// that fast and letting go walks at once; while it lasts and until its recovery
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
const {speed, recoveryMicros} = rules.sprint
assert.deepEqual([...api.sprintRulesView({db})].map(r => [r.speed, r.recovery]), [[speed, recoveryMicros]], 'every client is told both numbers')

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
api.setDrawn(p, {drawn:true})

const walked = step(0), ran = step(walk.SPRINT)
assert(near(walked, walk.STEP), 'walking is as fast as ever: ' + walked)
assert(near(ran, speed * walk.TICK_SECONDS), 'sprinting goes the rules\' speed: ' + ran)
assert(near(step(0), walk.STEP), 'letting go walks from the next tick')

for (const weapon of ['sword', 'bow', 'kick']) {
  // The last weapon's arrow comes down first.
  for (let i = 0; i < 200 && shots(); i++) { later(50_000n); turn() }
  later(3_000_000n)
  api.setKit(p, {kit:weapon === 'bow' ? 1 : 0}); api.setDrawn(p, {drawn:true})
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

console.log(`PASS sprint: ${speed} cells a second against ${walk.SPEED} walking; sword, bow, kick and shield refused during it and for ${Number(recoveryMicros) / 1e6} s after, none starting later, each working once it is over; a wind-up is dropped and the shield lowered as it starts`)
