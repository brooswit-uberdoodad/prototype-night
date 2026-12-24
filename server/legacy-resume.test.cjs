// node server/legacy-resume.test.cjs ENGINE_CHECKOUT
// The pinned engine's real reducers over in-memory tables (its
// network/world/test-module.cjs), with this game's rules, world pack and tile
// catalog. The checkout needs network/world/node_modules (ci/engine.sh).
// The case: a player who picked the old loadout sword or bow leaves and
// resumes inside the ten minutes the room keeps them. With kitsOnly on they
// fight with nothing and their empty hands mantle; a real drawn kit attacks,
// shoots and keeps the hands off the ledge.
'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const engine = path.resolve(process.argv[2] || '')
const world = path.join(engine, 'network/world')
assert(fs.existsSync(path.join(world, 'test-module.cjs')), 'usage: node server/legacy-resume.test.cjs ENGINE_CHECKOUT')
const game = path.join(__dirname, '..')
const lock = JSON.parse(fs.readFileSync(path.join(game, 'staging/static-void-package.lock.json'), 'utf8'))
const ts = require(path.join(world, 'node_modules/typescript'))

const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pn-resume-'))
require(path.join(world, 'stage.cjs')).stage(out, {rules:path.join(game, lock.rules),
  world:path.join(game, lock.world), catalog:path.join(game, lock.tiles)})
const program = ts.createProgram(['survey', 'walk', 'items', 'arrow', 'spawns', 'rules'].map(f => out + '/src/' + f + '.ts'),
  {strict:true, skipLibCheck:true, target:ts.ScriptTarget.ES2020, module:ts.ModuleKind.CommonJS, outDir:out + '/check'})
const errors = ts.getPreEmitDiagnostics(program)
assert.equal(errors.length, 0, ts.formatDiagnostics(errors, {getCanonicalFileName:f => f, getCurrentDirectory:() => out, getNewLine:() => '\n'}))
program.emit()

const {api, client, db, rules, walk} = require(path.join(world, 'test-module.cjs'))(out)
assert.equal(rules.kitsOnly, true, 'server/rules.ts turns kitsOnly on')
// The hands the walk reducer hands to the mantle on the walker's last tick.
let handsSeen
const move = walk.move
walk.move = (...args) => { handsSeen = args[6]; return move(...args) }

const id = name => ({name, isEqual(o) { return o === this }, toHexString() { return 'c0ffee' + name }})
const A = id('A')
const me = p => db.player.identity.find(p.sender)
const creature = () => db.entity.roomId.find('alpha')
const stance = p => db.stance.identity.find(p.sender)
const shots = () => [...db.projectile.iter()].filter(s => s.roomId === 'alpha')
let clock = 0n
const tick = p => { clock += 2_000_000n; p.timestamp.microsSinceUnixEpoch = clock }
const act = (p, choice) => { tick(p); api.actionIntent(p, {sequence:me(p).actionSeq + 1, choice}) }
const shoot = p => { tick(p); api.shootIntent(p, {sequence:me(p).actionSeq + 1, ax:1000, ay:0, az:0}) }
let sequence = 0
const step = p => { tick(p); api.stepIntent(p, {sequence:++sequence, mx:0, mz:0, act:0}) }
function goTo(p, x, z) {
  for (let i = 0; i < 200 && (me(p).x !== x || me(p).z !== z); i++) {
    tick(p)
    const dx = Math.sign(x - me(p).x)
    api.moveIntent(p, dx ? {dx, dy:0} : {dx:0, dy:Math.sign(z - me(p).z)})
  }
  assert.deepEqual([me(p).x, me(p).z], [x, z], 'walked to ' + x + ',' + z)
}
const nextToCreature = p => goTo(p, creature().x - 1, creature().z)

// Players come in at a town, and the room's weapons lie there. This one goes to
// the creature by the tower, with a sword and a bow laid out a short way off.
const first = client(A)
api.joinRoom(first, {roomId:'alpha', intent:'host'})
api.leave(first)
db.lastTile.identity.update({...db.lastTile.identity.find(A), x:0, z:0, feet:0, feetSeed:0n})
for (const [def, x] of [['sword', -1], ['bow', 1]]) db.item.id.update({...[...db.item.iter()].find(i => i.def === def && i.owner === ''), x, z:2})
const a = client(A)
api.joinRoom(a, {roomId:'alpha', intent:'resume'})
assert.deepEqual([me(a).x, me(a).z], [0, 0])
act(a, rules.SWORD)
assert.deepEqual([me(a).loadout, me(a).equipment], [0, ''], 'the old 1 sword pick does nothing')

// A row from before: the old sword loadout and a manual bow switch.
nextToCreature(a)
db.player.identity.update({...me(a), loadout:rules.SWORD, manualEquipment:true, equipment:'bow'})
api.leave(a)
assert.equal(db.lastTile.identity.find(A).manualEquipment, true, 'the room kept the old choice')
const a2 = client(A)
api.joinRoom(a2, {roomId:'alpha', intent:'resume'})
assert.equal(me(a2).manualEquipment, true, 'the old choice came back')
assert.equal(me(a2).equipment, '', 'but carries no weapon')
assert.equal(stance(a2).handsFree, true)

// Even with the old string still on the row, the old attack and shot do nothing
// (bare hands punch only through windUp: server/combat.test.cjs).
nextToCreature(a2)
const health = creature().health
for (const equipment of ['sword', 'bow']) {
  db.player.identity.update({...me(a2), equipment})
  act(a2, 0)
  shoot(a2)
}
assert.equal(creature().health, health, 'no hit from the old loadout')
assert.equal(shots().length, 0, 'no arrow from the old bow')
step(a2)
assert.equal(handsSeen, true, 'empty hands are free for the mantle')
const ledge = (x, z) => x >= -6 && x <= 12 && z >= -6 && z <= 6 ? {base:0, spans:x >= 2 ? [{lo:0, hi:3}] : []} : undefined
const climb = hands => {
  let w = {x:1.5 - walk.RADIUS, z:0, y:0, vy:0, crouch:false, grip:0}
  w = move(w, 1000, 0, walk.JUMP | walk.HOLD, () => false, ledge, hands)
  // Up to the ledge with Space held, and over it with a press of its own.
  for (let i = 0; i < 40; i++) w = move(w, 1000, 0, i === 20 ? walk.JUMP | walk.HOLD : walk.HOLD, () => false, ledge, hands)
  return w.y
}
assert.equal(climb(handsSeen), 3, 'and they mantle three cubes')

// A real kit: the ground sword in kit 1, drawn. It hits and keeps the hands busy.
const sword = [...db.item.iter()].find(i => i.def === 'sword' && i.owner === '')
goTo(a2, sword.x, sword.z)
api.pickUp(a2, {itemId:sword.id})
api.moveItem(a2, {itemId:sword.id, to:'kit0.mainHand'})
api.setDrawn(a2, {drawn:true})
assert.equal(stance(a2).handsFree, false)
nextToCreature(a2)
act(a2, 0)
assert.equal(creature().health, health - 1, 'the drawn kit sword hits')
step(a2)
assert.equal(handsSeen, false, 'a drawn sword keeps the hands off the ledge')
assert.equal(climb(handsSeen), 0, 'so no mantle')
// The ground bow in kit 2, drawn: it shoots.
const bow = [...db.item.iter()].find(i => i.def === 'bow' && i.owner === '')
goTo(a2, bow.x, bow.z)
api.pickUp(a2, {itemId:bow.id})
api.moveItem(a2, {itemId:bow.id, to:'kit1.mainHand'})
api.setKit(a2, {kit:1})
shoot(a2)
assert.equal(shots().length, 1, 'the drawn kit bow shoots')

console.log('PASS legacy resume: an old loadout row resumes with no weapon, can\'t hit or shoot, and mantles; ' +
  'a drawn kit sword hits and blocks the mantle, a drawn kit bow shoots')
