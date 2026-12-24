// node server/fall.test.cjs ENGINE_CHECKOUT
// The pinned engine's real reducers over in-memory tables (its
// network/world/test-module.cjs), with this game's rules, world pack and tile
// catalog, for the falls John asked for (fall in rules.ts): what a drop of each
// height takes from a player, that a jump takes nothing and a slide down the
// tower's wall or a feathered drop less, that whoever is landed on goes down and takes it instead,
// once, and that a player and one of a town's people fall alike when the
// upper floor of a town hall is broken under them, by the doing of who broke it.
// From its roof, with every floor below broken too, they fall far enough to show what
// on-foot.cjs takes for a fall and what it doesn't, for the tests that watch people walk.
// The engine's own landing.test.cjs and towns-collapse.test.cjs cover the rest.
// The checkout needs network/world/node_modules (ci/engine.sh).
'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const engine = path.resolve(process.argv[2] || '')
const world = path.join(engine, 'network/world')
assert(fs.existsSync(path.join(world, 'test-module.cjs')), 'usage: node server/fall.test.cjs ENGINE_CHECKOUT')
const game = path.join(__dirname, '..')
const lock = JSON.parse(fs.readFileSync(path.join(game, 'staging/static-void-package.lock.json'), 'utf8'))
const oldLand = require('./levelled.cjs')(require('./legacy-world.cjs')(path.join(game, lock.world))) // rooms begun before natural land
const ts = require(path.join(world, 'node_modules/typescript'))

const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pn-fall-'))
process.on('exit', () => fs.rmSync(out, {recursive:true, force:true}))
require(path.join(world, 'stage.cjs')).stage(out, {rules:path.join(game, lock.rules),
  world:oldLand, catalog:path.join(game, lock.tiles)})
const program = ts.createProgram(['survey', 'walk', 'items', 'arrow', 'spawns', 'impact', 'sweep', 'rules', 'masonry', 'towns'].map(f => out + '/src/' + f + '.ts'),
  {strict:true, skipLibCheck:true, target:ts.ScriptTarget.ES2020, module:ts.ModuleKind.CommonJS, outDir:out + '/check'})
const errors = ts.getPreEmitDiagnostics(program)
assert.equal(errors.length, 0, ts.formatDiagnostics(errors, {getCanonicalFileName:f => f, getCurrentDirectory:() => out, getNewLine:() => '\n'}))
program.emit()

const {api, client, timer, db, rolls, rules, survey, walk} = require(path.join(world, 'test-module.cjs'))(out)
const {JUMP, HOLD, SPRINT, TICK_MICROS} = walk, {SECTION, unpackBlocks} = require(out + '/check/masonry.js'), pack = JSON.parse(fs.readFileSync(oldLand, 'utf8'))
let clock = 5_000_000n
const tab = n => { const c = client({name:n, isEqual(o) { return o === this }, toHexString() { return 'c0ffee' + n }}); c.timestamp.microsSinceUnixEpoch = clock; return c }
const seed = survey.seedFor('alpha', 0), ids = {A:tab('A'), B:tab('B')}
api.joinRoom(ids.A, {roomId:'alpha', intent:'host'}); api.joinRoom(ids.B, {roomId:'alpha', intent:'join'})
const player = c => {
  const id = c.sender, key = 'player:' + id.toHexString(), body = () => db.motion.identity.find(id)
  return {key, body, health:() => db.player.identity.find(id).health, hit:() => db.hitState.key.find(key),
    walk(act = 0, mz = 0) { c.timestamp.microsSinceUnixEpoch = clock; api.stepIntent(c, {sequence:body().sequence + 1, mx:0, mz, act}) },
    // Put them somewhere, whole and at rest, with the land about it streamed in.
    set(at, vy = 0) {
      const x = Math.round(at.x), z = Math.round(at.z)
      db.player.identity.update({...db.player.identity.find(id), x, z, health:3}); db.explorer.identity.update({...db.explorer.identity.find(id), x, z, downUntil:0n})
      db.motion.identity.update({...body(), ...at, vy, crouch:false, grip:0}); db.hitState.key.delete(key)
      for (const {key, cx, cz} of survey.windowFor({roomId:'alpha', x, z})) if (!db.chunk.key.find(key)) db.chunk.insert({key, roomId:'alpha', payload:survey.materialize('alpha', seed, cx, cz)})
    }}
}
const A = player(ids.A), B = player(ids.B), next = () => { clock += TICK_MICROS }
/** Until they are down: how many ticks it took. */
const down = (c, act = 0, mz = 0) => { let n = 0; do { next(); c.walk(act, mz) } while (c.body().vy && ++n < 400); assert(n < 400, 'they land'); return n }

// ---- 1. On open ground before the tower, and down its wall ----
const chunks = new Map(), of = (x, z) => {
  const [cx, cz] = [x, z].map(v => Math.floor(v / survey.size)), key = cx + ':' + cz
  if (!chunks.has(key)) chunks.set(key, survey.materialize('alpha', seed, cx, cz))
  return chunks.get(key)
}
const name = pack.structures.find(s => s.tower).name
let r
for (let x = -32; x < 32 && !r; x += survey.size) for (let z = -32; z < 32 && !r; z += survey.size) r = survey.towersOf(of(x, z)).regions.find(r => r.name === name)
assert(r, 'the tower stands near the start')
const spans = (x, z) => survey.towersOf(of(x, z)).spans.get(x + ',' + z) ?? []
const plain = x => {
  let top = r.base
  for (const s of spans(x, r.maxZ).filter(s => !s.climb && !s.ramp).sort((a, b) => a.lo - b.lo)) if (s.lo === top) top = s.hi
  return top - r.base >= 6 && [1, 2, 3].every(d => !survey.solidCells(of(x, r.maxZ + d)).has(x + ',' + (r.maxZ + d)) && !spans(x, r.maxZ + d).length)
}
const wall = Array.from({length:r.maxX - r.minX - 1}, (_, i) => r.minX + 1 + i).find(plain), OFF = 60
assert(wall !== undefined, 'the tower has a plain outer wall with open ground before it')
const spot = {x:wall, z:r.maxZ + 3}, away = {x:wall + OFF, z:r.maxZ + 3, y:0}
A.set({...spot, y:0}); down(A); for (let i = 0; i < 5; i++) { next(); A.walk() }
const floor = A.body().y, over = h => ({...spot, y:floor + h}), took = []
B.set(away)
for (let h = 1; h <= 12; h++) { A.set(over(h), -1 / 4096); down(A); took.push(3 - A.health()); }
assert.deepEqual(took, [0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3], 'what a drop of one to twelve cubes takes')
A.set(over(0)); next(); A.walk(JUMP); down(A); assert.equal(A.health(), 3, 'a jump takes nothing')
// Each client hears the air past whoever falls or feathers by what it is told here,
// themselves and everybody else alike (StaticVoidMovementSounds). The rule told is
// this game's own, and prices the fastest each drop above gets as the server does.
const told = api.fallRulesView(ids.B); assert.deepEqual(told, [{...rules.fall}], 'the fall rule clients are told')
const takes = speed => Math.floor(told[0].damage * Math.min(1, Math.max(0, speed - told[0].safe) / (told[0].full - told[0].safe)) ** told[0].curve + .5)
const rushed = took.map((_, i) => { let fastest = 0; A.set(over(i + 1), -1 / 4096); do { next(); A.walk(); fastest = Math.max(fastest, -A.body().vy) } while (A.body().vy); return takes(fastest) })
assert.deepEqual(rushed, took, 'air is heard past exactly the drops that hurt')
// Feathering, both clients are told alike how much of it is used up, which grows only while it is done.
A.set(over(6), -1 / 4096); const used = [0, HOLD, HOLD, 0].map(act => { next(); A.walk(act); return [ids.A, ids.B].map(c => api.feathersInMyRoom(c).find(r => r.key === A.key)?.used ?? 0) })
assert.deepEqual(used, [[0, 0], [1, 1], [2, 2], [2, 2]], 'feathering as each client is told it')
down(A)
// With Space held the same drops are slower, and take less or the same.
const floated = took.map((_, i) => { A.set(over(i + 1), -1 / 4096); down(A, HOLD); return 3 - A.health() })
assert(floated.every((n, i) => n <= took[i]) && floated[5] === 0 && floated[9] < took[9], 'feathered they take less: ' + floated)
// Straight up as high as they get with these held, and let go of at the top.
const highest = keys => { const at = keys & SPRINT ? {x:wall, z:r.maxZ + 1, y:floor} : over(0); A.set(at); next(); A.walk(JUMP | keys, keys & SPRINT ? -1000 : 0)
  while (A.body().vy > 0) { next(); A.walk(keys, keys & SPRINT ? -1000 : 0) }
  const up = A.body().y - floor; down(A); return {up:+up.toFixed(2), harm:3 - A.health()} }
const tops = {space:highest(HOLD), shift:highest(SPRINT), both:highest(HOLD | SPRINT)}
assert(tops.space.harm === 0 && tops.shift.harm === 0, 'the highest jump with either held hurts nobody: ' + JSON.stringify(tops))
A.set({x:wall, z:r.maxZ + 1, y:floor + 6}, -1 / 4096); down(A); const free = 3 - A.health()
A.set({x:wall, z:r.maxZ + 1, y:floor + 6}, -1 / 4096); down(A, SPRINT, -1000); const slid = 3 - A.health()
assert(free === 1 && slid < free, `down the wall takes less: ${slid} against ${free}`)

// ---- 2. On somebody ----
for (const [h, harm] of [[2.5, 0], [6, 1]]) {
  B.set(over(0)); A.set(over(h), -1 / 4096)
  for (let i = 0; i < 30; i++) { next(); A.walk() }
  assert.deepEqual([B.hit()?.state, B.hit()?.cause, B.hit()?.by, 3 - B.health(), A.health()], ['knockdown', 'landing', A.key.slice(7), harm, 3], `from ${h} cubes, once, and the one who lands unhurt: ` + JSON.stringify([B.hit(), B.health()], (_, v) => typeof v === 'bigint' ? '' : v))
}

// ---- 3. An upper floor that is broken under them ----
const run = seconds => {
  for (let i = 0; i < seconds * 20; i++) {
    next(); while (rolls.length < 64) rolls.push(.01)
    for (const c of [A, B]) if (c.body().vy) c.walk()
    if (i % 2) api.campTurn(timer(clock), {clock:db.campClock.roomId.find('alpha')})
  }
}
A.set(away); B.set({...away, x:away.x + 3}); run(3)
const town = [...db.town.iter()][0], hall = [...db.townWork.iter()].find(w => w.town === town.key && w.name === pack.towns.hall && w.finished), plan = unpackBlocks(db.townPlan.key.find(hall.key).blocks)
const state = plan.map((_, i) => db.townBlocks.key.find(hall.key + '/' + Math.floor(i / SECTION))?.state[i % SECTION] ?? '0'), columns = new Map()
plan.forEach((b, i) => { if (state[i] === '0') return; const k = b.x + ',' + b.z, {lo, hi} = survey.spanOf(b); columns.set(k, [...columns.get(k) ?? [], {lo, hi, b}]) })
// The longest way down there is in the hall, from a floor with room to stand on it.
let best
for (const all of columns.values()) { all.sort((p, q) => p.lo - q.lo); all.forEach((s, i) => {
  if (!i || all[i + 1] && all[i + 1].lo - s.hi < 2) return
  if (all[i - 1].hi - all[i - 1].lo > .5) return   // floor boards, not a stair
  const fall = s.hi - all[i - 1].hi; if (fall > (best?.fall ?? 3)) best = {fall, x:s.b.x, z:s.b.z, y:s.hi, mid:(s.lo + s.hi) / 2, to:all[i - 1].hi}
}) }
assert(best, 'the hall has an upper floor')
const f = [...db.folk.iter()].find(f => f.town === town.key && db.npc.key.find(f.key)?.health), broken = db.townBlocks, rows = [...broken.iter()].map(b => ({...b}))
for (const t of ['folk', 'town']) for (const row of [...db[t].iter()]) db[t].key.update({...row, nextAt:clock + 900_000_000n})   // nobody mends or strolls by
const npc = {key:'npc:' + f.key, body:() => db.npcBody.key.find(f.key), health:() => db.npc.key.find(f.key)?.health ?? 0, hit:() => db.hitState.key.find('npc:' + f.key),
  set(at) { db.npc.key.update({...db.npc.key.find(f.key), x:at.x, z:at.z, health:3}); db.npcBody.key.update({...db.npcBody.key.find(f.key), ...at, vy:0, crouch:false, grip:0, readyAt:0n, downUntil:0n}) }}
const harms = []
for (const c of [B, npc]) {
  for (const row of rows) broken.key.update(row)
  { const was = db.townWork.key.find(hall.key); db.townWork.key.update({...was, stamp:was.stamp + 1n}) }
  B.set({...away, x:away.x + 3}); npc.set({...away, x:away.x + 6}); c.set({x:best.x, z:best.z, y:best.y})
  const t = {...timer(clock), timestamp:{microsSinceUnixEpoch:clock}}, {people, sceneOf} = api.inside
  people.breach(t, {key:A.key, faction:'', sparing:false}, {x:best.x, y:best.mid, z:best.z}, {blows:35, burst:.2}, sceneOf(t, 'alpha', true))
  assert(c.body().y === best.y && c.body().vy < 0 && c.health() === 3, 'they are where the floor was, and start to fall')
  const seen = new Set(); for (let i = 0; i < 40; i++) { run(.1); seen.add(c.body().y) }
  assert(seen.size > 3 && Math.abs(c.body().y - best.to) < .01, 'down to what is under it, and not at once: ' + [...seen]); harms.push(3 - c.health())
  if (harms.at(-1)) assert.deepEqual([c.hit().cause, c.hit().by], ['fall', A.key.slice(7)])
}
assert(harms[0] === harms[1] && harms[0] === took[Math.floor(best.fall) - 1], `a player and an NPC alike, as from anywhere that high: ${harms} from ${best.fall}`)

// ---- 4. From higher up, as the tests that watch people walk see it ----
const follows = require('./on-foot.cjs')(walk), highs = []
let high   // the most of thin floors over one another, with a storey's room over each
for (const all of columns.values()) {
  if (all.length < 3 || all.some((s, i) => i && (s.hi - s.lo > .5 || s.lo - all[i - 1].hi < 2))) continue
  const fall = all.at(-1).hi - all[0].hi; if (fall > (high?.fall ?? 6)) high = {fall, x:all[0].b.x, z:all[0].b.z, y:all.at(-1).hi, to:all[0].hi, break:all.slice(1).map(s => (s.lo + s.hi) / 2)}
}
assert(high, 'the hall has two floors over its ground floor somewhere')
for (const c of [B, npc]) {
  const whole = () => { for (const row of rows) broken.key.update(row); const was = db.townWork.key.find(hall.key); db.townWork.key.update({...was, stamp:was.stamp + 1n}) }
  const now = () => ({...timer(clock), timestamp:{microsSinceUnixEpoch:clock}}), seen = () => { const {columns} = api.inside.sceneOf(now(), 'alpha', true); return (x, z) => columns(x, z) }
  whole()
  B.set({...away, x:away.x + 3}); npc.set({...away, x:away.x + 6}); c.set({x:high.x, z:high.z, y:high.y})
  const look = () => ({...c.body(), floorless:!!db.toppled.key.find(c.key)}), looks = [look()]
  for (const y of high.break) { const t = now(); api.inside.people.breach(t, {key:A.key, faction:'', sparing:false}, {x:high.x, y, z:high.z}, {blows:35, burst:.2}, api.inside.sceneOf(t, 'alpha', true)) }
  const gone = seen(); looks.push(look()); while (looks.at(-1).vy && looks.length < 40) { run(.1); looks.push(look()) }
  assert(Math.abs(looks.at(-1).y - high.to) < .01, 'all the way down: ' + looks.map(l => l.y))
  const pairs = looks.slice(1).map((at, i) => [looks[i], at]), far = pairs.filter(([p, q]) => p.y - q.y >= 1.2)
  for (const [p, q] of pairs) assert.equal(follows(p, q, gone), undefined)
  const [p, q] = far.find(([, q]) => q.vy) ?? []; assert(p, 'further in a look than anybody on their feet: ' + looks.map(l => l.y)); highs.push(Math.max(...far.map(([p, q]) => p.y - q.y)))
  // The same step is wrong for somebody whose floor is still there, at rest, further or less far than their speed takes them, sideways or up.
  assert.match(follows({...p, floorless:false}, q, gone), /on foot/); assert.match(follows({...p, vy:0}, q, gone), /on foot/)
  assert.match(follows(p, {...q, y:q.y - .1}, gone), /falling/); assert.match(follows({...p, vy:p.vy - 2}, q, gone), /falling/); assert.match(follows(p, {...q, vy:p.vy}, gone), /falling/)
  assert.match(follows(p, {...q, x:q.x + 4}, gone), /on foot/); assert.match(follows(q, p, gone), /on foot/)
  // Through a floor that stands, or at rest in the air.
  assert.match(follows(p, {...q, vy:0}, gone), /on nothing/); whole()
  const mid = high.break[0] + (p.y - q.y) / 2; assert.match(follows({...p, y:mid}, {...q, y:mid - p.y + q.y}, seen()), /through a floor/)
}

console.log(`PASS fall: a drop of 1 to 12 cubes takes ${took.join(' ')} of a player's 3, or ${floated.join(' ')} feathered, a jump nothing, one with Space and Shift held and let go of at the top, ${tops.both.up} up, ${tops.both.harm}, six cubes down the tower's wall ${slid} for ${free}; whoever is landed on goes down and takes it, once; a hall's floor broken ${best.fall} up drops a player and one of the town alike, for ${harms[0]}`)
