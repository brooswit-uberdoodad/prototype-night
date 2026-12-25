// node server/wallrun.test.cjs ENGINE_CHECKOUT
// The pinned engine's real reducers over in-memory tables (its
// network/world/test-module.cjs), with this game's rules, world pack and tile
// catalog, for the wallrun John asked for (wallrun and skills in rules.ts):
// beside a plain outer wall of the tower a jump with Shift held goes higher and
// comes down slower for the seconds the rules give, with a way asked for or
// none, letting go stops the count, only landing gives the time back, and it is
// no way up a tall wall. Press Space with more than a second left, and a second of the
// time goes on a leap (walljump there): up off a run, straight out off a slide,
// whichever way is asked for. All of it takes both hands free: a
// sword or a shield drawn on the way ends it. Nobody in the world pack has any.
// And feathering (feather there): Space held in the air falls slower, for time of
// its own, with no wall and whatever is drawn, and goes with a wallrun.
// The engine's own wallrun.test.cjs covers the rest, NPCs that do included.
// The checkout needs network/world/node_modules (ci/engine.sh).
'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const engine = path.resolve(process.argv[2] || '')
const world = path.join(engine, 'network/world')
assert(fs.existsSync(path.join(world, 'test-module.cjs')), 'usage: node server/wallrun.test.cjs ENGINE_CHECKOUT')
const game = path.join(__dirname, '..')
const lock = JSON.parse(fs.readFileSync(path.join(game, 'staging/static-void-package.lock.json'), 'utf8'))
const ts = require(path.join(world, 'node_modules/typescript'))

const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pn-wallrun-'))
require(path.join(world, 'stage.cjs')).stage(out, {rules:path.join(game, lock.rules),
  world:require('./legacy-world.cjs')(path.join(game, lock.world)), catalog:path.join(game, lock.tiles)})
const program = ts.createProgram(['survey', 'walk', 'items', 'arrow', 'spawns', 'impact', 'sweep', 'rules'].map(f => out + '/src/' + f + '.ts'),
  {strict:true, skipLibCheck:true, target:ts.ScriptTarget.ES2020, module:ts.ModuleKind.CommonJS, outDir:out + '/check'})
const errors = ts.getPreEmitDiagnostics(program)
assert.equal(errors.length, 0, ts.formatDiagnostics(errors, {getCanonicalFileName:f => f, getCurrentDirectory:() => out, getNewLine:() => '\n'}))
program.emit()

const {api, client, db, rules, survey, walk, timer} = require(path.join(world, 'test-module.cjs'))(out)
const {JUMP, HOLD, SPRINT, TICK_MICROS, TICK_SECONDS, cellOf} = walk
const seconds = rules.skills.wallrun, all = Math.round(seconds / TICK_SECONDS)
assert.deepEqual([...api.wallrunRulesView({db})].map(r => r.seconds), [seconds], 'every client is told the seconds')
const airs = Math.round(rules.skills.feather / TICK_SECONDS)
assert.deepEqual([...api.featherRulesView({db})].map(r => r.seconds), [rules.skills.feather], 'and of feathering')
const leap = rules.wallrun.walljump, SECOND = Math.round(1 / TICK_SECONDS)
assert.deepEqual([...api.walljumpRulesView({db})].map(({up, out, push, grace}) => ({up, out, push, grace})),
  [{...leap, push:Math.round(leap.push / TICK_SECONDS), grace:Math.round(leap.grace / TICK_SECONDS)}], 'and the numbers of a leap, its times in ticks')

// Of those the pack puts in the world only the towns' Rogues have any (rogue.test.cjs).
const pack = JSON.parse(fs.readFileSync(require('./legacy-world.cjs')(path.join(game, lock.world)), 'utf8'))
const units = pack.towns.towns.flatMap(t => [...t.units, ...t.called ?? []])
assert(units.length, 'the towns have people')
assert(units.every(u => u.creature.endsWith('-rogue') || (!u.skills?.wallrun && !u.skills?.feather)), 'nobody but a Rogue wallruns or feathers')

const p = client({name:'A', isEqual(o) { return o === this }, toHexString() { return 'c0ffeeA' }})
let clock = 5_000_000n, sequence = 0
p.timestamp.microsSinceUnixEpoch = clock
api.joinRoom(p, {roomId:'alpha', intent:'host'})
const at = () => db.motion.identity.find(p.sender)
const used = () => [...api.myWallrun({db, sender:p.sender})][0]?.used ?? 0
const floated = () => [...api.myFeather({db, sender:p.sender})][0]?.used ?? 0
const ride = () => [...api.wallrideInMyRoom({db, sender:p.sender})][0]?.ride ?? 0

// A plain stretch of the tower's outer wall, taller than any jump, open ground before it.
const seed = survey.seedFor('alpha', 0), chunks = new Map()
const of = (x, z) => {
  const [cx, cz] = [x, z].map(v => Math.floor(v / survey.size)), key = cx + ':' + cz
  if (!chunks.has(key)) chunks.set(key, survey.materialize('alpha', seed, cx, cz))
  return chunks.get(key)
}
const name = pack.structures.find(s => s.tower).name
let r
for (let x = -32; x < 32 && !r; x += survey.size) for (let z = -32; z < 32 && !r; z += survey.size)
  r = survey.towersOf(of(x, z)).regions.find(r => r.name === name)
assert(r, 'the tower stands near the start')
const spans = (x, z) => survey.towersOf(of(x, z)).spans.get(x + ',' + z) ?? []
const plain = x => {
  let top = r.base
  for (const s of spans(x, r.maxZ).filter(s => !s.climb && !s.ramp).sort((a, b) => a.lo - b.lo)) if (s.lo === top) top = s.hi
  return top - r.base >= 6 && !survey.solidCells(of(x, r.maxZ + 1)).has(x + ',' + (r.maxZ + 1)) && !spans(x, r.maxZ + 1).length
}
const wall = Array.from({length:r.maxX - r.minX - 1}, (_, i) => r.minX + 1 + i).find(plain)
assert(wall !== undefined, 'the tower has a plain outer wall')

const tick = (act, mz = -1000, mx = 0) => {
  p.timestamp.microsSinceUnixEpoch = clock += TICK_MICROS
  api.stepIntent(p, {sequence:++sequence, mx, mz, act})
  return at()
}
// Put them on the ground in front of it, with the land about it streamed in.
const stand = () => {
  const x = wall, z = r.maxZ + 1
  api.stepIntent(p, {sequence:++sequence, mx:0, mz:0, act:0})
  db.motion.identity.update({...at(), x, z, y:0, vy:0, crouch:false, grip:0})
  // Whole again: a long fall down the wall hurts (server/fall.test.cjs).
  db.player.identity.update({...db.player.identity.find(p.sender), x, z, health:3})
  for (const {key, cx, cz} of survey.windowFor({roomId:'alpha', x, z}))
    if (!db.chunk.key.find(key)) db.chunk.insert({key, roomId:'alpha', payload:survey.materialize('alpha', seed, cx, cz)})
  for (let i = 0; i < 10; i++) tick(0)
  assert.equal(at().vy, 0, 'on the ground')
  assert.equal(used() + floated(), 0, 'with all its time')
  return at().y
}
// One jump to the landing, with whatever keys says held (act bits) and a push
// into the wall unless mz says otherwise.
const jump = (from, keys, mz) => {
  let high = 0, ticks = 0
  aloft = 0
  do { const m = tick((ticks ? 0 : JUMP) | keys, mz); high = Math.max(high, m.y - from); ticks++; most = Math.max(most, used()); aloft = Math.max(aloft, floated()) }
  while (at().vy !== 0 && ticks < 400)
  assert(ticks < 400, 'it lands')
  return {high, ticks}
}
let most = 0, aloft = 0
const floor = stand()
const let_go = jump(floor, 0)
assert.equal(most + aloft, 0, 'a jump alone uses none, of either')
const held = jump(floor, SPRINT)
assert(most > 0 && most <= all, 'with Shift held one does: ' + most)
assert(held.high > let_go.high * 1.5 && held.ticks > let_go.ticks * 1.5, `higher and longer: ${JSON.stringify({held, let_go})}`)
assert(cellOf(at().z) === r.maxZ + 1, 'and is still outside the wall')
assert.deepEqual(jump(floor, SPRINT, 0), held, 'and just as high with no way asked for')
assert.equal(aloft, 0, 'on none of the feathering')
assert.equal(used(), 0, 'landing gives it all back')

// Feathering, turned away from the wall and moving nowhere: higher and longer.
// Ticks of it are all but the one that leaves the ground and the one that lands.
const float = jump(floor, HOLD, 0)
assert(float.high > let_go.high * 1.5 && float.ticks > let_go.ticks * 1.5, `Space held, higher and longer: ${JSON.stringify({float, let_go})}`)
assert(aloft >= float.ticks - 2 && aloft < airs, `all the way, ${aloft} ticks`)
assert.equal(floated(), 0, 'landing gives that back too')
most = 0
const both = jump(floor, SPRINT | HOLD, 0)
assert(both.high > held.high + 1 && both.high > float.high + 1, 'with Shift as well, higher than with either: ' + JSON.stringify({both, held, float}))
assert(most > 0 && aloft > 0, 'each on its own time')
// A long fall out in the open, put back up near the ground until all of it is
// used; then it falls as anybody does.
{
  stand()
  db.motion.identity.update({...at(), z:r.maxZ + 3, y:floor + 8, vy:-1})
  let n = 0
  while (floated() < airs && n++ < 600) {
    if (at().y < floor + 4) db.motion.identity.update({...at(), y:floor + 8, vy:-1})
    tick(HOLD, 0)
    if (n === 5) { const kept = floated(); tick(0, 0); assert.equal(floated(), kept, 'let go, the count stands still') }
  }
  db.motion.identity.update({...at(), y:floor + 8, vy:-1})
  assert.equal(tick(HOLD, 0).vy, -1 - walk.GRAVITY * TICK_SECONDS, 'used up it falls at full gravity')
  assert.equal(floated(), airs, 'no more than there is')
}

// Down a long wall it runs out after just those seconds. Tapped, it lasts through
// the gaps. The tower isn't tall enough for that: near its foot, the
// first few times, the walker goes on from further up.
const fall = (hold, from = 0) => {
  stand()
  db.motion.identity.update({...at(), y:floor + 8, vy:-1})
  while (used() < from) { if (at().y < floor + 4) db.motion.identity.update({...at(), y:floor + 8}); tick(SPRINT) }
  let n = 0, last = used(), rests = 0, again = 5
  while (at().vy !== 0 && n < 600) {
    const on = hold(n++)
    tick(on ? SPRINT : 0)
    if (at().vy === 0) break
    if (at().y < floor + 2 && again) { again--; db.motion.identity.update({...at(), y:floor + 8}) }
    if (!on) { assert.equal(used(), last, 'let go, the count stands still'); rests++ }
    assert(used() >= last && used() <= all, 'never given back in the air')
    last = used()
  }
  assert.equal(used(), 0, 'landing gives it back')
  return {n, last, rests}
}
const through = fall(() => true), tapped = fall(n => n % 4 < 2, all - SECOND)
assert.equal(through.last, all, 'all of it is used: ' + JSON.stringify(through))
assert(tapped.rests > 5 && tapped.last > all - SECOND, 'tapped: ' + JSON.stringify(tapped))

// A leap: against the wall with so much of the time used, then a fresh press of
// Space, unless press says otherwise. Coming
// down beside it they slide; two ticks of sprinting along it and they run
// (from a little back, to stay beside the same bit of it).
let risen
const off = (spent, mz, kept = 0, along = 0, press = JUMP | HOLD) => {
  stand()
  db.motion.identity.update({...at(), x:wall - Math.sign(along) * .4, y:floor + 5, vy:-1})
  while (used() < spent) {
    if (at().y < floor + 4) db.motion.identity.update({...at(), y:floor + 5})
    const go = along && spent - used() <= 2
    tick(SPRINT, along ? 0 : -1000, go ? along : 0)
  }
  assert.equal(used(), spent)
  assert.equal(ride() % 4, along ? walk.RUN : walk.SLIDE, along ? 'a run' : 'a slide')
  const from = at(), first = tick(kept | press, mz, along), cost = used() - spent
  let last = first, high = first.y, out = first.z
  for (let i = 1; i < Math.round(leap.push / TICK_SECONDS); i++) { last = tick(0, 0); out = last.z }
  while (at().vy > 0) high = Math.max(high, tick(0, 0).y)
  const after = used()
  return {cost, up:high - from.y, out:out - from.z, more:after - spent - cost, along:first.x - from.x}
}
const away = off(10, 1000)
assert.equal(away.cost, SECOND, 'a leap costs one second: ' + JSON.stringify(away))
assert.equal(away.more, 0, 'once')
assert(Math.abs(away.out - leap.out * leap.push) < .05 && away.up <= 0, 'straight out off a slide: ' + JSON.stringify(away))
for (const [why, mz] of [['toward the wall', -1000], ['no way', 0]]) assert.deepEqual(off(10, mz), away, `the same with ${why} asked for`)
for (const along of [-1000, 1000]) {
  const up = off(10, 0, 0, along)
  assert.equal(up.cost, SECOND, 'and off a run: ' + JSON.stringify(up))
  assert(up.up > 1 && up.out === 0 && Math.sign(up.along) === Math.sign(along) && up.more === 0, 'up and on along the wall, not out: ' + JSON.stringify(up))
  risen = up
}
for (const along of [0, 1000]) {
  assert.equal(off(all - SECOND - 1, 1000, 0, along).cost, SECOND, 'with just over a second left')
  const none = off(all - SECOND, 0, 0, along)
  assert(none.cost === 0 && none.up <= 0 && none.out === 0, 'no leap with exactly a second left: ' + JSON.stringify(none))
}
// With Shift held on it is the same leap, and Shift let go of without a press is none.
const shifted = off(10, 1000, SPRINT)
assert(shifted.cost === SECOND && shifted.out === away.out, 'a leap with Shift held is the same: ' + JSON.stringify(shifted))
for (const along of [0, 1000]) for (const [why, keys] of [['', 0], [' with Space held since before', HOLD]]) {
  const none = off(10, 0, 0, along, keys)
  assert(none.cost === 0 && none.up <= 0 && none.out === 0, `letting go of Shift${why} only falls: ` + JSON.stringify(none))
}

// Free hands: with an armed kit selected there is no wallrun or leap.
// Swapping to it on the way ends both; selecting the empty kit lets it resume.
const put = (def, slot) => {
  const it = [...db.item.iter()].find(i => i.def === def && i.owner === '')
  assert(it, `a ${def} lies on the ground`)
  db.item.id.update({...it, owner:p.sender.toHexString(), slot, x:0, z:0})
  return it.id
}
const free = () => db.stance.identity.find(p.sender).handsFree
const select = (kit, on) => {
  api.setKit(p, {kit: on ? kit : 1 - kit})
  assert.equal(free(), false, 'no hand for a wall while it is drawn, or still being put away')
  if (on) return
  // Until it is put away (server/rules.ts hold), in ticks of the hands' clock.
  for (let row, i = 0; i < 40 && (row = db.gearClock.roomId.find('alpha')); i++) {
    p.timestamp.microsSinceUnixEpoch = clock += TICK_MICROS
    api.gearTurn(timer(clock), {clock:row})
  }
  assert.equal(free(), true, 'put away')
}
for (const [kit, what, def, slot] of [[0, 'a sword', 'sword', 'kit0.mainHand'], [1, 'only a shield', 'shield', 'kit1.offHand']]) {
  api.setKit(p, {kit:1-kit}) // start with the empty set; equip the other one
  const item = put(def, slot)
  select(kit, true)
  stand(); most = 0
  const busy = jump(floor, SPRINT)
  assert(most === 0 && busy.high === let_go.high && busy.ticks === let_go.ticks, `no wallrun with ${what} drawn: ` + JSON.stringify(busy))
  assert.deepEqual(jump(floor, HOLD, 0), float, `but feathering with ${what} drawn is the same`)
  select(kit, false)
  stand()
  db.motion.identity.update({...at(), y:floor + 6, vy:-1})
  for (let i = 0; i < 5; i++) tick(SPRINT)
  assert.equal(used(), 5, 'the empty kit permits wallrunning')
  select(kit, true)
  const before = at(), after = tick(SPRINT)
  assert(used() === 5 && after.vy <= before.vy - .9, `${what} drawn ends it: ` + JSON.stringify({before:before.vy, after:after.vy}))
  const let_off = tick(JUMP | HOLD, 1000)
  assert(used() === 5 && let_off.vy < after.vy, `and no leap with ${what} drawn`)
  select(kit, false); tick(SPRINT); tick(SPRINT)
  assert(used() > 5, 'with the empty kit it goes on')
  db.item.id.update({...db.item.id.find(item), slot:'pack:'+kit})
}

console.log(`PASS wallrun: ${seconds} s for players; a jump with Shift held beside the tower's wall rises ${held.high.toFixed(2)} cells against ${let_go.high.toFixed(2)} without it, a long fall uses all ${all} ticks, letting go stops the count, landing gives it back; for one second of more than one a fresh Space leaps ${risen.up.toFixed(2)} up off a run and ${away.out.toFixed(2)} out off a slide; a sword or a shield drawn allows neither and ends both; feathering, ${rules.skills.feather} s for players, a jump with Space held rises ${float.high.toFixed(2)} and lasts ${(float.ticks * TICK_SECONDS).toFixed(2)} s against ${(let_go.ticks * TICK_SECONDS).toFixed(2)}, ${both.high.toFixed(2)} with Shift too, and a weapon doesn't stop it`)
