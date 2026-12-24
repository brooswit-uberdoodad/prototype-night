// The playtest room (?online=playtest, staging only) with this game's rules,
// world and tile catalog, and the pinned engine's real reducers over in-memory
// tables. It builds this game's one server module, the same that every server
// runs, and puts it in one database after another. The engine's own
// playtest.test.cjs has the full set of cases.
// node server/playtest.test.cjs ENGINE_CHECKOUT
//   In production's, a desktop app's, a test server's and an unknown database it
//   turns every way of opening the room down, whoever asks and whether they are
//   already in a room, writes nothing, and has alpha and beta on the same ground.
//   In staging's, while somebody plays in alpha and somebody else is away with
//   gear and a place, two testers open the room at the same moment, either
//   first, asking to host or to join. Both are in one room on the coast world,
//   each a player of their own, neither resets the other, one item goes to one
//   of them, and once they are gone every row of the database is what it was.
//   Only there does a catapult nobody paid for stand by each town's front gate:
//   a tester gets on one, drives it, sends one stone once its arm has wound
//   down, and gets off.
'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const engine = path.resolve(process.argv[2] || ''), world = path.join(engine, 'network/world'), game = path.join(__dirname, '..')
assert(fs.existsSync(path.join(world, 'test-module.cjs')), 'usage: node server/playtest.test.cjs ENGINE_CHECKOUT')
const lock = JSON.parse(fs.readFileSync(path.join(game, 'staging/static-void-package.lock.json'), 'utf8'))
const ts = require(path.join(world, 'node_modules/typescript')), made = fs.mkdtempSync(path.join(os.tmpdir(), 'pn-playtest-'))
// The game's one server module: its code and tables, staged as the build does.
const out = path.join(made, 'server'); fs.mkdirSync(out)
require(path.join(world, 'stage.cjs')).stage(out, {rules:path.join(game, lock.rules), world:path.join(game, lock.world), catalog:path.join(game, lock.tiles)})
const program = ts.createProgram(['survey', 'walk', 'items', 'arrow', 'spawns', 'impact', 'sweep', 'rules', 'nav', 'masonry', 'towns'].map(f => out + '/src/' + f + '.ts'),
  {strict:true, skipLibCheck:true, target:ts.ScriptTarget.ES2020, module:ts.ModuleKind.CommonJS, outDir:out + '/check'})
assert.equal(ts.getPreEmitDiagnostics(program).length, 0); program.emit()
const {api, client, timer, runIn, db, survey} = require(path.join(world, 'test-module.cjs'))(out)
// prototype-night-ci-staging, as every deploy to it prints. No other database may have the room.
const STAGING = 'c2002db55b8111ff94042c6f0c19f7adb9f47c793f24f4b5a9f1c4932cc1e17d', other = n => 'c200' + n.repeat(60)
assert.deepEqual(JSON.parse(fs.readFileSync(path.join(game, lock.world), 'utf8')).playtest, [STAGING])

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

// ---- Every database but staging's ----
{
  const all = () => text(Object.entries(db).map(([name, t]) => [name, [...t.iter()]]))
  const elsewhere = {'production':other('b'), 'a desktop app':other('d'), 'a test server':other('0'), 'one letter off staging':STAGING.slice(0, 63) + 'e', 'cut short':STAGING.slice(0, 32), 'empty':'', 'unknown':undefined}
  for (const [where, hex] of Object.entries(elsewhere)) {
    runIn(hex)
    const refused = name => { const was = all(); for (const call of ['joinRoom', 'joinRoomV1']) for (const intent of ['host', 'join', 'resume']) {
      const p = client(ids[name] ??= {name, isEqual(o) { return o === this }, toHexString() { return 'c0ffee' + name }}); p.timestamp.microsSinceUnixEpoch = clock
      assert.throws(() => api[call](p, {roomId:'playtest', intent}), /Invalid survey/, where)
    } assert.equal(all(), was, 'a refusal writes nothing') }
    refused('S'); const h = open('H', 'alpha', 'host'), j = open('J', 'beta', 'host')
    for (const name of ['S', 'H', 'J']) refused(name)
    for (const r of ['alpha', 'beta']) assert.equal(db.roomSeed.roomId.find(r).seed, survey.numberOf(survey.seedFor(r, 0)), 'on the ground they have in staging')
    assert.equal(db.playtestClock.count(), 0); assert.deepEqual([...db.explorer.iter()].map(p => p.roomId).sort(), ['alpha', 'beta'])
    leave(h); leave(j); for (const t of Object.values(db)) for (const row of [...t.iter()]) t.delete(row)
  }
}

// ---- Staging's ----
runIn(STAGING)
const A = open('A', 'alpha', 'host'), B = open('B', 'alpha', 'join'); arm(A, 'battleaxe'); arm(B, 'bow')
run(90, 'alpha'); for (let i = 0; i < 4 && !db.folk.count(); i++) run(30, 'alpha') // on natural land a town looks round for its ground first
leave(B); assert(db.town.count() && db.folk.count() && db.lastTile.count() === 1)
// A new room has one each of the first usable items, and gets them once.
const FIRST = ['ember_rune', 'phoenix_feather', 'potion_healing_draught', 'scroll_ember_dart', 'throwing_knife']
const usables = () => [...db.item.iter()].filter(i => FIRST.includes(i.def)), lying = room => usables().filter(i => i.roomId === room && !i.owner).map(i => i.def).sort()
const before = rows(), older = usables().length
for (const [first, second] of [['P', 'Q'], ['Q', 'P']]) for (const x of ['host', 'join']) for (const y of ['host', 'join']) {
  const one = open(first, 'playtest', x); arm(one, 'sword')
  const room = text([db.room.roomId.find('playtest'), db.roomSeed.roomId.find('playtest'), ...[...db.town.iter()].filter(t => t.roomId === 'playtest')])
  let two = open(second, 'playtest', y)
  assert.equal(text([db.room.roomId.find('playtest'), db.roomSeed.roomId.find('playtest'), ...[...db.town.iter()].filter(t => t.roomId === 'playtest')]), room, 'the second joins what is there')
  assert.deepEqual([gear(one), gear(two)], [['sword'], []]); assert.deepEqual([me(one).roomId, me(two).roomId], ['playtest', 'playtest'])
  assert.deepEqual([...db.explorer.iter()].filter(p => p.roomId === 'playtest').map(p => p.identity.name).sort(), ['P', 'Q'], 'both there, each a player of their own')
  assert.deepEqual(api.itemsInMyRoom(one).map(i => i.id).sort(), api.itemsInMyRoom(two).map(i => i.id).sort())
  assert.deepEqual(lying('playtest'), FIRST, 'a new playtest room has one of each to try')
  const knife = usables().find(i => i.roomId === 'playtest' && i.def === 'throwing_knife'), where = {x:me(one).x, z:me(one).z}
  db.item.id.update({...knife, ...where}); api.pickUp(one, {itemId:knife.id}); assert.deepEqual(gear(one), ['sword', 'throwing_knife'])
  leave(two); two = open(second, 'playtest', y); assert.equal(usables().length, older + FIRST.length, 'nobody who comes back brings a second set')
  kept(before)
  leave(one); leave(two); later(10n * MINUTE + 1n); beat(); api.playtestTurn(timer(clock), {clock:db.playtestClock.roomId.find('playtest')})
  assert.deepEqual(rows(), before)
}
const seed = survey.seedFor('playtest', 0), pack = JSON.parse(fs.readFileSync(path.join(game, lock.world), 'utf8'))
assert(pack.terrain.profile.seeds.includes(survey.numberOf(seed)), 'it opens on a coast world, where O and P time the distant land')
let P = open('P', 'playtest', 'join'); const Q = open('Q', 'playtest', 'join'), one = lay(P, 'battleaxe')
db.player.identity.update({...me(Q), x:me(P).x, z:me(P).z}); if (db.motion.identity.find(Q.sender)) db.motion.identity.update({...db.motion.identity.find(P.sender), identity:Q.sender})
for (const p of [P, Q]) api.pickUp(p, {itemId:one}); assert.deepEqual([gear(P), gear(Q)], [['battleaxe'], []], 'one item goes to one of them')
const next = lay(P, 'handaxe'); api.pickUp(Q, {itemId:next}); assert.deepEqual(gear(Q), ['handaxe'], 'from the same spot, the next goes to the other')
run(120, 'playtest')
{
  const all = () => [...db.ridable.iter()].filter(r => r.placed >= 0), free = () => db.ridable.key.find('playtest/placed/0/ember'), body = () => db.motion.identity.find(P.sender), seq = () => me(P).actionSeq + 1
  assert(all().length === pack.towns.towns.length && all().every(r => r.roomId === 'playtest' && r.kind === 'catapult' && r.health && !r.keeper && !r.home), 'one by each gate, whole and free, and none anywhere else')
  // Come back a step from it, as anybody who left there does.
  leave(P); db.lastTile.identity.update({...db.lastTile.identity.find(P.sender), x:Math.round(free().x) + 1, z:Math.round(free().z), feet:0, feetSeed:BigInt(db.room.roomId.find('playtest').seedIndex)})
  P = open('P', 'playtest', 'resume')
  const items = db.item.count(); run(.2, 'playtest'); api.mountIntent(P, {sequence:seq(), ridable:free().key}); assert(free().rider, 'a tester gets on')
  const from = {...body()}, moved = () => Math.hypot(body().x - from.x, body().z - from.z)
  for (const [mx, mz] of [[1000, 0], [0, 1000], [-1000, 0], [0, -1000]]) for (let i = 0; i < 20 && moved() < 2; i++) { api.stepIntent(P, {sequence:body().sequence + 1, mx, mz, act:0}); run(.05, 'playtest') }
  assert(moved() >= 1, 'it goes where they steer: ' + moved())
  const stones = () => [...db.projectile.iter()].filter(p => p.kind === 'stone').length
  api.shootIntent(P, {sequence:seq(), ax:0, ay:700_000, az:714_143}); run(.6, 'playtest'); assert.equal(stones(), 0, 'its arm winds down first'); run(.9, 'playtest'); assert.equal(stones(), 1, 'then one stone flies')
  api.dismountIntent(P, {sequence:seq()}); assert(!free().rider && free().health, 'it stays when they get off'); assert.equal(db.item.count(), items, 'and nothing changed hands')
}
assert([...db.folk.iter()].some(f => f.roomId === 'playtest'), 'its own towns are at work'); kept(before)
for (const intent of ['host', 'join', 'resume']) assert.throws(() => open('B', 'playtest', intent), /Unavailable/)
leave(P); for (const roomId of ['alpha', 'beta']) assert.throws(() => open('P', roomId, 'join'), /Unavailable/)
leave(Q); later(10n * MINUTE + 1n); beat(); api.playtestTurn(timer(clock), {clock:db.playtestClock.roomId.find('playtest')})
assert.deepEqual(rows(), before, 'and nothing of it is left')

fs.rmSync(made, {recursive:true, force:true})
console.log(`PASS playtest room: two testers in one room whoever comes first, on seed ${seed}, with their own gear; ${Object.values(before).flat().length} other rows unchanged after it. The same module refuses the room in every other database.`)
