// What the towns' people wear, where it is made and how somebody goes from one job to the next (server/world.json:
// recipes, kits and the jobs somebody comes from), with the pinned engine's own stock rules and buildings.
// node server/gear.test.cjs ENGINE_CHECKOUT
//   1. Every piece in a kit is made by somebody, out of what a town can come by. Training itself takes only gold,
//      and nobody begins with fiber or cloth.
//   2. The ways to go further: each at a building of its own, with real gear, and a while between two.
//      One master for each job but the riders' and crews', in better gear; a shopkeeper wherever a job is learnt,
//      a fence and a custodian at the hall and each outpost.
//   3. From one of the townsfolk in an empty hall a town comes to every job and every piece. So do towns saved
//      from any game before this one with no room for more, but for the jobs of buildings they never had.
//   4. In every town on every seed each building has a place for all that is made and learnt there, and a counter
//      and a place for a master indoors, reached from the front door, where jobs are learnt; outposts too. What
//      each one keeps by, and makes.
//   5. Every piece has a price in whole gold, for the shops and fences.
'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const engine = path.resolve(process.argv[2] || ''), world = path.join(engine, 'network/world'), game = path.join(__dirname, '..')
assert(fs.existsSync(path.join(world, 'stage.cjs')), 'usage: node server/gear.test.cjs ENGINE_CHECKOUT')
const lock = JSON.parse(fs.readFileSync(path.join(game, 'staging/static-void-package.lock.json'), 'utf8'))
const ts = require(path.join(world, 'node_modules/typescript')), pack = JSON.parse(fs.readFileSync(path.join(game, lock.world), 'utf8'))
const def = pack.towns, notes = [], out = fs.mkdtempSync(path.join(os.tmpdir(), 'pn-gear-'))
const inTown = [...new Set(def.order)].filter(n => def.buildings[n]), short = u => u.creature.slice(u.creature.indexOf('-') + 1), lead = u => 'master' in u || u.role === 'shopkeeper'

// ---- 1. Every piece is made ----
const makes = (names = inTown) => names.flatMap(n => (def.buildings[n].recipes ?? []).map(r => ({...r, at: n})))
const made = new Map(makes().flatMap(r => Object.keys(r.items ?? {}).map(i => [i, r])))
for (const what of ['fiber', 'cloth']) assert(!(what in def.start), `a saved town would be given the ${what} a new one starts with`)
assert(def.deposits.some(d => d.resource === 'fiber') && !def.deposits.some(d => d.resource === 'cloth'), 'fiber grows, cloth is woven')
for (const t of def.towns) for (const u of t.units.filter(u => u.role !== 'folk')) {
  assert(u.kit?.length, u.creature + ' has a kit')
  assert.deepEqual(Object.keys(u.cost), ['gold'], u.creature + ' trains for gold: the rest went into what they wear')
  for (const item of u.kit.flatMap(k => Object.values(k))) assert(made.has(item), `${u.creature} is to have ${item}, which nobody makes`)
}

const priced = new Map([...fs.readFileSync(path.join(game, lock.rules), 'utf8').matchAll(/^  (\w+):\s*\{price:(\d+), /gm)].map(m => [m[1], Number(m[2])]))
for (const item of made.keys()) assert(priced.get(item) >= 4, item + ' has a price')

// ---- 2. Going further ----
const paths = Object.fromEntries(def.towns[0].units.filter(u => u.from && !lead(u)).map(u => [short(u), [u.from.map(f => f.split('-')[1]).join(), u.at]]))
assert.deepEqual(paths, {guard: ['militia', 'guardhouse'], knight: ['fighter', 'smith'], veteran: ['fighter', 'tower'], crossbowman: ['archer', 'mill'], scattergunner: ['archer', 'smelter']})
for (const t of def.towns) for (const u of t.units.filter(u => u.from && !lead(u))) {
  const before = t.units.find(o => o.creature === u.from[0]), new_ = Object.values(u.kit[0]).filter(i => !Object.values(before.kit[0]).includes(i))
  assert(new_.length && u.cooldown >= 60 && !u.least, u.creature + ' gets better gear, all of it, and the next one waits')
  assert(new_.some(i => made.get(i).from.metal), u.creature + ' takes metal')
}

// ---- 2b. Who heads each job, and who minds the trade ----
const worthOf = new Map([...fs.readFileSync(path.join(game, lock.rules), 'utf8').matchAll(/^  (\w+):\s*\{(?:price:\d+, )?worth:(\d+), /gm)].map(m => [m[1], Number(m[2])]))
const TRADES = ['shopkeeper', 'fence', 'custodian'], MOUNTED = ['rider', 'pilot'] // no master yet: the engine makes one ridable for each building
for (const t of def.towns) {
  const one = role => { const all = t.units.filter(u => u.role === role); assert.equal(all.length, 1, t.name + ' has one kind of ' + role); return all[0] }
  for (const u of t.units.filter(u => !('master' in u) && u.role !== 'folk' && !TRADES.includes(u.role) && !MOUNTED.includes(u.role))) {
    const heads = t.units.filter(m => m.master === u.creature), m = heads[0], what = u.creature + "'s master"
    assert.equal(heads.length, 1, what); assert.deepEqual([m.from, m.role, m.at, m.needs, m.station[0], m.places], [[u.creature], u.role, u.at, u.needs, 'master', 1], what + ' is one of them, at the same building')
    const [had, has] = [u, m].map(o => o.kit[0]), value = k => Object.values(k).reduce((n, i) => n + priced.get(i), 0)
    assert(value(has) > value(had) && worthOf.get(has['kit0.mainHand']) >= worthOf.get(had['kit0.mainHand']) && JSON.stringify(has) !== JSON.stringify(had), what + ' carries better gear')
    assert.deepEqual([m.health, m.pace], [u.health, u.pace], what + ' is no stronger but for what they carry')
    // Wherever that job is offered, it has a place for its master.
    for (const b of Object.values(def.buildings)) if (b.jobs?.[u.creature]) assert.equal(b.jobs[m.creature], 1, what + ' wherever the job is')
    if (def.outposts.jobs[u.creature]) assert.equal(def.outposts.jobs[m.creature], 1, what + ' at an outpost')
  }
  const [keeper, fence, custodian] = TRADES.map(one)
  assert.deepEqual([keeper.from, keeper.station], [[t.name + '-worker'], ['counter']], 'a shopkeeper was a worker')
  for (const n of inTown) { const b = def.buildings[n], teaches = n === def.hall || t.units.some(u => u.at === n && u.kit); assert.equal(n === keeper.at ? keeper.places : b.jobs?.[keeper.creature] ?? 0, teaches ? 1 : 0, `${n} has ${teaches ? 'one shopkeeper' : 'no shop'}`) }
  for (const u of [fence, custodian]) { assert.deepEqual([u.at, u.places, def.outposts.jobs[u.creature]], [def.hall, 1, 1], u.creature + ' at the hall and at each outpost'); assert(!u.equipment, u.creature + ' has no weapon') }
}

// ---- 3. Nothing a town can't get out of ----
/** All a town can ever come to. has: the buildings it has room for. */
function reach(has) {
  const got = new Set(), up = new Set([def.hall]), who = new Set(['folk']), units = def.towns[0].units
  const pays = from => Object.keys(from).every(k => got.has(k)), at = u => up.has(u.at) || [...up].some(b => def.buildings[b].jobs?.[u.creature])
  for (let n = -1; n !== got.size + up.size + who.size;) {
    n = got.size + up.size + who.size
    if (def.folk.digs) got.add('gold')
    if (who.has('worker')) {
      for (const k of ['wood', 'food', ...def.deposits.map(d => d.resource)]) got.add(k)
      for (const b of has) if ((def.buildings[b].needs ?? []).every(k => up.has(k))) up.add(b)
      for (const b of up) if (def.buildings[b].makes && pays(def.buildings[b].makes.from)) Object.keys(def.buildings[b].makes.to).forEach(k => got.add(k))
      for (const r of makes([...up])) if (pays(r.from)) Object.keys({...r.items, ...r.to}).forEach(k => got.add(k))
    }
    for (const u of units) if (u.role !== 'folk' && at(u) && (u.needs ?? []).every(b => up.has(b)) && (u.from?.map(f => f.split('-')[1]) ?? ['folk']).some(f => who.has(f))
      && pays(u.cost) && (u.least ?? Object.keys(u.kit[0])).every(slot => got.has(u.kit[0][slot]))) who.add(short(u))
  }
  return {jobs: units.map(short).filter(j => !who.has(j)), items: [...made.keys()].filter(i => /^(ember_|[^_]*$|boots_|quiver_)/.test(i) && !got.has(i))}
}
assert.deepEqual(reach(inTown), {jobs: [], items: []}, 'a town comes to everything from one of the townsfolk')
const lost = def.former.map(order => {
  const has = [...new Set(order)].filter(n => def.buildings[n]), r = reach(has)
  // What it had before it still gets, and nobody goes without a job for want of clothes.
  for (const u of def.towns[0].units) if (u.role !== 'folk' && !u.from && has.includes(u.at) && (u.needs ?? []).every(b => has.includes(b))
    && !(Object.values(u.kit[0]).some(i => made.get(i).from.metal) && !has.includes('smith'))) assert(!r.jobs.includes(short(u)), `an old town with ${has} has no more ${short(u)}`)
  for (const i of ['handaxe', 'club', 'ember_coat', 'boots_leather', 'quiver_basic']) assert(!r.items.includes(i), `an old town with ${has} can't make ${i}`)
  return r
})
assert.deepEqual(lost.at(-1), {jobs: [], items: []}, 'the towns there are now come to everything, with no room for a weavery')
notes.push('a town comes to all of it from nothing; saved under the oldest game, all but ' + lost[0].jobs.join(', '))

// ---- 4. Places, and what each building keeps by ----
require(path.join(world, 'stage.cjs')).stage(out, {rules: path.join(game, lock.rules), world: path.join(game, lock.world), catalog: path.join(game, lock.tiles)})
const program = ts.createProgram(['survey', 'goods'].map(f => out + '/src/' + f + '.ts'), {strict: true, skipLibCheck: true, target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, outDir: out + '/check'})
assert.equal(ts.getPreEmitDiagnostics(program).length, 0); program.emit()
const {townsOf, raisedAt, spanOf, shapeOf} = require(out + '/check/survey.js'), {raise} = require(out + '/check/towns.js'), {floorOf, targetOf} = require(out + '/check/goods.js')
/** Its shop has one counter and its master one place, both indoors on the ground floor and reached on foot from the front door. */
function atTheDoor(what, {cubes, spots, stations}) {
  const xs = cubes.map(c => c.x), zs = cubes.map(c => c.z), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), door = spots[0]
  const shut = new Set(cubes.filter(c => { const s = spanOf(c); return s.hi > door.y + 0.6 && s.lo < door.y + 1.8 }).map(c => c.x + ',' + c.z)), far = new Map([[door.x + ',' + door.z, 0]])
  for (const [k, n] of far) { const [x, z] = k.split(',').map(Number); for (const [a, b] of [[x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]]) if (a >= x0 && a <= x1 && b >= z0 && b <= z1 && !shut.has(a + ',' + b) && !far.has(a + ',' + b)) far.set(a + ',' + b, n + 1) }
  for (const kind of ['counter', 'master']) {
    const at = stations.filter(s => s.name === kind); assert.equal(at.length, 1, `${what} has one ${kind}`)
    const {x, y, z} = at[0]; assert(x > x0 && x < x1 && z > z0 && z < z1 && y === door.y, `${what}: its ${kind} is indoors, on the ground floor`)
    assert(far.has(x + ',' + z), `${what}: its ${kind} is reached from the front door`); steps.push(far.get(x + ',' + z))
  }
}
const kept = {}, points = {}, steps = []
for (const seed of pack.seeds) for (const t of townsOf(seed)) t.plan.works.forEach((w, i) => {
  const b = w.kind === 'building' && def.buildings[w.name]; if (!b) return
  const units = def.towns[t.index].units.filter(u => u.kit && (u.at === w.name || b.jobs?.[u.creature])), raised = raisedAt(t, i), {stations} = raised, what = `seed ${seed}, ${t.name}'s ${w.name}`
  const many = k => stations.filter(s => s.name === k).length
  for (const r of b.recipes ?? []) assert(r.station.some(many), `${what} has a place to make ${r.name} at`)
  for (const u of units) assert(u.station.some(many), `${what} has a place for a ${u.creature}`)
  if (units.length) atTheDoor(what, raised)
  for (const u of units.filter(u => u.from && !b.jobs?.[u.creature])) {
    const n = u.station.reduce((all, k) => all + many(k), 0); (points[short(u)] ??= new Set()).add(n)
  }
  // The engine's own sum: for each kind of place, the most that any one job learnt there takes. The first set is what is kept by.
  const floor = floorOf([...new Set(stations.map(s => s.name))].map(k => ({points: many(k), sets: units.filter(u => u.station.includes(k)).map(u => u.kit[0])})))
  for (const [item, n] of Object.entries(floor)) { const k = kept[w.name] ??= {}, name = item.replace(/^(ember|tide|briar|dusk)_/, ''); k[name] = [Math.min(k[name]?.[0] ?? n, n), Math.max(k[name]?.[1] ?? n, n)] }
})
for (let seed = 1; seed <= 60; seed++) for (let turns = 0; turns < 4; turns++) {
  const o = def.buildings[def.outposts.building], r = raise(def, seed % def.towns.length, {kind: 'building', name: def.outposts.building, structure: o.structure, seed, tx: 0, tz: 0, turns}, shapeOf)
  if (r) atTheDoor(`outpost ${seed}, turned ${turns}`, r)
}
const range = s => { const l = Math.min(...s), m = Math.max(...s); return l === m ? '' + l : l + ' to ' + m }
notes.push(`every counter and every master ${Math.max(...steps)} steps from the front door at most`)
notes.push('places to go further at: ' + Object.entries(points).map(([k, s]) => k + ' ' + range(s)).join(', '))
if (process.env.STOCK) for (const [n, items] of Object.entries(kept)) console.log(n.padEnd(11) + Object.entries(items).map(([i, r]) => `${i} ${range(r)} (${range(r.map(targetOf))})`).join(', '))
fs.rmSync(out, {recursive: true, force: true})
console.log('PASS gear: ' + notes.join('; '))
