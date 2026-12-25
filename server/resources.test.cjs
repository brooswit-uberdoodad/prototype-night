// What the towns gather besides gold and wood, what they make of it and what it
// pays for (server/world.json towns: deposits, makes, land and the prices), with
// the pinned engine's real reducers over in-memory tables and this game's rules,
// world and tile catalog.
// node server/resources.test.cjs ENGINE_CHECKOUT
//   1. What costs what: metal for whoever goes to war or keeps guard and for what
//      a smith makes, gems for whoever heals or casts and what they learn, stone
//      for walls, gold for ground. Militia, workers and townsfolk need none of it.
//   2. Round every town on every seed lie stone, ore, gems and berries, clear of
//      all it builds, and it has room for a smeltery.
//   3. The towns with a smithy and a temple, which has a use for gems, and no
//      metal, stone or gems at all: workers carry
//      ore home, the smithy makes metal of it, and only then is a soldier armed.
//      Every bar of it comes from twice the ore.
//   4. The towns with all their buildings smelt at the smeltery as well.
'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const engine = path.resolve(process.argv[2] || ''), world = path.join(engine, 'network/world'), game = path.join(__dirname, '..')
assert(fs.existsSync(path.join(world, 'test-module.cjs')), 'usage: node server/resources.test.cjs ENGINE_CHECKOUT')
const lock = JSON.parse(fs.readFileSync(path.join(game, 'staging/static-void-package.lock.json'), 'utf8'))
const oldLand = require('./levelled.cjs')(path.join(game, lock.world)) // rooms begun before natural land
const ts = require(path.join(world, 'node_modules/typescript')), pack = JSON.parse(fs.readFileSync(oldLand, 'utf8'))
const def = pack.towns, NAMES = def.towns.map(t => t.name), notes = [], out = fs.mkdtempSync(path.join(os.tmpdir(), 'pn-resources-'))

// ---- 1. What costs what ----
// Somebody's own price is in gold. What they are fitted out with takes the rest, before they come.
const price = require('./kit-price.cjs')(def)
for (const {name, units, studies} of def.towns) {
  for (const u of units) {
    assert.equal(!!price(u).metal, ['soldier', 'rider', 'pilot', 'escort', 'guard'].includes(u.role), `${u.creature} and metal`)
    assert.equal(!!price(u).gems, ['temple', 'arcane'].includes(u.at), `${u.creature} and gems`)
    assert(u.role === 'folk' ? u.cost.food && !u.cost.gold : u.cost.gold, u.creature + ' costs food or gold')
  }
  for (const s of studies) assert(['temple', 'arcane'].includes(s.at) ? s.cost.gems : s.at !== 'smith' || s.cost.metal, `${name}'s ${s.name}`)
}
assert(Object.values(def.blocks).every(b => !b.gold), 'gold pays for people and ground, not for blocks')
assert(def.land.road.gold && def.land.plot.gold)
const makers = Object.keys(def.buildings).filter(n => def.buildings[n].makes)
assert.deepEqual(makers, ['smith', 'smelter'])
for (const n of makers) assert(def.buildings[n].makes.from.ore && def.buildings[n].makes.to.metal, n + ' makes metal of ore')
const KINDS = def.deposits.map(d => d.resource); assert.deepEqual([...KINDS].sort(), ['fiber', 'food', 'gems', 'ore', 'stone'])

// ---- 2. What lies round them ----
const {survey} = stage('plan', pack)
let all = 0
for (const seed of pack.seeds) for (const t of survey.townsOf(seed)) {
  const built = new Set(t.plan.works.flatMap((_, i) => survey.raisedAt(t, i)?.cubes ?? []).map(c => c.x + ',' + c.z))
  for (const [kind, what] of KINDS.entries()) assert(t.deposits.some(d => d.kind === kind), `${t.name} of ${seed} has ${what}`)
  for (const d of t.deposits) assert(!built.has(d.x + ',' + d.z), `${t.name} of ${seed} builds on no deposit`)
  assert(t.plan.works.some(w => w.name === 'smelter'), `${t.name} of ${seed} has room for a smeltery`); all += t.deposits.length
}
notes.push(`${all} deposits of ${KINDS.length} kinds round ${pack.seeds.length * NAMES.length} towns`)

function stage(name, data) {
  const dir = out + '/' + name; fs.mkdirSync(dir); fs.writeFileSync(dir + '/World.json', JSON.stringify(data))
  require(path.join(world, 'stage.cjs')).stage(dir, {rules:path.join(game, lock.rules), world:dir + '/World.json', catalog:path.join(game, lock.tiles)})
  const program = ts.createProgram(['survey', 'walk', 'items', 'arrow', 'spawns', 'impact', 'sweep', 'rules', 'nav', 'masonry', 'towns'].map(f => dir + '/src/' + f + '.ts'),
    {strict:true, skipLibCheck:true, target:ts.ScriptTarget.ES2020, module:ts.ModuleKind.CommonJS, outDir:dir + '/check'})
  assert.equal(ts.getPreEmitDiagnostics(program).length, 0); program.emit()
  return {...require(path.join(world, 'test-module.cjs'))(dir), survey:require(dir + '/check/survey.js')}
}
/** A room whose towns begin with so many works, and neither raid: until done, with look at every turn of theirs. */
function play(name, built, seconds, done) {
  const data = JSON.parse(JSON.stringify(pack)); data.towns.start = {gold:3000, wood:3000, food:200, built, workers:10}; data.towns.raid.first = 36_000
  const {api, client, timer, db, rolls} = stage(name, data), room = 'alpha', a = client({name:'A', isEqual(o) { return o === this }, toHexString() { return 'c0ffeeA' }})
  let clock = 1_000_000n, ticks = 0, dice = 2463534242
  const roll = () => { dice ^= dice << 13; dice ^= dice >>> 17; dice ^= dice << 5; return (dice >>> 0) / 4294967296 }
  a.timestamp.microsSinceUnixEpoch = clock; api.joinRoom(a, {roomId:room, intent:'host'})
  const at = Object.fromEntries(NAMES.map(n => [n, {batches:new Set()}])), of = n => room + '/' + n
  // What a town has lies in its hall (town_stock) and in its other buildings, each where it was made or brought to (work_stock).
  const has = (n, what) => [...db.townStock.iter(), ...db.workStock.iter()].filter(r => r.town === of(n) && r.resource === what).reduce((sum, r) => sum + r.amount + r.war, 0)
  for (let i = 0; i < seconds * 20 && !NAMES.every(n => done(at[n])); i++) {
    clock += 50_000n; while (rolls.length < 64) rolls.push(roll())
    const camp = db.campClock.roomId.find(room); if (!camp || ++ticks % 2) continue
    api.campTurn(timer(clock), {clock:camp})
    for (const n of NAMES) {
      const s = Math.round(Number(clock / 1_000_000n)), mark = (what, yes) => { if (yes) at[n][what] ??= s }
      for (const what of ['stone', 'ore', 'metal', 'gems']) mark(what, has(n, what))
      for (const f of db.folk.iter()) if (f.town === of(n)) { mark(def.towns.find(t => t.name === n).units.find(u => u.creature === f.unit).role, true); if (db.burden.key.find(f.key)?.amount) mark('carried ' + db.burden.key.find(f.key).resource, true) }
      for (const r of db.training.iter()) if (r.town === of(n) && r.unit.startsWith('make:')) { at[n].batches.add(r.key + r.until); mark(r.unit.slice(5), true) }
    }
  }
  return at
}

// ---- 3. From ore to a soldier ----
{
  const at = play('smithy', Math.max(...survey.townsOf(pack.seeds[0]).map(t => t.plan.works.findIndex(w => w.name === 'temple') + 1)), 1500, m => m.soldier && m.stone && m.gems)
  for (const n of NAMES) {
    const m = at[n]; assert(m.soldier && m.stone && m.gems, `${n} got there: ` + JSON.stringify({...m, batches:m.batches.size}))
    assert(m['carried ore'] <= m.ore && m.ore <= m.smith && m.smith < m.metal && m.metal <= m.soldier, `${n}: ore, then metal, then a soldier: ` + JSON.stringify(m))
    notes.push(`${n} without metal: ore home at ${m.ore} s, metal at ${m.metal}, a soldier at ${m.soldier}`)
  }
}
// ---- 4. The smeltery ----
{
  const at = play('smeltery', Math.max(...survey.townsOf(pack.seeds[0]).map(t => t.plan.works.length)), 900, m => m.smelter && m.metal && m.guard)
  for (const n of NAMES) assert(at[n].smelter && at[n].metal && at[n].guard, `${n}'s smeltery works, and arms a guard: ` + JSON.stringify({...at[n], batches:at[n].batches.size}))
  notes.push('all the smelteries at work after ' + NAMES.map(n => at[n].smelter).join(' and ') + ' s')
}
fs.rmSync(out, {recursive:true, force:true})
console.log(notes.join('; ')); console.log('PASS resources')
