// The playtest room (?online=playtest, staging only) with this game's rules,
// world and tile catalog, and the pinned engine's real reducers over in-memory
// tables. It builds both of this game's server modules: the one with the game's
// own pack, which must refuse the room, and staging's (server/staging-world.cjs). The engine's own playtest.test.cjs has the full set of cases.
// node server/playtest.test.cjs ENGINE_CHECKOUT
//   While somebody plays in alpha and somebody else is away with gear and a
//   place, two testers open the room at the same moment, either first, asking
//   to host or to join. Both are in one room on the coast world, each a player of their own, neither resets
//   the other, one item goes to one of them, and once they are gone every row
//   of the database is what it was.
//   The other module turns every way of opening the room down, whoever asks and
//   whether they are already in a room, writes nothing, and starts alpha and
//   beta on the same ground as staging's does.
'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const engine = path.resolve(process.argv[2] || ''), world = path.join(engine, 'network/world'), game = path.join(__dirname, '..')
assert(fs.existsSync(path.join(world, 'test-module.cjs')), 'usage: node server/playtest.test.cjs ENGINE_CHECKOUT')
const lock = JSON.parse(fs.readFileSync(path.join(game, 'staging/static-void-package.lock.json'), 'utf8'))
const ts = require(path.join(world, 'node_modules/typescript')), made = fs.mkdtempSync(path.join(os.tmpdir(), 'pn-playtest-'))
// One server module's code and tables, staged from a world pack as the build does.
function module_(name, pack) {
  const out = path.join(made, name); fs.mkdirSync(out)
  require(path.join(world, 'stage.cjs')).stage(out, {rules:path.join(game, lock.rules), world:pack, catalog:path.join(game, lock.tiles)})
  const program = ts.createProgram(['survey', 'walk', 'items', 'arrow', 'spawns', 'impact', 'sweep', 'rules', 'nav', 'masonry', 'towns'].map(f => out + '/src/' + f + '.ts'),
    {strict:true, skipLibCheck:true, target:ts.ScriptTarget.ES2020, module:ts.ModuleKind.CommonJS, outDir:out + '/check'})
  assert.equal(ts.getPreEmitDiagnostics(program).length, 0); program.emit()
  return require(path.join(world, 'test-module.cjs'))(out)
}
require('./staging-world.cjs').write(path.join(made, 'staging.json'))
const {api, client, timer, db, survey} = module_('staging', path.join(made, 'staging.json'))

const SECOND = 1_000_000n, MINUTE = 60n * SECOND, ids = {}, here = new Set()
let clock = 1000n * SECOND, ticks = 0
const later = t => { clock += t; for (const p of here) p.timestamp.microsSinceUnixEpoch = clock }
const beat = () => { for (const p of here) api.heartbeat(p) }
function open(name, roomId, intent) {
  const p = client(ids[name] ??= {name, isEqual(o) { return o === this }, toHexString() { return 'c0ffee' + name }})
  p.timestamp.microsSinceUnixEpoch = clock; api.joinRoom(p, {roomId, intent}); here.add(p); return p
}
const leave = p => { here.delete(p); api.leave(p) }
function run(seconds, roomId) {
  for (let i = 0; i < seconds * 20; i++) {
    later(SECOND / 20n); if (++ticks % 600 === 0) beat()
    for (const [table, turn, every] of [['campClock', 'campTurn', 2], ['attackClock', 'attackTurn', 1], ['shotClock', 'shotTurn', 1]]) {
      const row = db[table].roomId.find(roomId); if (row && ticks % every === 0) api[turn](timer(clock), {clock:row})
    }
  }
}
const me = p => db.player.identity.find(p.sender), hex = p => p.sender.toHexString()
const gear = p => [...db.item.iter()].filter(i => i.owner === hex(p)).map(i => i.def).sort()
const lay = (p, def) => { const {x, z, roomId} = me(p); return db.item.insert({id:0n, roomId, def, owner:'', slot:'', scope:roomId, x, z}).id }
function arm(p, def) { const itemId = lay(p, def); api.pickUp(p, {itemId}); api.moveItem(p, {itemId, to:'kit0.mainHand'}); api.setDrawn(p, {drawn:true}) }
const text = v => JSON.stringify(v, (_, x) => typeof x === 'bigint' ? x + 'n' : x)
// Every row of every table but the heartbeats of those still there.
const rows = () => Object.fromEntries(Object.entries(db).filter(([name]) => name !== 'presence').map(([name, t]) => [name, [...t.iter()].map(text).sort()]))
const kept = was => { const now = rows(); for (const name in was) { const there = new Set(now[name]); for (const row of was[name]) assert(there.has(row), `${name} lost or changed ${row.slice(0, 200)}`) } }

const A = open('A', 'alpha', 'host'), B = open('B', 'alpha', 'join'); arm(A, 'battleaxe'); arm(B, 'bow')
run(90, 'alpha'); leave(B); assert(db.town.count() && db.folk.count() && db.lastTile.count() === 1)
const before = rows()
for (const [first, second] of [['P', 'Q'], ['Q', 'P']]) for (const x of ['host', 'join']) for (const y of ['host', 'join']) {
  const one = open(first, 'playtest', x); arm(one, 'sword')
  const room = text([db.room.roomId.find('playtest'), db.roomSeed.roomId.find('playtest'), ...[...db.town.iter()].filter(t => t.roomId === 'playtest')])
  const two = open(second, 'playtest', y)
  assert.equal(text([db.room.roomId.find('playtest'), db.roomSeed.roomId.find('playtest'), ...[...db.town.iter()].filter(t => t.roomId === 'playtest')]), room, 'the second joins what is there')
  assert.deepEqual([gear(one), gear(two)], [['sword'], []]); assert.deepEqual([me(one).roomId, me(two).roomId], ['playtest', 'playtest'])
  assert.deepEqual([...db.explorer.iter()].filter(p => p.roomId === 'playtest').map(p => p.identity.name).sort(), ['P', 'Q'], 'both there, each a player of their own')
  assert.deepEqual(api.itemsInMyRoom(one).map(i => i.id).sort(), api.itemsInMyRoom(two).map(i => i.id).sort())
  kept(before)
  leave(one); leave(two); later(10n * MINUTE + 1n); beat(); api.playtestTurn(timer(clock), {clock:db.playtestClock.roomId.find('playtest')})
  assert.deepEqual(rows(), before)
}
const seed = survey.seedFor('playtest', 0), pack = JSON.parse(fs.readFileSync(path.join(game, lock.world), 'utf8'))
assert(pack.terrain.profile.seeds.includes(seed), 'it opens on a coast world, where O and P time the distant land')
const P = open('P', 'playtest', 'join'), Q = open('Q', 'playtest', 'join'), one = lay(P, 'battleaxe')
db.player.identity.update({...me(Q), x:me(P).x, z:me(P).z}); if (db.motion.identity.find(Q.sender)) db.motion.identity.update({...db.motion.identity.find(P.sender), identity:Q.sender})
for (const p of [P, Q]) api.pickUp(p, {itemId:one}); assert.deepEqual([gear(P), gear(Q)], [['battleaxe'], []], 'one item goes to one of them')
const next = lay(P, 'handaxe'); api.pickUp(Q, {itemId:next}); assert.deepEqual(gear(Q), ['handaxe'], 'from the same spot, the next goes to the other')
run(120, 'playtest'); assert([...db.folk.iter()].some(f => f.roomId === 'playtest'), 'its own towns are at work'); kept(before)
for (const intent of ['host', 'join', 'resume']) assert.throws(() => open('B', 'playtest', intent), /Unavailable/)
leave(P); for (const roomId of ['alpha', 'beta']) assert.throws(() => open('P', roomId, 'join'), /Unavailable/)
leave(Q); later(10n * MINUTE + 1n); beat(); api.playtestTurn(timer(clock), {clock:db.playtestClock.roomId.find('playtest')})
assert.deepEqual(rows(), before, 'and nothing of it is left')

// The game's own pack: what production, the desktop apps and the stand-alone servers run.
const plain = module_('plain', path.join(game, lock.world)), all = () => text(Object.fromEntries(Object.entries(plain.db).map(([name, t]) => [name, [...t.iter()]])))
assert.deepEqual(plain.survey.rooms, ['alpha', 'beta']); assert.deepEqual(survey.rooms, ['alpha', 'beta', 'playtest'])
for (const room of ['alpha', 'beta']) for (let n = 0; n < pack.seeds.length; n++) assert.equal(plain.survey.seedFor(room, n), survey.seedFor(room, n), 'both start a room on the same ground')
const ask = (name, roomId, intent) => { const p = plain.client({name, isEqual(o) { return o === this }, toHexString() { return 'c0ffee' + name }}); p.timestamp.microsSinceUnixEpoch = clock; plain.api.joinRoom(p, {roomId, intent}); return p }
const refused = name => { const was = all(); for (const intent of ['host', 'join', 'resume']) assert.throws(() => ask(name, 'playtest', intent), /Invalid survey/); assert.equal(all(), was, 'a refusal writes nothing') }
refused('S'); const host = ask('H', 'alpha', 'host'), other = ask('J', 'beta', 'host'); refused('S')
for (const p of [host, other]) for (const intent of ['host', 'join', 'resume']) { const was = all(); assert.throws(() => plain.api.joinRoom(p, {roomId:'playtest', intent})); assert.equal(all(), was) }
assert.equal(plain.db.playtestClock.count(), 0); assert.deepEqual([...plain.db.explorer.iter()].map(p => p.roomId).sort(), ['alpha', 'beta'])
fs.rmSync(made, {recursive:true, force:true})
console.log(`PASS playtest room: two testers in one room whoever comes first, on seed ${seed}, with their own gear; ${Object.values(before).flat().length} other rows unchanged after it. The game's own pack refuses the room.`)
