// node server/crossbow.test.cjs ENGINE_CHECKOUT
// The crossbow in play, with this game's rules and world on the engine's real
// reducers: one lies on the ground of a new room, it takes both hands, is loaded
// by one click and shot by the next, slows the walk of whoever loads it and only
// then, never runs out and needs no quiver, and hits twice as hard as an arrow.
// The bow still shoots at once, with nothing loaded and nobody slowed.
'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const engine = path.resolve(process.argv[2] || '')
const world = path.join(engine, 'network/world')
assert(fs.existsSync(path.join(world, 'test-module.cjs')), 'usage: node server/crossbow.test.cjs ENGINE_CHECKOUT')
const game = path.join(__dirname, '..')
const lock = JSON.parse(fs.readFileSync(path.join(game, 'staging/static-void-package.lock.json'), 'utf8'))
const ts = require(path.join(world, 'node_modules/typescript'))

const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pn-crossbow-'))
require(path.join(world, 'stage.cjs')).stage(out, {rules:path.join(game, lock.rules),
  world:path.join(game, lock.world), catalog:path.join(game, lock.tiles)})
const program = ts.createProgram(['survey', 'walk', 'items', 'arrow', 'spawns', 'impact', 'sweep', 'rules'].map(f => out + '/src/' + f + '.ts'),
  {strict:true, skipLibCheck:true, target:ts.ScriptTarget.ES2020, module:ts.ModuleKind.CommonJS, outDir:out + '/check'})
const errors = ts.getPreEmitDiagnostics(program)
assert.equal(errors.length, 0, ts.formatDiagnostics(errors, {getCanonicalFileName:f => f, getCurrentDirectory:() => out, getNewLine:() => '\n'}))
program.emit()

const {api, client, timer, db} = require(path.join(world, 'test-module.cjs'))(out)
const rules = require(path.join(out, 'check/rules.js'))
const shotOf = equipment => rules.projectile({x:0, z:0, equipment})
const bolt = shotOf('crossbow'), arrow = shotOf('bow')
const room = 'alpha', id = {name:'A', isEqual(o) { return o === this }, toHexString() { return 'c0ffeeA' }}
const a = client(id)
let clock = 1_000_000n
const pass = micros => { clock += micros; a.timestamp.microsSinceUnixEpoch = clock }
pass(0n)
api.joinRoom(a, {roomId:room, intent:'host'})
const me = () => db.player.identity.find(id), creature = () => db.entity.roomId.find(room)
// The engine's clock for wind-ups, which marks it loaded.
const turn = () => { const row = db.attackClock.roomId.find(room); if (row) api.attackTurn(timer(clock), {clock:row}) }
const lying = [...db.item.iter()].filter(i => i.owner === '' && i.roomId === room && i.def === 'crossbow')
assert.equal(lying.length, 1, 'one crossbow lies in a new room')

// Taken up from where it lies, into both hands, with no quiver worn.
const it = lying[0]
db.item.id.update({...it, x:me().x, z:me().z})
api.pickUp(a, {itemId:it.id})
api.moveItem(a, {itemId:it.id, to:'kit0.mainHand'})
api.setDrawn(a, {drawn:true})
assert.equal(db.item.id.find(it.id).slot, 'kit0.mainHand')
const shield = db.item.insert({id:0n, roomId:room, def:'shield', owner:'', slot:'', scope:room, x:me().x, z:me().z})
api.pickUp(a, {itemId:shield.id})
try { api.moveItem(a, {itemId:shield.id, to:'kit0.offHand'}) } catch { /* refused */ }
assert.notEqual(db.item.id.find(shield.id).slot, 'kit0.offHand', 'it leaves no hand for a shield')
assert(![...db.item.iter()].some(i => i.owner !== '' && i.slot === 'ammo'), 'no quiver is worn')

const loose = (x, y) => {
  const had = new Set([...db.projectile.iter()].map(p => p.id)), l = Math.hypot(x, y)
  api.shootIntent(a, {sequence:me().actionSeq + 1, ax:Math.round(x / l * 1e6), ay:Math.round(y / l * 1e6), az:0})
  return [...db.projectile.iter()].filter(p => !had.has(p.id))
}
// How far they get in ten ticks, to and fro so they stay where they were.
const {TICK_MICROS, SPRINT} = require(path.join(out, 'check/walk.js'))
const paced = (act = 0) => {
  let far = 0
  for (let i = 0; i < 10; i++) {
    const body = db.motion.identity.find(id)
    pass(TICK_MICROS)
    api.stepIntent(a, {sequence:body.sequence + 1, mx:i % 2 ? -1000 : 1000, mz:0, act})
    far += Math.abs(db.motion.identity.find(id).x - body.x)
  }
  return far
}
const told = () => { const [row] = api.myLoading(a); return row && (row.loaded ? 'loaded' : row.loading ? 'loading' : 'empty') }
// Just drawn, it is not in hand yet (server/rules.ts hold), so nothing loads it.
assert.equal(loose(0, 1).length, 0)
assert.equal(told(), 'empty', 'no loading before it is in hand')
pass(5_000_000n)
const walked = paced()
assert(walked > 0)
assert.equal(told(), 'empty', 'it has to be loaded first')
const SHOTS = 30
for (let i = 0; i < SHOTS; i++) {
  const began = clock
  assert.equal(loose(0, 1).length, 0, `press ${2 * i + 1} loads and shoots nothing`)
  assert.equal(told(), 'loading')
  if (!i) for (const act of [0, SPRINT]) {
    const slowed = paced(act)
    assert(Math.abs(slowed / walked - bolt.loads) < 0.02, `loading, they walk at ${bolt.loads} of their speed, not ${slowed / walked}`)
  }
  pass(began + bolt.windupMicros - 1n - clock); turn()
  assert.equal(told(), 'loading', 'not a moment sooner')
  pass(1n); turn()
  assert.equal(told(), 'loaded')
  if (!i) {
    assert(Math.abs(paced() - walked) < 1 / 512, 'loaded, they walk as ever')
    pass(60_000_000n); turn()
    assert.equal(told(), 'loaded', 'and it stays loaded')
  }
  const shot = loose(0, 1)
  assert.equal(shot.length, 1, `press ${2 * i + 2} shoots one bolt`)
  assert.equal(shot[0].kind, arrow.kind ?? 'arrow', 'it is drawn as an arrow')
  assert.equal(told(), 'empty')
  pass(bolt.cooldownMicros - 1n)
  assert.equal(loose(0, 1).length, 0)
  assert.equal(told(), 'empty', 'its cooldown runs')
  pass(1n)
}

// One bolt into the creature, six cells off.
db.entity.roomId.update({...creature(), x:me().x + 6, z:me().z, health:3})
for (const p of [...db.projectile.iter()]) db.projectile.id.delete(p.id)
pass(5_000_000n)
loose(6, -0.55)
pass(bolt.windupMicros); turn()
assert.equal(told(), 'loaded')
assert.equal(loose(6, -0.55).length, 1)
for (let i = 0; i < 20; i++) {
  pass(50_000n)
  const row = db.shotClock.roomId.find(room)
  if (row) api.shotTurn(timer(clock), {clock:row})
}
assert.equal(3 - creature().health, bolt.damage, 'the bolt does its damage')
assert.equal(bolt.damage, 2 * arrow.damage, 'twice an arrow\'s')

// A bow from the ground, in the other kit: nothing to load, and nobody slowed.
const other = [...db.item.iter()].find(i => i.owner === '' && i.roomId === room && i.def === 'bow')
db.item.id.update({...other, x:me().x, z:me().z})
api.pickUp(a, {itemId:other.id})
api.moveItem(a, {itemId:other.id, to:'kit1.mainHand'})
api.setKit(a, {kit:1})
api.setDrawn(a, {drawn:true})
pass(5_000_000n)
assert.equal(told(), undefined, 'a bow is not loaded')
assert.equal(loose(0, 1).length, 1, 'it shoots at once')
assert(Math.abs(paced() - walked) < 1 / 512, 'and slows nobody')

console.log(`PASS crossbow: one lies in a new room; both hands; ${SHOTS} bolts with no quiver, each loaded for ${Number(bolt.windupMicros) / 1e6} s at ${bolt.loads} of a walk, with ${Number(bolt.cooldownMicros) / 1e6} s after it; one takes ${bolt.damage} health; a bow is not loaded`)
