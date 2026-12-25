// The towns' Rogues (server/world.json towns), with the pinned engine's real
// reducers over in-memory tables and this game's rules, world and tile catalog.
// node server/rogue.test.cjs ENGINE_CHECKOUT
//   1. Every town has one, the same but for its name and coat: a soldier of the
//      barracks once the smithy stands, for gold, wood and metal, with a knife in
//      each hand and four seconds of wallrun and of feather. Nobody else has a
//      skill, and none costs so much that a town has to put by more than before.
//   2. In a town that begins with its buildings and nobody trained, each comes out
//      of the barracks, paid for, and carries what the data gives them.
//   3. That town raids its nearest rival, with as many Rogues as fighters and
//      nobody armed left there to meet them. A Rogue compares both ways in, and
//      one goes over the wall where the gate is far: with nothing in their hands
//      on the way up, down on the other side, and with their knives again to
//      strike what is there. Every fighter goes in by a gate. What a caster calls
//      goes in nowhere: it comes up beside them. A Rogue who breaks the wall from
//      outside may stand in the hole they made, and in no other part of it.
'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const engine = path.resolve(process.argv[2] || ''), world = path.join(engine, 'network/world'), game = path.join(__dirname, '..')
assert(fs.existsSync(path.join(world, 'test-module.cjs')), 'usage: node server/rogue.test.cjs ENGINE_CHECKOUT')
const lock = JSON.parse(fs.readFileSync(path.join(game, 'staging/static-void-package.lock.json'), 'utf8'))
const oldLand = require('./levelled.cjs')(path.join(game, lock.world)) // rooms begun before natural land
const ts = require(path.join(world, 'node_modules/typescript')), pack = JSON.parse(fs.readFileSync(oldLand, 'utf8'))
const def = pack.towns, NAMES = def.towns.map(t => t.name), RAIDERS = 'briar', notes = [], out = fs.mkdtempSync(path.join(os.tmpdir(), 'pn-rogue-'))

// ---- 1. The data ----
const plain = (n, u) => JSON.parse(JSON.stringify({...u, label:''}).replaceAll(n + '-', '').replaceAll(n + '_', ''))
const price = require('./kit-price.cjs')(def)
const rogueOf = n => def.towns.find(t => t.name === n).units.find(u => u.creature === n + '-rogue')
for (const {name, units} of def.towns) {
  const u = rogueOf(name); assert(u?.label, name + ' has a Rogue')
  assert.deepEqual(plain(name, u), plain(NAMES[0], rogueOf(NAMES[0])), 'the same in every town')
  assert.deepEqual([u.role, u.at, u.needs, u.skills], ['soldier', 'barracks', ['smith'], {wallrun:4, feather:4}])
  assert(price(u).gold && price(u).wood && price(u).metal, 'paid for')
  for (const g of u.gear) assert.deepEqual([g['kit0.mainHand'], g['kit0.offHand']], ['knife', 'knife'])
  assert.deepEqual(units.filter(o => o.skills), [u], 'and nobody else has a skill')
  const others = units.filter(o => o !== u && ['soldier', 'rider', 'pilot'].includes(o.role))
  for (const [k, n] of Object.entries(price(u))) assert(others.some(o => (price(o)[k] ?? 0) >= n), `no dearer in ${k} than every other soldier`)
}
assert.equal(new Set(NAMES.map(n => rogueOf(n).label)).size, NAMES.length, 'each by a name of its own')

// ---- 2. Trained ----
// The raid is the subject: buildings stand, there is plenty, and most of the soldiers are fighters and Rogues.
delete pack.formerSeeds
def.start = {...def.start, gold:9000, wood:9000, metal:2000, food:2000, built:99}; def.raid = {...def.raid, first:36_000}
for (const t of def.towns) for (const u of t.units) if (/-(fighter|rogue)$/.test(u.creature)) u.share = 6
require(path.join(world, 'stage.cjs')).stage(out, {rules:path.join(game, lock.rules), world:(fs.writeFileSync(out + '/World.json', JSON.stringify(pack)), out + '/World.json'), catalog:path.join(game, lock.tiles)})
const program = ts.createProgram(['survey', 'walk', 'items', 'arrow', 'spawns', 'impact', 'sweep', 'rules', 'nav', 'leaps', 'masonry', 'towns'].map(f => out + '/src/' + f + '.ts'),
  {strict:true, skipLibCheck:true, target:ts.ScriptTarget.ES2020, module:ts.ModuleKind.CommonJS, outDir:out + '/check'})
assert.equal(ts.getPreEmitDiagnostics(program).length, 0); program.emit()
const nav = require(out + '/check/nav.js'), survey = require(out + '/check/survey.js'), {api, holdings, client, timer, db, rolls} = require(path.join(world, 'test-module.cjs'))(out)
const room = 'alpha', id = {name:'A', isEqual(o) { return o === this }, toHexString() { return 'c0ffeeA' }}
let clock = 1_000_000n, ticks = 0, dice = 2463534242, a = client(id)
const roll = () => { dice ^= dice << 13; dice ^= dice >>> 17; dice ^= dice << 5; return (dice >>> 0) / 4294967296 }
const town = n => db.town.key.find(room + '/' + n), body = f => db.npcBody.key.find(f.key), npc = f => db.npc.key.find(f.key)
const folk = (n, unit) => [...db.folk.iter()].filter(f => f.town === room + '/' + n && npc(f)?.health && (!unit || f.unit === n + '-' + unit))
// What they have on. What an earlier job left them is theirs too, and in their backpack.
const carried = f => Object.fromEntries([...db.item.iter()].filter(i => i.owner === 'npc:' + f.key && !i.slot.startsWith('pack:')).map(i => [i.slot, i.def]).sort())
function run(seconds, look = () => {}) {
  for (let i = 0; i < Math.round(seconds * 20); i++) {
    clock += 50_000n; while (rolls.length < 64) rolls.push(roll())
    a.timestamp.microsSinceUnixEpoch = clock
    const camp = db.campClock.roomId.find(room); if (camp && ++ticks % 2 === 0) api.campTurn(timer(clock), {clock:camp})
    const attack = db.attackClock.roomId.find(room); if (attack) api.attackTurn(timer(clock), {clock:attack})
    const shot = db.shotClock.roomId.find(room); if (shot) api.shotTurn(timer(clock), {clock:shot})
    look()
  }
}
a.timestamp.microsSinceUnixEpoch = clock; api.joinRoom(a, {roomId:room, intent:'host'})
const sites = survey.townsOf(survey.seedFor(room, 0)), home = sites.find(t => t.name === RAIDERS)
const rival = (() => { const off = s => Math.hypot(s.site.x - home.site.x, s.site.z - home.site.z); return sites.filter(t => t !== home).reduce((p, q) => off(q) < off(p) ? q : p) })()
run(1); for (const n of NAMES) if (n !== RAIDERS && n !== rival.name) db.town.key.update({...town(n), nextAt:clock + 36_000_000_000n})
// The raid is the subject, not the making of gear, and a town with this much gold hires for every job at once. So until the
// Rogues have come the barracks' shelf, for fighters and Rogues, is kept by hand at one set for each place there is, which is
// what a town keeps by. Every other building has to make its own. That towns make all of it is in crafts.test.cjs.
const lay = () => { for (const w of [...db.townWork.iter()].filter(w => w.name === 'barracks' && w.finished))
  for (const [item, floor] of Object.entries(api.inside.people.floors(a, w.town, w.key))) for (let i = holdings.onShelf(a, w.town, w.key, item).length; i < floor; i++) holdings.made(a, room, w.town, item, w.key) }
const learning = new Set(), came = new Map(); let took = 0
for (; took < 400 && folk(RAIDERS, 'rogue').length < 3; took++, lay()) run(1, () => {
  for (const r of db.hiring.iter()) if (r.unit === RAIDERS + '-rogue' && r.until) learning.add(r.key + r.until)
  for (const f of folk(RAIDERS, 'rogue')) if (!came.has(f.key)) came.set(f.key, carried(f))
})
assert(came.size >= 3, 'Rogues are trained'); assert(learning.size >= 3, 'each hired from among the townfolk')
for (const had of came.values()) assert.deepEqual(had, Object.fromEntries(Object.entries(rogueOf(RAIDERS).gear[0]).sort()), 'they carry what they are given')
notes.push(`three Rogues trained after ${took} s`)

// ---- 3. Over the wall ----
const {site, plan} = rival, armed = new Set(def.towns.find(t => t.name === rival.name).units.filter(u => !['folk', 'worker'].includes(u.role ?? 'worker')).map(u => u.creature))
const gates = plan.gates.map(g => ({x:site.x + (g.in.x + g.out.x) / 2, z:site.z + (g.in.z + g.out.z) / 2})), togate = b => Math.min(...gates.map(g => Math.hypot(b.x - g.x, b.z - g.z)))
// Inside is past the line the gates stand in: outside it whoever follows the wall round is still on the town's ground.
const line = Math.min(...plan.gates.map(g => { const x = (g.in.x + g.out.x) / 2, z = (g.in.z + g.out.z) / 2; return Math.min(x, z, site.size - x, site.size - z) }))
const inside = b => b.x > site.x + line && b.z > site.z + line && b.x < site.x + site.size - line && b.z < site.z + site.size - line
// Over it is up on it too, for who climbed, on whatever part of it they come up: what stands against the wall they break from there.
const grounds = b => b.x > site.x - 1 && b.z > site.z - 1 && b.x < site.x + site.size && b.z < site.z + site.size, up = b => grounds(b) && (b.y > site.base + 2 || inside(b))
// The blocks of whatever the rival built that this one's body stands in the place of, up to its head, not the floors it
// stands on, and whether each is there. A cell reaches half a cube round its middle.
const {unpackBlocks, SECTION} = require(out + '/check/masonry.js'), {BODY, RADIUS} = require(out + '/check/walk.js')
const floors = new Set(JSON.parse(fs.readFileSync(path.join(game, lock.tiles), 'utf8')).definitions.filter(d => d.shape === 'floor').map(d => d.id))
const within = (c, v) => Math.abs(c - v) < .5 + RADIUS
const places = b => [...db.townPlan.iter()].filter(p => p.key.startsWith(room + '/' + rival.name + '/')).flatMap(p => unpackBlocks(p.blocks).flatMap((c, i) =>
  !floors.has(c.id) && within(c.x, b.x) && within(c.z, b.z) && c.y >= b.y && c.y < b.y + BODY ? [parseInt(db.townBlocks.key.find(p.key + '/' + Math.floor(i / SECTION)).state[i % SECTION], 36)] : []))
const seen = new Map(), ways = [], find = nav.findPath; let t = 0
// Every look at what a skill is good for that found a leap worth it, beside the way on foot between the same two places.
nav.findPath = (ground, from, goals, how = {}) => {
  const way = find(ground, from, goals, how)
  if (way?.some(l => /^leap/.test(l.move))) { const {leaps, spent, ...rest} = how; ways.push([way.length, find(ground, from, [way.at(-1)], {...rest, budget:200000, done:undefined, close:0})?.length]) }
  return way
}
// Which building each goes for hangs on the order they were hired in. So that it doesn't matter here only two count as standing,
// those nearest to where they come from that are well away from any gate: a raid leaves alone what has nothing of it left.
const works = () => [...db.townWork.iter()].filter(w => w.town === room + '/' + rival.name && !['road', 'ring'].includes(w.name) && w.missing < w.total)
const doors = works().filter(w => plan.works[w.index]).map(w => ({key:w.key, x:site.x + plan.works[w.index].front.x, z:site.z + plan.works[w.index].front.z}))
const from = d => Math.hypot(d.x - home.site.x - home.site.size / 2, d.z - home.site.z - home.site.size / 2)
const aims = new Set(doors.filter(d => togate(d) > 45).sort((p, q) => from(p) - from(q)).slice(0, 2).map(d => d.key)); assert.equal(aims.size, 2)
db.town.key.update({...town(RAIDERS), raidAt:clock, raidUntil:0n})
run(85, () => {
  t += .05
  for (const w of works()) if (!aims.has(w.key)) db.townWork.key.update({...w, missing:w.total})
  // None of theirs who fight, and nobody in a gate or out before the walls, workers with their axes among them, where a raider
  // would stop for them: the way in is the subject.
  for (const f of folk(rival.name)) if (armed.has(f.unit) || !grounds(body(f)) || togate(body(f)) < 8) db.npc.key.update({...npc(f), health:0})
  for (const f of folk(RAIDERS)) if (f.raid) {
    const b = body(f), was = seen.get(f.key) ?? {unit:f.unit.slice(RAIDERS.length + 1), bare:true, first:t}; seen.set(f.key, was)
    const move = JSON.parse(db.route.key.find(f.key)?.legs ?? '[]')[4 * f.leg + 3]
    // What the leap itself costs them, up to where it has them stand. Many go on without a stop from there and step off the
    // wall, which is a drop of five blocks: that costs 1 by the engine's fall rules, and their way counts it as worth it.
    if (was.leap && !/^leap/.test(move ?? '')) { was.hurt ??= was.health - npc(f).health; if (was.landed === undefined && move === 'drop') was.drop = true }
    if (/^leap/.test(move ?? '') && b.vy) { was.leap ??= move; was.bare &&= f.climbing; was.top = Math.max(was.top ?? -99, b.y - site.base) }
    if (was.in === undefined && (was.leap && b.y >= site.base ? up(b) : inside(b))) {
      was.in = t; was.gate = togate(b)
      if (was.gate >= 10) was.hole = places(b)
      // Come up in here, and who called it is beside it.
      const by = was.first === t && db.training.key.find(f.town + '/called/' + f.key.split('#')[1])?.unit.replace(/^called:/, ''), who = by && body({key:by})
      if (who) was.called = {after:seen.get(by).in, far:Math.hypot(who.x - b.x, who.z - b.z)}
    }
    if (was.leap && !b.vy && !b.grip && up(b) && b.y >= site.base && was.landed === undefined) { was.landed = t; was.fell = was.health - npc(f).health }
    was.health = npc(f).health
    const blow = db.attack.key.find('npc:' + f.key)
    if (was.landed && blow?.startsAt !== was.blow) was.struck ??= {t, bare:f.climbing, holds:b.equipment}; was.blow = blow?.startsAt
  }
})
nav.findPath = find
const all = [...seen.values()], over = all.filter(w => w.leap), risen = all.filter(w => w.called), foot = all.filter(w => !w.leap && w.in !== undefined && !w.called)
assert(over.length, 'a Rogue goes over the wall')
for (const w of over) {
  assert.equal(w.unit, 'rogue', 'nobody else can'); assert(w.bare, 'with nothing in their hands'); assert(w.gate > 20, 'far from any gate: ' + w.gate)
  assert(w.landed && w.landed - w.in < 15, 'and lands inside'); assert.equal(w.hurt, 0, 'unhurt by the leap'); assert(w.fell <= (w.drop ? 1 : 0), 'and by no more than a drop they chose after it'); assert(w.struck && !w.struck.bare && w.struck.holds, 'where they strike with what they hold again')
}
// A Rogue on foot far from any gate stands where blocks of the wall were, and none of those is there any more.
const holed = foot.filter(w => w.unit === 'rogue' && w.gate >= 10 && w.hole.length && w.hole.every(s => s === 0)), gated = foot.filter(w => !holed.includes(w))
assert(gated.filter(w => w.unit === 'fighter').length > 1 && gated.every(w => w.gate < 10), 'everybody else goes in by a gate')
for (const w of risen) assert(w.unit === 'called' && w.called.after <= w.in && w.called.far < 5, 'and what is called comes up beside who is in already')
const long = ways.filter(w => w[0] >= 50); assert(long.length && long.every(([there, round]) => there < round), 'because it is shorter: ' + long.join(' '))
const [there, round] = long.reduce((p, q) => q[0] / q[1] < p[0] / p[1] ? q : p); assert(there < round * .75, `by a quarter or more for some: ${there} steps against ${round}`)
notes.push(`${over.length} of ${all.filter(w => w.unit === 'rogue').length} went over ${rival.name}'s wall ${Math.round(Math.min(...over.map(w => w.gate)))} cells or more from a gate, ${there} steps against ${round} on foot, in after ${over.map(w => Math.round(w.in)).join(' and ')} s; the ${gated.length} others went in by a gate${holed.length ? `, ${holed.length} through what they broke` : ''}${risen.length ? `, ${risen.length} called up inside` : ''}`)
fs.rmSync(out, {recursive:true, force:true})
console.log(notes.join('; ')); console.log('PASS rogue')
