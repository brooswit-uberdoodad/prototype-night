// node server/usables.test.cjs ENGINE_CHECKOUT [FILE.json ...]
// The pinned engine's real reducers over in-memory tables (its
// network/world/test-module.cjs), with this game's rules, world pack and tile
// catalog, for the usable items that are in the game (server/build-usables.mjs):
// the engine can do every one of them, a new room has one of each on the ground,
// and they are picked up, put in a quick slot and used by a player, and by
// somebody of a town the same way. What is gone comes back with time alone. Each
// that leaves an area on the floor is used, and everybody is told to draw it as big
// as its numbers and for as long. The engine's own usables.test.cjs has every
// refusal, saving and the rest.
// Entries of FILE.json that aren't in the game yet have their areas looked at too,
// as far as this engine can do them.
// The checkout needs network/world/node_modules (ci/engine.sh).
'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const engine = path.resolve(process.argv[2] || '')
const world = path.join(engine, 'network/world')
assert(fs.existsSync(path.join(world, 'test-module.cjs')), 'usage: node server/usables.test.cjs ENGINE_CHECKOUT')
const game = path.join(__dirname, '..')
const lock = JSON.parse(fs.readFileSync(path.join(game, 'staging/static-void-package.lock.json'), 'utf8'))
const ts = require(path.join(world, 'node_modules/typescript'))

const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pn-usables-'))
process.on('exit', () => fs.rmSync(out, {recursive:true, force:true}))
const pack = JSON.parse(fs.readFileSync(path.join(game, lock.world), 'utf8')), given = pack.usables.map(e => e.id)
const inside = does => (does ?? []).flatMap(d => [d, ...inside(d.then)]), zoneIn = e => inside(e.does).find(d => d.do === 'zone')
const leaves = e => ['spot', 'line', 'aura'].includes(e.form?.kind) || !!zoneIn(e)
const more = process.argv.slice(3).flatMap(file => JSON.parse(fs.readFileSync(file, 'utf8')).items).filter(e => leaves(e) && !given.includes(e.id)).map(e => require('./build-usables.mjs').forEngine(e))
let words = more.length ? [...more] : []
if (more.length) {
  // What this engine can't do yet stays out: its own word for that is in usables.ts.
  fs.mkdirSync(out + '/probe')
  for (const file of fs.readdirSync(world).filter(f => /^[a-zA-Z]+\.ts$/.test(f) && f !== 'index.ts')) fs.writeFileSync(out + '/probe/' + file.replace('.ts', '.js'),
    ts.transpileModule(fs.readFileSync(path.join(world, file), 'utf8'), {compilerOptions:{target:ts.ScriptTarget.ES2020, module:ts.ModuleKind.CommonJS}}).outputText)
  const {missing} = require(out + '/probe/usables.js')
  for (const e of more) if (missing(e).length) { words = words.filter(w => w !== e); console.log(`not yet, ${e.id}: ${missing(e).join(', ')}`) }
  fs.writeFileSync(out + '/world-in.json', JSON.stringify({...pack, usables:[...pack.usables, ...words]}))
}
require(path.join(world, 'stage.cjs')).stage(out, {rules:path.join(game, lock.rules),
  world:words.length ? out + '/world-in.json' : path.join(game, lock.world), catalog:path.join(game, lock.tiles)})
const program = ts.createProgram(['survey', 'walk', 'items', 'arrow', 'spawns', 'impact', 'sweep', 'rules', 'usables', 'effects'].map(f => out + '/src/' + f + '.ts'),
  {strict:true, skipLibCheck:true, target:ts.ScriptTarget.ES2020, module:ts.ModuleKind.CommonJS, outDir:out + '/check'})
const errors = ts.getPreEmitDiagnostics(program)
assert.equal(errors.length, 0, ts.formatDiagnostics(errors, {getCanonicalFileName:f => f, getCurrentDirectory:() => out, getNewLine:() => '\n'}))
program.emit()

const {api, client, timer, db, rules, survey, walk} = require(path.join(world, 'test-module.cjs'))(out)
const {checkUsables, chargesLeft} = require(out + '/check/usables.js')
const S = 1_000_000n, TICK = walk.TICK_MICROS
const entries = checkUsables([...pack.usables, ...words], rules.equipmentSlots), entry = id => entries.get(id)
let clock = 5n * S
const tab = n => client({name:n, isEqual(o) { return o === this }, toHexString() { return 'c0ffee' + n }})
const A = tab('A'), B = tab('B'), seed = survey.seedFor('alpha', 0)
const stamp = () => { for (const c of [A, B]) c.timestamp.microsSinceUnixEpoch = clock }
stamp(); api.joinRoom(A, {roomId:'alpha', intent:'host'}); api.joinRoom(B, {roomId:'alpha', intent:'join'})
const wait = micros => { for (const end = clock + micros; clock < end;) {
  clock += TICK; stamp()
  for (const [table, turn] of [['attackClock', 'attackTurn'], ['shotClock', 'shotTurn'], ['effectClock', 'effectTurn']])
    for (const row of [...db[table].iter()]) api[turn](timer(clock), {clock:row})
} }
const later = micros => { clock += micros; stamp(); wait(TICK) }
const still = key => { for (const t of ['attack', 'hitState', 'hitForce', 'sprint']) db[t].key.delete(key) }
const land = (x, z) => { for (const {key, cx, cz} of survey.windowFor({roomId:'alpha', x, z})) if (!db.chunk.key.find(key))
  db.chunk.insert({key, roomId:'alpha', payload:survey.materialize('alpha', seed, cx, cz)}) }

// 1. A new room has one of each on the ground.
const item = def => [...db.item.iter()].find(i => i.def === def)
for (const id of given) assert(item(id)?.owner === '', `a ${id} lies on the ground of a new room`)
// Level open ground, away from where people arrive (no trap can lie there): nothing between two who stand a few steps apart on it.
const chunks = new Map(), of = (x, z) => { const [cx, cz] = [x, z].map(v => Math.floor(v / survey.size)), k = cx + ':' + cz
  if (!chunks.has(k)) chunks.set(k, survey.materialize('alpha', seed, cx, cz)); return chunks.get(k) }
const height = (x, z) => survey.heightAt(survey.surfaceOf(of(x, z)), x, z)
const clear = (x, z) => !survey.solidCells(of(x, z)).has(x + ',' + z) && !survey.towersOf(of(x, z)).spans.get(x + ',' + z)?.length
const open = (x, z) => { for (let i = -2; i <= 7; i++) for (let j = -2; j <= 8; j++) if (!clear(x + i, z + j) || Math.abs(height(x + i, z + j) - height(x, z)) > .3) return false; return true }
const {x:x0, z:z0} = db.player.identity.find(A.sender); let start
for (let r = 16; r <= 90 && !start; r++) for (let i = -r; i <= r && !start; i++) for (let j = -r; j <= r && !start; j++) if (Math.max(Math.abs(i), Math.abs(j)) === r && open(x0 + i, z0 + j)) start = {x:x0 + i, z:z0 + j}
assert(start, 'there is level open ground near the start')

const player = c => { const who = c.sender, key = 'player:' + who.toHexString(), me = () => db.player.identity.find(who)
  return {key, health:() => me().health, hit:() => db.hitState.key.find(key)?.state,
    set(x, z, health = 3) {
      db.player.identity.update({...me(), x:Math.round(x), z:Math.round(z), health})
      db.explorer.identity.update({...db.explorer.identity.find(who), x:Math.round(x), z:Math.round(z), readyAt:0n, downUntil:0n})
      land(x, z)
      db.motion.identity.update({...db.motion.identity.find(who), x, z, y:0, vy:0, crouch:false, grip:0}); still(key)
    },
    take(def, slot) { const it = item(def); this.set(it.x, it.z); api.pickUp(c, {itemId:it.id}); assert.equal(item(def).owner, who.toHexString(), def + ' is picked up')
      api.moveItem(c, {itemId:it.id, to:slot}); assert.equal(item(def).slot, slot, def + ' goes into ' + slot); return it.id },
    use(slot, aim = {ax:1000, ay:0, az:0}) {
      const it = [...db.item.iter()].find(i => i.owner === who.toHexString() && i.slot === 'quick:' + slot), sequence = me().actionSeq + 1
      api.useIntent(c, {sequence, slot, item:it?.id ?? 0n, ...aim}); const [r] = api.myUse(c); assert.equal(r.sequence, sequence); return r.answer },
    left(id) { const e = entry(db.item.id.find(id).def), row = api.myCharges(c).find(r => r.id === id); return row ? chargesLeft({max:row.max, every:row.every}, row.full, clock) : e.charges }}
}
const a = player(A)
// Somebody of a town, brought here: a player's shots pass other players by, as their arrows do.
for (let i = 0; i < 2400 && ![...db.folk.iter()].some(f => db.npc.key.find(f.key)?.health); i++) {
  clock += TICK; stamp(); const row = db.campClock.roomId.find('alpha'); if (row) api.campTurn(timer(clock), {clock:row}) }
const f = [...db.folk.iter()].find(f => db.npc.key.find(f.key)?.health); assert(f, 'somebody lives in a town')
const b = {key:'npc:' + f.key, health:() => db.npc.key.find(f.key).health, set(x, z, health = 3) {
  land(x, z); db.npc.key.update({...db.npc.key.find(f.key), x:Math.round(x), z:Math.round(z), health})
  db.npcBody.key.update({...db.npcBody.key.find(f.key), x, z, y:0, vy:0, crouch:false, grip:0, readyAt:0n, downUntil:0n}); still(this.key) }}
const beast = db.entity.roomId.find('alpha'); if (beast) db.entity.roomId.update({...beast, health:0})

// 2. Each into its place, then used.
const potion = a.take('potion_healing_draught', 'quick:0'), scroll = a.take('scroll_ember_dart', 'quick:1'),
  knife = a.take('throwing_knife', 'quick:2'), rune = a.take('ember_rune', 'quick:3')
a.take('phoenix_feather', 'amulet')
const at = start, far = {x:start.x, z:start.z + 6}
const span = e => BigInt(Math.round((e.cast + e.recover) * 1e6)) + 2n * TICK
{
  b.set(far.x, far.z); a.set(at.x, at.z, 1); assert.equal(a.use(0), ''); assert.equal(a.health(), 1, 'it takes a moment to drink')
  wait(span(entry('potion_healing_draught'))); assert.deepEqual([a.health(), a.left(potion)], [3, 3], 'two health back, one charge gone')
  later(10n * S); assert.equal(a.left(potion), 4, 'and the charge is back ten seconds after')

  b.set(at.x + 4, at.z); a.set(at.x, at.z); assert.equal(a.use(1), ''); wait(S)
  assert.deepEqual([b.health(), a.left(scroll)], [2, 3], 'the dart hits')
  assert(api.conditionsInMyRoom(A).some(r => r.who === b.key && r.is === 'burning'), 'and sets on fire')
  wait(5n * S); assert(b.health() < 2 && !api.conditionsInMyRoom(A).length, 'which burns, then goes out')

  b.set(at.x + 4, at.z); a.set(at.x, at.z); assert.equal(a.use(2), ''); wait(S)
  assert.deepEqual([b.health(), a.left(knife)], [2, 2], 'the knife hits')

  a.set(x0, z0); assert.equal(a.use(3), 'place', 'no trap where people arrive'); assert.equal(a.left(rune), 1)
  b.set(far.x, far.z); a.set(at.x, at.z); assert.equal(a.use(3), ''); wait(span(entry('ember_rune')) + 2n * S)
  const [laid] = api.trapsInMyRoom(B); assert.equal(laid?.def, 'ember_rune'); assert.equal(a.left(rune), 0)
  assert.equal(a.use(3), 'empty', 'one at a time'); b.set(laid.x, laid.z); wait(S / 2n)
  assert.deepEqual([b.health(), a.health(), api.trapsInMyRoom(B).length], [2, 3, 0], 'it goes off under who steps on it, not under who laid it')
}

// 3. Worn, the feather gets its wearer up once. It needs no hand.
{
  const {hitCharacter, characterOf, sceneOf} = api.inside, t = () => timer(clock)
  const fell = () => { a.set(at.x, at.z, 1); hitCharacter(t(), characterOf(t(), a.key), 5, sceneOf(t(), 'alpha').land, {who:b.key, impact:0, cause:'swing', weapon:'sword', from:{x:at.x + 1, z:at.z}}) }
  later(60n * S); fell(); assert.deepEqual([a.health(), a.hit()], [2, 'knockdown'], 'down for a moment, with two health')
  later(60n * S); fell(); assert.equal(a.health(), 0, 'not again a minute later')
  later(1800n * S); fell(); assert.equal(a.health(), 2, 'and again after half an hour')
}

// 4. Somebody of a town throws a knife by the same path, if handed one.
{
  assert(![...db.item.iter()].some(i => i.owner.startsWith('npc:') && entries.has(i.def)), 'nobody in the towns has any yet: that is a balance change')
  for (const i of [...db.item.iter()]) if (i.owner === b.key) db.item.id.delete(i.id)
  const mine = db.item.insert({...db.item.id.find(knife), id:0n, owner:b.key, slot:'quick:0', scope:'alpha'})
  b.set(at.x, at.z); a.set(far.x, far.z)
  assert.equal(api.inside.perform(timer(clock), api.inside.characterOf(timer(clock), b.key), {act:'use', slot:0, ax:1000, ay:0, az:0}), '')
  wait(S); assert.equal(chargesLeft({max:3, every:5n * S}, db.usableCharge.id.find('item:' + mine.id).full, clock), 2, 'one of its three is gone')
}

// 5. What an item leaves on the floor is drawn from fieldsInMyRoom, for everybody alike: its kind, its size, whose it is and when it ends.
const areas = [...entries.values()].filter(leaves)
{
  assert(!areas.length || api.fieldsInMyRoom, 'an item leaves an area, and this engine tells nobody where')
  const near = (a, b, by, why) => assert(Math.abs(a - b) <= by, `${why}: ${a}, not ${b}`), secs = micros => Number(micros) / 1e6
  const whole = () => { for (const t of ['condition', 'field', 'projectile', 'flight', 'spark', 'left', 'usableCharge']) for (const r of [...db[t]?.iter() ?? []]) db[t].id.delete(r.id) }
  for (const e of areas) {
    for (const i of [...db.item.iter()]) if (i.owner === A.sender.toHexString() && i.slot === 'quick:0') db.item.id.delete(i.id)
    later(120n * S); whole(); b.set(at.x + 4, at.z); a.set(at.x, at.z)
    db.item.insert({...db.item.id.find(potion) ?? [...db.item.iter()][0], id:0n, def:e.id, owner:A.sender.toHexString(), slot:'quick:0', scope:'alpha'})
    const seen = new Map(), friend = e.form.who === 'friends'
    const aim = friend || zoneIn(e) && e.form.kind === 'lob' ? {ax:900, ay:-436, az:0} : {ax:1000, ay:0, az:0}
    assert.equal(a.use(0, aim), '', `${e.id} is used`)
    for (let i = 0; i < 200; i++) { wait(TICK)
      const rows = api.fieldsInMyRoom(B); assert.deepEqual(rows, api.fieldsInMyRoom(A), `${e.id}: both see the same`)
      for (const r of rows) if (r.def === e.id && !seen.has(r.kind)) seen.set(r.kind, {...r, from:clock}) }
    const {form:f} = e, zone = zoneIn(e), kinds = [...(['spot', 'line', 'aura'].includes(f.kind) ? [f.kind] : []), ...(zone ? ['zone'] : [])]
    assert.deepEqual([...seen.keys()].sort(), kinds.sort(), `${e.id} leaves ${kinds.join(' and ')}`)
    for (const r of seen.values()) {
      const why = `${e.id}'s ${r.kind}`, slack = .2
      assert.equal(r.who, a.key, why)
      if (r.kind === 'zone') { near(r.radius, zone.radius, 1e-6, why + ' radius'); near(secs(r.until - r.from), zone.seconds, slack, why + ' time') }
      else if (r.kind === 'line') { near(r.length, f.length, 1e-6, why + ' length'); near(secs(r.until - r.from), f.seconds, slack, why + ' time') }
      else { near(r.radius, f.radius, 1e-6, why + ' radius'); near(secs(r.until - r.from), r.kind === 'spot' ? f.delay : f.seconds, slack, why + ' time') }
      if (r.kind === 'spot') near(secs(r.at - r.from), f.delay, slack, why + ' going off')
    }
  }
}
console.log(`PASS usables: ${given.length} in the game, one of each on a new room's ground; a potion, a scroll, a knife and a trap used and coming back, the feather once in half an hour, and a town's own throws a knife the same way${areas.length ? `; ${areas.length} areas drawn as big and as long as they are` : ''}`)
