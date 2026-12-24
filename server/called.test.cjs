// node server/called.test.cjs ENGINE_CHECKOUT
// Whom the game's items can call to their user's side, and the blocks they can raise (server/world.json callings and
// conjured), with the pinned engine's real reducers over in-memory tables. No item in the game does either yet, so here
// the first five do. The engine's own called.test.cjs and conjured.test.cjs have the rules themselves.
// The checkout needs network/world/node_modules (ci/engine.sh).
'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const engine = path.resolve(process.argv[2] || '')
const world = path.join(engine, 'network/world')
assert(fs.existsSync(path.join(world, 'test-module.cjs')), 'usage: node server/called.test.cjs ENGINE_CHECKOUT')
const game = path.join(__dirname, '..'), read = file => JSON.parse(fs.readFileSync(path.join(game, file), 'utf8'))
const lock = read('staging/static-void-package.lock.json'), pack = read(lock.world)

// Each has a look of its own to be drawn with, and shows the weapon it holds, if it shows one.
const looks = new Map(read('Assets/Resources/PrototypeNightCharacters.json').kinds.map(k => [k.kind, k]))
for (const c of pack.callings) {
  const look = looks.get('npc:' + c.creature)
  assert(look, `a ${c.kind} has a look, npc:${c.creature}`)
  assert(!look.mainHand || look.mainHand === c.equipment, `a ${c.kind} shows the weapon it fights with`)
}

const FIVE = ['potion_healing_draught', 'scroll_ember_dart', 'throwing_knife', 'ember_rune', 'phoenix_feather']
const does = [...pack.callings.map(c => ({do:'call', kind:c.kind, seconds:4})), {do:'raise', shape:'wall', seconds:5}]
assert.equal(does.length, FIVE.length)
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pn-called-'))
process.on('exit', () => fs.rmSync(out, {recursive:true, force:true}))
const trial = path.join(out, 'world.json')
fs.writeFileSync(trial, JSON.stringify({...pack, usables:FIVE.map((id, i) => ({id, kind:'scroll', form:i < 4 ? {kind:'self', who:'self'} : {kind:'spot', who:'foes', range:8, radius:2.2, delay:.4},
  does:[does[i]], charges:1, every:60, cast:.4, recover:.2, motion:'read'}))}))
require(path.join(world, 'stage.cjs')).stage(out, {rules:path.join(game, lock.rules), world:trial, catalog:path.join(game, lock.tiles)})
const ts = require(path.join(world, 'node_modules/typescript'))
const program = ts.createProgram(['survey', 'walk', 'items', 'arrow', 'spawns', 'impact', 'sweep', 'rules', 'usables', 'effects'].map(f => out + '/src/' + f + '.ts'),
  {strict:true, skipLibCheck:true, target:ts.ScriptTarget.ES2020, module:ts.ModuleKind.CommonJS, outDir:out + '/check'})
const errors = ts.getPreEmitDiagnostics(program)
assert.equal(errors.length, 0, ts.formatDiagnostics(errors, {getCanonicalFileName:f => f, getCurrentDirectory:() => out, getNewLine:() => '\n'}))
program.emit()
const {api, client, timer, db, survey, walk} = require(path.join(world, 'test-module.cjs'))(out), S = 1_000_000n, TICK = walk.TICK_MICROS
let clock = 5n * S
const a = client({isEqual(o) { return o === this }, toHexString() { return 'c0ffee' }}), hex = 'c0ffee', key = 'player:' + hex
const stamp = () => { a.timestamp.microsSinceUnixEpoch = clock }
stamp(); api.joinRoom(a, {roomId:'alpha', intent:'host'})
const wait = seconds => { for (const end = clock + BigInt(Math.round(seconds * 1e6)); clock < end;) {
  clock += TICK; stamp()
  for (const [table, turn] of [['attackClock', 'attackTurn'], ['shotClock', 'shotTurn'], ['effectClock', 'effectTurn'], ['campClock', 'campTurn']])
    for (const row of [...db[table].iter()]) if (table !== 'campClock' || row.roomId === 'alpha') api[turn](timer(clock), {clock:row})
} }

// Level open ground near the start.
const seed = survey.seedFor('alpha', 0), chunks = new Map(), of = (x, z) => { const [cx, cz] = [x, z].map(v => Math.floor(v / survey.size)), k = cx + ':' + cz
  if (!chunks.has(k)) chunks.set(k, survey.materialize('alpha', seed, cx, cz)); return chunks.get(k) }
const height = (x, z) => survey.heightAt(survey.surfaceOf(of(x, z)), x, z)
const clear = (x, z) => !survey.solidCells(of(x, z)).has(x + ',' + z) && !survey.towersOf(of(x, z)).spans.get(x + ',' + z)?.length
const open = (x, z) => { for (let i = -5; i <= 8; i++) for (let j = -5; j <= 5; j++) if (!clear(x + i, z + j) || Math.abs(height(x + i, z + j) - height(x, z)) > .3) return false; return true }
const {x:x0, z:z0} = db.player.identity.find(a.sender); let at
for (let r = 16; r <= 90 && !at; r++) for (let i = -r; i <= r && !at; i++) for (let j = -r; j <= r && !at; j++) if (Math.max(Math.abs(i), Math.abs(j)) === r && open(x0 + i, z0 + j)) at = {x:x0 + i, z:z0 + j}
assert(at, 'there is level open ground near the start')
const stand = () => {
  db.player.identity.update({...db.player.identity.find(a.sender), ...at, health:3})
  db.explorer.identity.update({...db.explorer.identity.find(a.sender), ...at, readyAt:0n, downUntil:0n})
  for (const {key, cx, cz} of survey.windowFor({roomId:'alpha', ...at})) if (!db.chunk.key.find(key)) db.chunk.insert({key, roomId:'alpha', payload:survey.materialize('alpha', seed, cx, cz)})
  db.motion.identity.update({...db.motion.identity.find(a.sender), ...at, y:0, vy:0, crouch:false, grip:0})
}
const use = def => {
  stand()
  for (const i of [...db.item.iter()]) if (i.owner === hex && i.slot === 'quick:0') db.item.id.update({...i, owner:'gone'})
  const it = [...db.item.iter()].find(i => i.def === def); db.item.id.update({...it, owner:hex, slot:'quick:0'})
  api.useIntent(a, {sequence:db.player.identity.find(a.sender).actionSeq + 1, slot:0, item:it.id, ax:900, ay:-450, az:0})
  assert.equal(api.myUse(a)[0].answer, '', def)
}
const calledNow = () => [...db.called.iter()].filter(r => r.of === key)

for (const [i, c] of pack.callings.entries()) {
  use(FIVE[i]); wait(1.5)
  const [row, more] = calledNow(); assert(row && !more, `a ${c.kind} comes, and only one stands by its caller`)
  const npc = db.npc.key.find(row.key), body = db.npcBody.key.find(row.key)
  assert.deepEqual([npc.creature, npc.health], [c.creature, c.health], `a ${c.kind} is itself`)
  assert(Math.hypot(body.x - at.x, body.z - at.z) < 5, `a ${c.kind} comes beside its caller`)
  wait(4); assert(!calledNow().length && !db.npc.key.find(row.key), `a ${c.kind} goes when its time is up`)
}

use(FIVE[4]); wait(2); assert.equal([...db.conjured.iter()].length, 1, 'a wall stands where it was raised')
wait(6); assert.equal([...db.conjured.iter()].length, 0, 'and is gone again when its time is up')
console.log(`PASS called: ${pack.callings.map(c => c.kind).join(', ')} each come with their own look, stay by their caller and go, and a wall of the towns' stone goes up and is gone again`)
