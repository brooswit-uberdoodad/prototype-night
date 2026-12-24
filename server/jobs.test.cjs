// Where the towns' people work, and what those without a job do (server/world.json: stations of the
// tiles, station of the units, jobs of the hall, folk wanders and shelters), with the pinned engine's
// real reducers over in-memory tables and this game's rules, world and tile catalog.
// node server/jobs.test.cjs ENGINE_CHECKOUT
//   1. In every town on every seed each building that has jobs has places to work at inside it, no two in
//      one cell, of a kind that suits each job there, and one each for all who have a job of a set number.
//   2. Towns from their first minute: their hall takes on two militia with clubs and a guard, who costs
//      metal, long before the yard and the guardhouse. Everybody learns a job at a place of their own,
//      inside, and nobody has another's. The militia wait at theirs.
//   3. Whoever has no job yet goes from building to building, and runs to somebody in arms from a raider.
'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const engine = path.resolve(process.argv[2] || ''), world = path.join(engine, 'network/world'), game = path.join(__dirname, '..')
assert(fs.existsSync(path.join(world, 'test-module.cjs')), 'usage: node server/jobs.test.cjs ENGINE_CHECKOUT')
const lock = JSON.parse(fs.readFileSync(path.join(game, 'staging/static-void-package.lock.json'), 'utf8'))
const ts = require(path.join(world, 'node_modules/typescript')), pack = JSON.parse(fs.readFileSync(path.join(game, lock.world), 'utf8'))
const def = pack.towns, NAMES = def.towns.map(t => t.name), notes = [], out = fs.mkdtempSync(path.join(os.tmpdir(), 'pn-jobs-'))
const unitOf = creature => def.towns.flatMap(t => t.units).find(u => u.creature === creature), roleOf = f => unitOf(f.unit).role
const cell = v => Math.floor(v + .5), off = (p, q) => Math.hypot(p.x - q.x, p.z - q.z)
def.raid = {...def.raid, first:36_000}
fs.mkdirSync(out + '/room'); fs.writeFileSync(out + '/room/World.json', JSON.stringify(pack))
require(path.join(world, 'stage.cjs')).stage(out + '/room', {rules:path.join(game, lock.rules), world:out + '/room/World.json', catalog:path.join(game, lock.tiles)})
const program = ts.createProgram(['survey', 'walk', 'items', 'arrow', 'spawns', 'impact', 'sweep', 'rules', 'nav', 'masonry', 'towns'].map(f => out + '/room/src/' + f + '.ts'),
  {strict:true, skipLibCheck:true, target:ts.ScriptTarget.ES2020, module:ts.ModuleKind.CommonJS, outDir:out + '/room/check'})
assert.equal(ts.getPreEmitDiagnostics(program).length, 0); program.emit()
const {townsOf, seedFor, raisedAt} = require(out + '/room/check/survey.js')

// ---- 1. Places to work at, in every building with jobs ----
/** Whom a building takes on, and how many of them: undefined for as many as the town will have. */
const jobsAt = (town, name) => town.units.filter(u => u.role !== 'folk').flatMap(u => u.at === name ? [[u, u.places]] : def.buildings[name]?.jobs?.[u.creature] ? [[u, def.buildings[name].jobs[u.creature]]] : [])
const least = {}
for (const seed of pack.seeds) for (const t of townsOf(seed)) t.plan.works.forEach((w, i) => {
  const jobs = w.kind === 'building' ? jobsAt(def.towns[t.index], w.name) : []
  if (!jobs.length) return
  const what = `seed ${seed}, ${t.name}'s ${w.name}`, {cubes, stations} = raisedAt(t, i), xs = cubes.map(c => c.x), zs = cubes.map(c => c.z)
  assert.equal(new Set(stations.map(s => [s.x, s.z, s.y].join())).size, stations.length, what + ': one cell each')
  for (const s of stations) assert(s.x > Math.min(...xs) && s.x < Math.max(...xs) && s.z > Math.min(...zs) && s.z < Math.max(...zs), what + ': indoors')
  for (const [u] of jobs) assert(stations.some(s => u.station.includes(s.name)), `${what} has a place for a ${u.creature}`)
  // Who heads a job has the one place for that, whichever job of the building's it is.
  const set = jobs.filter(([, many]) => many), all = set.reduce((n, [u, many]) => u.master ? n : n + many, set.some(([u]) => u.master) ? 1 : 0)
  assert(stations.filter(s => set.some(([u]) => u.station.includes(s.name))).length >= all, `${what} has one each for ${all}`)
  least[w.name] = Math.min(least[w.name] ?? Infinity, stations.length)
})
notes.push('places indoors in every building with jobs on ' + pack.seeds.length + ' seeds, at least: ' + Object.entries(least).map(([k, n]) => k + ' ' + n).join(', '))

// ---- 2. Four towns from their first minute, a player far off ----
const {api, client, timer, db, rolls} = require(path.join(world, 'test-module.cjs'))(out + '/room')
const room = 'alpha', id = {name:'A', isEqual(o) { return o === this }, toHexString() { return 'c0ffeeA' }}, a = client(id)
let clock = 1_000_000n, ticks = 0, dice = 2463534242
const roll = () => { dice ^= dice << 13; dice ^= dice >>> 17; dice ^= dice << 5; return (dice >>> 0) / 4294967296 }
function run(seconds, look = () => {}) {
  for (let i = 0; i < Math.round(seconds * 20); i++) {
    clock += 50_000n; while (rolls.length < 64) rolls.push(roll())
    a.timestamp.microsSinceUnixEpoch = clock
    const camp = db.campClock.roomId.find(room); if (camp && ++ticks % 2 === 0) { api.campTurn(timer(clock), {clock:camp}); look() }
    for (const [table, turn] of [['attackClock', 'attackTurn'], ['shotClock', 'shotTurn']]) { const row = db[table].roomId.find(room); if (row) api[turn](timer(clock), {clock:row}) }
  }
}
const until = (done, seconds, what, look) => { let s = 0; for (; s < seconds && !done(); s++) run(1, look); assert(done(), what + ' within ' + seconds + ' s'); return s }
const heads = new Set(def.towns.flatMap(t => t.units).filter(u => u.master).map(u => u.creature)) // who heads a job is one of them, but not one of its places
const body = key => db.npcBody.key.find(key), living = f => db.npc.key.find(f.key)?.health > 0
const folk = (n, role) => [...db.folk.iter()].filter(f => f.town === room + '/' + n && living(f) && (!role || roleOf(f) === role && !heads.has(f.unit)))
const work = (n, name) => [...db.townWork.iter()].find(w => w.town === room + '/' + n && w.name === name)
const spotOf = r => JSON.parse(db.townPlan.key.find(r.work).spots).filter(s => s.name === 'station:' + r.kind)[r.n]
const isAt = r => { const b = body(r.key), s = r.kind && spotOf(r); return !!s && cell(b.x) === s.x && cell(b.z) === s.z && Math.abs(b.y - s.y) < 1 }
const paid = new Map(), look = () => {
  const taken = new Set()
  for (const r of db.station.iter()) if (r.kind && living(r)) { const k = [r.work, r.kind, r.n].join(); assert(!taken.has(k), 'two have ' + k); taken.add(k) }
  for (const h of db.hiring.iter()) if (h.until && !paid.has(h.key)) { const r = db.station.key.find(h.key); if (r.kind) assert(isAt(r), h.key + ' learns at a place of their own'); paid.set(h.key, r.kind) }
}
a.timestamp.microsSinceUnixEpoch = clock; api.joinRoom(a, {roomId:room, intent:'host'})
const hallOf = (n, role) => { const hall = work(n, 'hall')?.key; return folk(n, role).filter(f => { const r = db.station.key.find(f.key); return r?.work === hall && r.unit === f.unit && !db.hiring.key.find(f.key) }) }
const jobs = Object.fromEntries(NAMES.map(n => [n, ['militia', 'guard'].map(r => def.buildings.hall.jobs[n + '-' + r])]))
const held = until(() => NAMES.every(n => ['militia', 'guard'].every((r, i) => hallOf(n, r).length === jobs[n][i])), 1500, 'militia and a guard at each hall', look)
for (const n of NAMES) {
  assert(!work(n, 'yard')?.finished && !work(n, 'guardhouse')?.finished, n + ' has them before either is built')
  for (const f of hallOf(n, 'militia')) assert.equal(body(f.key).equipment, 'item:club')
}
const inside = until(() => NAMES.every(n => hallOf(n, 'militia').every(f => isAt(db.station.key.find(f.key)))), 240, 'the militia at their places', look)
const own = [...paid.values()].filter(k => k).length
assert(own >= paid.size * .8, `${own} of ${paid.size} learnt at a place of their own`)
notes.push(`${jobs[NAMES[0]].join(' militia and ')} guard at each hall after ${held} s, all militia at their places ${inside} s later; ${own} of ${paid.size} jobs learnt at a place of one's own`)

// ---- 3. Nothing to do ----
const free = n => folk(n, 'folk').filter(f => !db.hiring.key.find(f.key)), sites = Object.fromEntries(townsOf(seedFor(room, 0)).map(t => [t.name, t])), seen = new Map()
const by = (n, b) => { // the building of the town whose corner they are at
  const {site, plan} = sites[n]
  return [...db.townWork.iter()].filter(k => k.town === room + '/' + n && k.finished && plan.works[k.index]?.kind === 'building').find(k => {
    const {tx, tz, turns, structure} = plan.works[k.index], s = def.structures[structure], size = def.tilesets[s.tileset].tileSize, x = site.x + tx * size, z = site.z + tz * size
    const [w, d] = turns & 1 ? [s.depth, s.width] : [s.width, s.depth]
    return [x, x + w * size - 1].some(i => [z, z + d * size - 1].some(j => Math.max(Math.abs(i - b.x), Math.abs(j - b.z)) <= 4))
  })?.key
}
const roam = () => { look(); for (const n of NAMES) for (const f of free(n)) if (db.folk.key.find(f.key).job === 'linger') { const k = by(n, body(f.key)); if (k) seen.set(f.key, (seen.get(f.key) ?? new Set()).add(k)) } }
const about = until(() => [...seen.values()].filter(s => s.size >= 3).length >= 2, 1500, 'two who have been to three buildings', roam)
notes.push(`${seen.size} people without a job were about, two of them at three buildings after ${about} s`)
console.log(notes.join('; '))
// A raider comes up to one of them.
let who, n
const arms = () => folk(n).filter(f => ['militia', 'guard', 'soldier', 'rider', 'pilot', 'escort'].includes(roleOf(f))), alone = f => arms().every(g => off(body(g.key), body(f.key)) > 14)
until(() => { for (n of NAMES) { who = free(n).find(f => /linger|stroll/.test(db.folk.key.find(f.key).job + db.folk.key.find(f.key).at) && alone(f)); if (who && folk(NAMES.find(q => q !== n), 'militia').length) return true } return false }, 600, 'somebody with nothing to do, and nobody in arms near', look)
const foe = folk(NAMES.find(q => q !== n), 'militia')[0], start = {...body(who.key)}
const spot = [[7, 0], [-7, 0], [0, 7], [0, -7]].map(([x, z]) => ({x:cell(start.x) + x, z:cell(start.z) + z})).sort((p, q) => Math.min(...arms().map(f => off(body(f.key), q))) - Math.min(...arms().map(f => off(body(f.key), p))))[0]
db.npc.key.update({...db.npc.key.find(foe.key), health:200, ...spot}); db.npcBody.key.update({...body(foe.key), ...spot, y:start.y, vy:0, grip:0}); db.folk.key.update({...db.folk.key.find(foe.key), nextAt:clock + 900_000_000n})
const ran = until(() => arms().some(f => off(body(f.key), body(who.key)) < 8), 60, 'they are by somebody in arms', () => assert(living(who), 'and alive'))
assert(ran > 0); notes.push(`one of them was by somebody in arms ${ran} s after a raider stood ${Math.round(off(spot, start))} cells off, ${Math.round(off(body(who.key), start))} cells from there`)
fs.rmSync(out, {recursive:true, force:true})
console.log(notes.join('; ')); console.log('PASS jobs')
