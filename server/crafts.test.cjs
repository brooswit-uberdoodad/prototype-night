// From an empty rack to a knight: whole towns make their own gear and take their people from one job to the next
// (server/world.json recipes, kits, `from`), with the pinned engine's real reducers over in-memory tables and this
// game's rules, world and tile catalog. gear.test.cjs has the lists by themselves.
// node server/crafts.test.cjs ENGINE_CHECKOUT
//   1. Towns that begin with no cloth, no gems and no made gear bring fiber home, weave it, and fit out workers,
//      militia, soldiers, a guard and a knight, each out of what was made there.
//   2. All the while: a piece is there once, and only when something was being made; whoever goes further is the
//      same person, at the building that teaches it, out of the job before, with all their gear on; never twice at one kind
//      of building, never sooner than that building takes the next; and there are always hands enough left.
'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const engine = path.resolve(process.argv[2] || ''), world = path.join(engine, 'network/world'), game = path.join(__dirname, '..')
assert(fs.existsSync(path.join(world, 'test-module.cjs')), 'usage: node server/crafts.test.cjs ENGINE_CHECKOUT')
const lock = JSON.parse(fs.readFileSync(path.join(game, 'staging/static-void-package.lock.json'), 'utf8'))
const pack = JSON.parse(fs.readFileSync(path.join(game, lock.world), 'utf8')), def = pack.towns, NAMES = def.towns.map(t => t.name)
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pn-crafts-')), notes = [], room = 'alpha', LONGEST = 1500, BUILT = 45 // works that stand on the first day, roads between them too: as far as the weavery

// All they build is there, and nobody marches. No cloth, no fiber, no gems: those are the hard ones to come by.
const data = JSON.parse(JSON.stringify(pack))
data.towns.start = {gold: 3000, wood: 3000, stone: 600, metal: 300, food: 400, built: BUILT, workers: 10}; data.towns.raid.first = 36_000
fs.writeFileSync(out + '/World.json', JSON.stringify(data))
require(path.join(world, 'stage.cjs')).stage(out, {rules: path.join(game, lock.rules), world: out + '/World.json', catalog: path.join(game, lock.tiles)})
const ts = require(path.join(world, 'node_modules/typescript'))
const program = ts.createProgram(['survey', 'walk', 'items', 'arrow', 'spawns', 'impact', 'sweep', 'rules', 'nav', 'masonry', 'towns'].map(f => out + '/src/' + f + '.ts'),
  {strict: true, skipLibCheck: true, target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, outDir: out + '/check'})
assert.equal(ts.getPreEmitDiagnostics(program).length, 0); program.emit()
const {api, client, timer, db, rolls} = require(path.join(world, 'test-module.cjs'))(out)
const a = client({name: 'A', isEqual(o) { return o === this }, toHexString() { return 'c0ffeeA' }})
const units = new Map(def.towns.flatMap(t => t.units).map(u => [u.creature, u])), short = c => c.split('-')[1]
const nameOf = town => town.slice(room.length + 1), recipe = c => def.buildings[db.townWork.key.find(c.work)?.name]?.recipes.find(r => r.name === c.recipe)
const sorted = l => [...l].sort().join()

let clock = 1_000_000n, ticks = 0, dice = 2463534242
const roll = () => { dice ^= dice << 13; dice ^= dice >>> 17; dice ^= dice << 5; return (dice >>> 0) / 4294967296 }
const now = () => Math.round(Number(clock / 1_000_000n))
a.timestamp.microsSinceUnixEpoch = clock; api.joinRoom(a, {roomId: room, intent: 'host'})
let stand = false

const seen = new Map(), was = new Map(), been = new Map(), took = new Map(), at = Object.fromEntries(NAMES.map(n => [n, {}]))
let busy = new Map(), crafted = 0, further = 0
function look() {
  // The first day is over once people live there. All but the wall stands then: that goes up afterwards, on open ground.
  if (!stand && NAMES.every(n => db.town.key.find(room + '/' + n)?.born)) {
    stand = true
    for (const n of NAMES) for (const b of new Set(def.order)) if (b !== 'ring') assert([...db.townWork.iter()].some(w => nameOf(w.town) === n && w.name === b && w.finished), `${n} begins with its ${b}`)
  }
  const people = [...db.folk.iter()], wears = new Map()
  // What was made, and where it is.
  const fresh = {}
  for (const i of db.item.iter()) {
    if (db.issued.id.find(i.id)) continue
    // Their pay came out of the town's gold, not off a bench. What an earlier job left them is in their backpack.
    if (i.def === 'gold' && i.owner.startsWith('npc:')) continue
    if (i.owner.startsWith('npc:') && !i.slot.startsWith('pack:')) (wears.get(i.owner) ?? wears.set(i.owner, []).get(i.owner)).push(i.def)
    // On the ground: the world's own, or somebody's who fell. Whoever finds it may keep it.
    if (!/^(stock|aside|npc):/.test(i.owner)) { seen.set(i.id, i.def); continue }
    if (!seen.has(i.id)) { const key = i.owner.replace(/^\w+:/, '') + ' ' + i.def; fresh[key] = (fresh[key] ?? 0) + 1; crafted++ }
    else assert.equal(seen.get(i.id), i.def, 'a piece stays what it is')
    seen.set(i.id, i.def)
  }
  const crafts = new Map([...db.craft.iter()].map(c => [c.key + ' ' + c.recipe, {...c}]))
  for (const [key, n] of Object.entries(fresh)) {
    const [town, item] = key.split(' ')
    // Done since the last look: paid for then, and gone or begun anew now.
    const done = [...busy].filter(([k, c]) => c.town === town && c.paid && recipe(c)?.items?.[item] && !(crafts.get(k)?.paid && crafts.get(k).until === c.until))
    assert(done.reduce((s, [, c]) => s + recipe(c).items[item], 0) >= n, `${n} ${item} in ${nameOf(town)} at ${now()} s, and nobody made it`)
  }
  for (const c of busy.values()) if (recipe(c)?.to?.cloth && c.paid) at[nameOf(c.town)].woven ??= now()
  busy = crafts
  // Who they are now.
  for (const f of people) {
    const old = was.get(f.key), u = units.get(f.unit), n = nameOf(f.town), hp = db.npc.key.find(f.key)
    if (!hp?.health) continue
    if (old && old !== f.unit) {
      const what = `${f.key}, ${old} and now ${f.unit}, at ${now()} s`, on = wears.get('npc:' + f.key) ?? [], sets = u.kit?.map(k => sorted(Object.values(k)))
      assert(u.from ? u.from.includes(old) : units.get(old).role === 'folk', what + ': out of the job before')
      if (sets && (!u.least || u.role === 'guard')) assert(sets.includes(sorted(on)), `${what}: has all they need: ${on}`)
      if (sets?.includes(sorted(on))) at[n][short(f.unit)] ??= now()
      if (u.least) for (const slot of u.least) assert(u.kit.some(k => on.includes(k[slot])), what + ': nobody starts without their ' + slot)
      if (u.from) {
        const mine = db.station.key.find(f.key), b = mine && db.townWork.key.find(mine.work), body = db.npcBody.key.find(f.key)
        assert(b, what + ': has a place somewhere'); assert(b.name === u.at || (b.name === 'outpost' ? def.outposts : def.buildings[b.name])?.jobs?.[f.unit], `${what}: at a ${b.name}`)
        const where = been.get(f.key) ?? been.set(f.key, new Set()).get(f.key)
        assert(!where.has(b.name), what + ': only once at one kind of building'); where.add(b.name)
        if (u.cooldown) { assert(now() - (took.get(b.key) ?? -Infinity) >= u.cooldown - 1, what + ': too soon after the last one there'); took.set(b.key, now()) }
        assert(body, what); further++
      }
    }
    was.set(f.key, f.unit)
    if (['worker', 'militia'].includes(u.role) && sorted(wears.get('npc:' + f.key) ?? []) === sorted(Object.values(u.kit[0]))) at[n][u.role] ??= now()
  }
  for (const n of NAMES) if (at[n].worker) assert(people.filter(f => nameOf(f.town) === n && units.get(f.unit).role === 'worker' && db.npc.key.find(f.key)?.health).length >= def.folk.hands, `${n} keeps hands enough at ${now()} s`)
}
const STEPS = ['woven', 'worker', 'militia', 'fighter', 'guard', 'knight'], done = () => NAMES.every(n => STEPS.every(s => at[n][s] !== undefined))
for (let i = 0; i < LONGEST * 20 && !done(); i++) {
  clock += 50_000n; while (rolls.length < 64) rolls.push(roll())
  a.timestamp.microsSinceUnixEpoch = clock
  const camp = db.campClock.roomId.find(room); if (camp && ++ticks % 2 === 0) { api.campTurn(timer(clock), {clock: camp}); look() }
  // Blows and shots land too: whoever strays in has to be beaten, or nobody goes back to work.
  for (const [table, turn] of [['attackClock', 'attackTurn'], ['shotClock', 'shotTurn']]) { const row = db[table].roomId.find(room); if (row) api[turn](timer(clock), {clock: row}) }
}
assert(stand, 'they stand'); assert(done(), `everybody got there within ${LONGEST} s: ` + JSON.stringify(at))
notes.push(...NAMES.map(n => n + ' ' + STEPS.map(s => `${s} ${at[n][s]} s`).join(', ')), `${crafted} pieces made, ${further} people went further`)
console.log(notes.join('\n') + '\nPASS crafts')
