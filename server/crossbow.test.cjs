// node server/crossbow.test.cjs ENGINE_CHECKOUT
// The crossbow in play, with this game's rules and world on the engine's real
// reducers: one lies on the ground of a new room, it takes both hands, shoots
// one bolt at a time, never runs out and needs no quiver, and hits twice as
// hard as an arrow. The time between bolts is a cooldown after a shot, not
// loading: the first bolt flies at once, and nobody walks slower meanwhile.
// Loading before a shot needs an engine rule that isn't there yet.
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
pass(5_000_000n)
const SHOTS = 30
for (let i = 0; i < SHOTS; i++) {
  const shot = loose(0, 1)
  assert.equal(shot.length, 1, `shot ${i} is one bolt`)
  assert.equal(shot[0].kind, arrow.kind ?? 'arrow', 'it is drawn as an arrow')
  pass(bolt.cooldownMicros - 1n)
  assert.equal(loose(0, 1).length, 0, 'its cooldown runs')
  pass(1n)
}

// One bolt into the creature, six cells off.
db.entity.roomId.update({...creature(), x:me().x + 6, z:me().z, health:3})
for (const p of [...db.projectile.iter()]) db.projectile.id.delete(p.id)
pass(5_000_000n)
assert.equal(loose(6, -0.55).length, 1)
for (let i = 0; i < 20; i++) {
  pass(50_000n)
  const turn = db.shotClock.roomId.find(room)
  if (turn) api.shotTurn(timer(clock), {clock:turn})
}
assert.equal(3 - creature().health, bolt.damage, 'the bolt does its damage')
assert.equal(bolt.damage, 2 * arrow.damage, 'twice an arrow\'s')

console.log(`PASS crossbow: one lies in a new room; both hands; ${SHOTS} bolts with no quiver, one at a time, ${Number(bolt.cooldownMicros) / 1e6} s of cooldown apart; one takes ${bolt.damage} health`)
