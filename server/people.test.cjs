// The masters and the promoted shopkeepers of the four towns (server/world.json towns), with an
// engine's real reducers over in-memory tables and this game's rules, world and tile catalog.
// node server/people.test.cjs ENGINE_CHECKOUT        (it needs an engine with the masters)
// The towns start rich and without raids, and what a master wears is laid on the shelves by hand:
// this is about who takes which place, not about how fast a town makes gear (crafts.test.cjs).
'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const engine = path.resolve(process.argv[2] || ''), world = path.join(engine, 'network/world'), game = path.join(__dirname, '..')
assert(fs.existsSync(path.join(world, 'test-module.cjs')), 'usage: node server/people.test.cjs ENGINE_CHECKOUT')
const lock = JSON.parse(fs.readFileSync(path.join(game, 'staging/static-void-package.lock.json'), 'utf8'))
const pack = JSON.parse(fs.readFileSync(path.join(game, lock.world), 'utf8'))
const ts = require(path.join(world, 'node_modules/typescript'))
const def = pack.towns, NAMES = def.towns.map(t => t.name), units = def.towns.flatMap(t => t.units), unitOf = creature => units.find(u => u.creature === creature), notes = []
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pn-people-')); process.on('exit', () => fs.rmSync(out, {recursive:true, force:true}))
const TRADES = ['worker', 'fighter', 'archer', 'rogue'], AT = ['hall', 'barracks']
def.start = {...def.start, gold:6000, wood:5000, stone:5000, metal:2000, food:3000, gems:500, cloth:200, built:1}; def.raid = {...def.raid, first:36_000}
def.order = ['hall', 'farm', 'barracks', 'mill', 'smith', 'house', 'house', 'farm']; def.former = []
fs.writeFileSync(out + '/World.json', JSON.stringify(pack))
require(path.join(world, 'stage.cjs')).stage(out, {rules:path.join(game, lock.rules), world:out + '/World.json', catalog:path.join(game, lock.tiles)})

const program = ts.createProgram(['survey', 'walk', 'items', 'arrow', 'spawns', 'impact', 'sweep', 'rules', 'nav', 'masonry', 'towns'].map(f => out + '/src/' + f + '.ts'),
  {strict:true, skipLibCheck:true, target:ts.ScriptTarget.ES2020, module:ts.ModuleKind.CommonJS, outDir:out + '/check'})
assert.equal(ts.getPreEmitDiagnostics(program).length, 0); program.emit()

const {api, client, db, timer, rolls, holdings:{made, stockOf}} = require(path.join(world, 'test-module.cjs'))(out), room = 'alpha'
const a = client({name:room, isEqual(o) { return o === this }, toHexString() { return 'c0ffeeA' }})
let clock = 1_000_000n, dice = 2463534242, seconds = 0
const roll = () => { dice ^= dice << 13; dice ^= dice >>> 17; dice ^= dice << 5; return (dice >>> 0) / 4294967296 }
a.timestamp.microsSinceUnixEpoch = clock; api.joinRoom(a, {roomId:room, intent:'host'})

const townOf = n => room + '/' + n, living = r => db.npc.key.find(r.key)?.health > 0
const works = n => [...db.townWork.iter()].filter(w => w.town === townOf(n) && w.finished)
const are = (n, unit) => [...db.folk.iter()].filter(f => f.town === townOf(n) && f.unit === n + '-' + unit && living(f))
const going = (n, unit) => [...db.hiring.iter()].filter(h => h.town === townOf(n) && h.unit === n + '-' + unit)
const worn = f => Object.fromEntries([...db.item.iter()].filter(i => i.owner === 'npc:' + f.key).map(i => [i.slot, i.def]))
const met = new Map(), was = new Map(), last = new Map(), promoted = [], shops = []
/** Two of whatever a master wears, on the shelf of each building one of them has a place in. */
function stock() {
  for (const n of NAMES) for (const w of works(n).filter(w => AT.includes(w.name))) for (const def of new Set(units.filter(u => u.master && u.at === w.name && u.creature.startsWith(n + '-')).flatMap(u => Object.values(u.kit[0]))))
    for (let there = [...db.item.iter()].filter(i => i.owner === stockOf(townOf(n)) && i.def === def && i.slot === w.key).length; there < 2; there++) made(a, room, townOf(n), def, w.key)
}
function look() {
  const seats = new Set()
  for (const r of db.station.iter()) if (unitOf(r.unit)?.master && living(r)) { const seat = r.work + ' ' + r.unit; assert(!seats.has(seat), 'one master of a trade in a building: ' + seat); seats.add(seat) }
  for (const f of db.folk.iter()) if (living(f)) {
    const before = last.get(f.key), unit = unitOf(f.unit); if (before === f.unit) continue
    last.set(f.key, f.unit)
    if (unit.master) {
      assert.equal(before, unit.master, `${f.key} was a ${unit.master} before they led them`)
      assert.deepEqual(unit.kit.some(k => Object.entries(k).every(([slot, def]) => worn(f)[slot] === def)), true, f.unit + ' wears what a master does: ' + JSON.stringify(worn(f)))
      const at = db.station.key.find(f.key); assert.equal(at.unit, f.unit); assert(unit.station.includes(at.kind)); promoted.push([f.unit, f.key, seconds])
    }
    if (unit.role === 'shopkeeper') { assert.equal(before, unit.from[0], f.key + ' was a worker before they kept a shop'); assert.equal(db.station.key.find(f.key).kind, 'counter'); shops.push(f.unit) }
  }
}
const run = s => { for (let i = 0; i < s; i++, seconds++) { if (seconds % 10 === 0) stock(); for (let t = 0; t < 10; t++) { clock += 100_000n; a.timestamp.microsSinceUnixEpoch = clock; while (rolls.length < 64) rolls.push(roll()); const camp = db.campClock.roomId.find(room); if (camp) api.campTurn(timer(clock), {clock:camp}) } look() } }
const until = (what, limit, done) => { let s = 0; for (; s < limit && !done(); s++) run(1); assert(done(), `${what} within ${limit} s: ${JSON.stringify(NAMES.map(n => [n, TRADES.map(t => t + ' ' + are(n, t).length + '/' + are(n, t + '-master').length + '/' + going(n, t + '-master').length).join(', ')]))}`); return s }

// ---- 1. Up from the job, in every town ----
const all = until('a master of each trade in every town', 3000, () => NAMES.every(n => TRADES.every(t => promoted.some(([u]) => u === `${n}-${t}-master`))))
notes.push(`each town had a master of its ${TRADES.join('s, ')}s after ${all} s, out of those very people and in a master's gear`)
until('a shopkeeper in every town', 1500, () => NAMES.every(n => shops.includes(n + '-shopkeeper')))
notes.push(`${shops.length} shopkeepers, workers before, after ${seconds} s`)

// ---- 2. And the next, once one is gone ----
const n = NAMES.find(n => are(n, 'fighter-master').length && are(n, 'fighter').length) ?? NAMES.find(n => are(n, 'fighter-master').length), [first] = are(n, 'fighter-master'), before = promoted.length
db.npc.key.update({...db.npc.key.find(first.key), health:0})
const next = until(`the next master of ${n}'s fighters`, 900, () => promoted.slice(before).some(([u, key]) => u === n + '-fighter-master' && key !== first.key))
notes.push(`${n}'s next master of the fighters came ${next} s after the first was gone`)
console.log(notes.join('; ')); console.log('PASS people')
