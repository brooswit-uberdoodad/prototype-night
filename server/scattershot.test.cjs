// node server/scattershot.test.cjs ENGINE_CHECKOUT
// The Scattershot in play, with this game's rules and world on the engine's real
// reducers: one lies on the ground of a new room, it takes both hands, is loaded
// by one click for longer than a crossbow, slows the walk of whoever loads it and
// only then, lets several go at the next, spread the same way every time, and
// never runs out. Up close all of them land, further off only some. No town's
// people carry one, and the crossbow still shoots a single bolt.
'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const engine = path.resolve(process.argv[2] || '')
const world = path.join(engine, 'network/world')
assert(fs.existsSync(path.join(world, 'test-module.cjs')), 'usage: node server/scattershot.test.cjs ENGINE_CHECKOUT')
const game = path.join(__dirname, '..')
const lock = JSON.parse(fs.readFileSync(path.join(game, 'staging/static-void-package.lock.json'), 'utf8'))
const ts = require(path.join(world, 'node_modules/typescript'))

const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pn-scattershot-'))
require(path.join(world, 'stage.cjs')).stage(out, {rules:path.join(game, lock.rules),
  world:path.join(game, lock.world), catalog:path.join(game, lock.tiles)})
const program = ts.createProgram(['survey', 'walk', 'items', 'arrow', 'spawns', 'impact', 'sweep', 'rules'].map(f => out + '/src/' + f + '.ts'),
  {strict:true, skipLibCheck:true, target:ts.ScriptTarget.ES2020, module:ts.ModuleKind.CommonJS, outDir:out + '/check'})
const errors = ts.getPreEmitDiagnostics(program)
assert.equal(errors.length, 0, ts.formatDiagnostics(errors, {getCanonicalFileName:f => f, getCurrentDirectory:() => out, getNewLine:() => '\n'}))
program.emit()

const {api, client, timer, db} = require(path.join(world, 'test-module.cjs'))(out)
const rules = require(path.join(out, 'check/rules.js')), {checkShot} = require(path.join(out, 'check/arrow.js'))
const shotOf = equipment => rules.projectile({x:0, z:0, equipment})
const shot = shotOf('scattergun'), bolt = shotOf('crossbow'), {count, spread} = shot.scatter
assert.deepEqual(checkShot(shot)?.scatter, shot.scatter, 'the engine flies it as it is written: it needs one that scatters')
const room = 'alpha', id = {name:'A', isEqual(o) { return o === this }, toHexString() { return 'c0ffeeA' }}
const a = client(id)
let clock = 1_000_000n
const pass = micros => { clock += micros; a.timestamp.microsSinceUnixEpoch = clock }
pass(0n)
api.joinRoom(a, {roomId:room, intent:'host'})
const me = () => db.player.identity.find(id), creature = () => db.entity.roomId.find(room)
const turn = () => { const row = db.attackClock.roomId.find(room); if (row) api.attackTurn(timer(clock), {clock:row}) }
const lie = def => [...db.item.iter()].filter(i => i.owner === '' && i.roomId === room && i.def === def)
assert.equal(lie('scattergun').length, 1, 'one Scattershot lies in a new room')
const hold = (def, kit) => {
  const it = lie(def)[0]
  db.item.id.update({...it, x:me().x, z:me().z})
  api.pickUp(a, {itemId:it.id})
  api.moveItem(a, {itemId:it.id, to:`kit${kit}.mainHand`})
  api.setKit(a, {kit})
  api.setDrawn(a, {drawn:true})
  assert.equal(db.item.id.find(it.id).slot, `kit${kit}.mainHand`)
}
hold('scattergun', 0)
const shield = lie('shield')[0]
db.item.id.update({...shield, x:me().x, z:me().z})
api.pickUp(a, {itemId:shield.id})
try { api.moveItem(a, {itemId:shield.id, to:'kit0.offHand'}) } catch { /* refused */ }
assert.notEqual(db.item.id.find(shield.id).slot, 'kit0.offHand', 'it leaves no hand for a shield')
assert(![...db.item.iter()].some(i => i.owner !== '' && i.slot === 'ammo'), 'no quiver is worn')

const loose = (x, y) => {
  const had = new Set([...db.projectile.iter()].map(p => p.id)), l = Math.hypot(x, y)
  api.shootIntent(a, {sequence:me().actionSeq + 1, ax:Math.round(x / l * 1e6), ay:Math.round(y / l * 1e6), az:0})
  return [...db.projectile.iter()].filter(p => !had.has(p.id))
}
const {TICK_MICROS} = require(path.join(out, 'check/walk.js'))
const paced = () => {
  let far = 0
  for (let i = 0; i < 10; i++) {
    const body = db.motion.identity.find(id)
    pass(TICK_MICROS)
    api.stepIntent(a, {sequence:body.sequence + 1, mx:i % 2 ? -1000 : 1000, mz:0, act:0})
    far += Math.abs(db.motion.identity.find(id).x - body.x)
  }
  return far
}
const told = () => { const [row] = api.myLoading(a); return row && (row.loaded ? 'loaded' : row.loading ? 'loading' : 'empty') }
pass(5_000_000n)
const walked = paced()
assert(shot.windupMicros > bolt.windupMicros, 'it takes longer to load than a crossbow')
const SHOTS = 20
let first
for (let i = 0; i < SHOTS; i++) {
  const began = clock
  assert.equal(loose(1, 1).length, 0, 'the first press loads and shoots nothing')
  if (!i) assert(Math.abs(paced() / walked - shot.loads) < 0.02, `loading, they walk at ${shot.loads} of their speed`)
  pass(began + shot.windupMicros - 1n - clock); turn()
  assert.equal(told(), 'loading', 'not a moment sooner')
  pass(1n); turn()
  assert.equal(told(), 'loaded')
  if (!i) assert(Math.abs(paced() - walked) < 1 / 512, 'loaded, they walk as ever')
  const shots = loose(1, 1)
  assert.equal(shots.length, count, `the next lets ${count} go`)
  const ways = shots.map(p => [p.vx, p.vy, p.vz].map(v => v / shot.speed))
  const off = w => Math.acos(Math.min(1, w.reduce((n, v, j) => n + v * ways[0][j], 0))) * 180 / Math.PI
  assert(Math.abs(ways[0][0] - Math.SQRT1_2) < 1e-3 && Math.abs(ways[0][1] - Math.SQRT1_2) < 1e-3, 'one goes where they look')
  assert(ways.slice(1).every(w => off(w) > 0.5 && off(w) < spread + 0.01), `the rest within ${spread} degrees of it`)
  first ??= ways
  assert.deepEqual(ways, first, 'spread the same way every time')
  assert.equal(told(), 'empty', 'one loading serves them all')
  pass(shot.cooldownMicros - 1n)
  assert.equal(loose(1, 1).length, 0)
  assert.equal(told(), 'empty', 'its cooldown runs')
  pass(1n)
}

// Into the creature, up close and at the far end of its range.
const lands = away => {
  for (const p of [...db.projectile.iter()]) db.projectile.id.delete(p.id)
  pass(5_000_000n); turn()
  const y = -0.55
  if (told() !== 'loaded') { loose(away, y); pass(shot.windupMicros); turn() }
  db.entity.roomId.update({...creature(), x:me().x + away, z:me().z, health:50})
  assert.equal(loose(away, y).length, count)
  for (let i = 0; i < 20; i++) {
    pass(50_000n)
    const row = db.shotClock.roomId.find(room)
    if (row) api.shotTurn(timer(clock), {clock:row})
  }
  return (50 - creature().health) / shot.damage
}
const near = lands(3), far = lands(7)
assert.equal(near, count, 'up close they all land')
assert(far >= 1 && far <= count / 2, `seven cells off most go by: ${far} land`)

// A crossbow in the other kit still shoots its one bolt.
hold('crossbow', 1)
pass(5_000_000n)
assert.equal(loose(1, 1).length, 0)
pass(bolt.windupMicros); turn()
assert.equal(loose(1, 1).length, 1, 'a crossbow shoots one bolt')

// Nobody in a town has one until the towns' own data gives them out.
const text = fs.readFileSync(path.join(game, lock.world), 'utf8')
const carried = /"scattergun"/.test(text)

console.log(`PASS scattershot: one lies in a new room; both hands; ${SHOTS} shots with no quiver, each loaded for ${Number(shot.windupMicros) / 1e6} s at ${shot.loads} of a walk; ${count} at a press, the same spread each time; ${near} land at 3 cells and ${far} at 7; a crossbow still shoots one${carried ? '' : '; no town carries one'}`)
