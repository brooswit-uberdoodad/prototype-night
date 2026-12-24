// What holds the towns' blocks up (server/world.json: `strength` and `bears` of
// towns.blocks), with the pinned engine's own rule and reducers.
// node server/support.test.cjs ENGINE_CHECKOUT
// ENGINE_CHECKOUT is the engine commit staging/static-void-package.lock.json
// locks, with network/world/node_modules (ci/engine.sh).
//   1. Every building of every town on every seed, as it is raised, stands: each
//      by itself, before there is anything beside it, and all of them together,
//      and so does every one of a town begun by any former order.
//      So whoever adds a building, a tile or a wider room, and makes something
//      its material can't carry, hears of it here, and nobody ever sees a town
//      that comes down by itself or a block its workers can't lay.
//   2. The playtester goals "span" and "collapse" can be done on every town's
//      Watchtower, gates and stretches of wall: without the two stones under a
//      raised pair on top the pair stays, held at its corners; without the ones
//      on either side of those as well, the pair falls and nothing else does.
//   3. A player does that on a gate's wall walk: crouched, with a sword, by the
//      game's own reducers. The pair goes with the last blow, once, for nobody's
//      gain, and a second player is told the same. The town takes the pair as
//      theirs as well as the four stones: twice every point of health lost,
//      off its score of them, and once on to each rival's.
'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const engine = path.resolve(process.argv[2] || ''), world = path.join(engine, 'network/world'), game = path.join(__dirname, '..')
assert(fs.existsSync(path.join(world, 'test-module.cjs')), 'usage: node server/support.test.cjs ENGINE_CHECKOUT')
const lock = JSON.parse(fs.readFileSync(path.join(game, 'staging/static-void-package.lock.json'), 'utf8'))
const oldLand = require('./levelled.cjs')(path.join(game, lock.world)) // rooms begun before natural land
const pack = JSON.parse(fs.readFileSync(oldLand, 'utf8')), {towns} = pack, notes = []
const ts = require(path.join(world, 'node_modules/typescript')), out = fs.mkdtempSync(path.join(os.tmpdir(), 'pn-support-'))
require(path.join(world, 'stage.cjs')).stage(out, {rules:path.join(game, lock.rules), world:oldLand, catalog:path.join(game, lock.tiles)})
const program = ts.createProgram(['survey', 'walk', 'items', 'arrow', 'spawns', 'impact', 'sweep', 'rules', 'nav', 'masonry', 'support', 'towns'].map(f => out + '/src/' + f + '.ts'),
  {strict:true, skipLibCheck:true, target:ts.ScriptTarget.ES2020, module:ts.ModuleKind.CommonJS, outDir:out + '/check'})
assert.equal(ts.getPreEmitDiagnostics(program).length, 0)
program.emit()
const {Support} = require(out + '/check/support.js'), {blockOf} = require(out + '/check/towns.js'), {packBlocks, SECTION} = require(out + '/check/masonry.js')
const {api, client, timer, db, survey, rolls} = require(path.join(world, 'test-module.cjs'))(out)

// ---- 1. All that is ever raised stands ----
/** The blocks of a work as the rule sees them. */
const piecesOf = (t, i) => survey.raisedAt(t, i).cubes.map(c => {
  const {lo, hi} = survey.spanOf(c), {strength, bears = true} = blockOf(towns, t.index, c.id)
  assert(strength >= 0, c.id + ' has a strength')
  return {x:c.x, z:c.z, lo, hi, strength, bears, there:true, id:c.id}
})
function holding(pieces, base) {
  const columns = new Map(), none = [], key = (x, z) => x * 65536 + z
  for (const p of pieces) { p.cost = p.would = undefined; const k = key(p.x, p.z), c = columns.get(k); if (c) c.push(p); else columns.set(k, [p]) }
  return new Support((x, z) => columns.get(key(x, z)) ?? none, () => base)
}
const stands = (pieces, base, what) => {
  const s = holding(pieces, base), bad = pieces.filter(p => !s.stands(p))
  assert.equal(bad.length, 0, `${what}: ${bad.length} blocks would not stand, the first ${bad[0]?.id} at ${bad[0]?.x},${bad[0]?.lo - base},${bad[0]?.z} costs ${bad[0]?.cost}, more than its ${bad[0]?.strength}`)
  for (const p of pieces) if (p.bears) most.set(p.id, Math.max(most.get(p.id) ?? 0, p.cost))
}
const most = new Map(), kinds = new Set(), BATTLED = ['tower', 'ring']
let blocks = 0, buildings = 0, pairs = 0
/** The raised pairs on top of a work with their stones under them: {pair, under, beside}, along x or z. */
function pairsOf(pieces) {
  const at = new Map(pieces.filter(p => p.bears).map(p => [[p.x, p.lo, p.z].join(), p])), top = Math.max(...pieces.filter(p => p.bears).map(p => p.lo)), found = []
  for (const p of pieces) if (p.lo === top && p.bears) for (const [dx, dz] of [[1, 0], [0, 1]]) {
    const by = (n, y, m = 0) => at.get([p.x + n * dx + m * dz, y, p.z + n * dz + m * dx].join())
    const row = [-1, 0, 1, 2].map(n => by(n, top - 1))
    if (!by(1, top) || by(-1, top) || by(2, top) || !row.every(Boolean) || [-1, 0, 1, 2].some(n => by(n, top, 1) || by(n, top, -1) || by(n, top - 1, 1) || by(n, top - 1, -1))) continue
    found.push({pair:[p, by(1, top)], under:[row[1], row[2]], beside:[row[0], row[3]], dx, dz})
  }
  return found
}
for (const seed of pack.seeds) for (const t of survey.townsOf(seed)) {
  const all = [], {base} = t.site
  t.plan.works.forEach((w, i) => {
    const pieces = piecesOf(t, i), what = `seed ${seed}, ${t.name}'s ${w.name} (${i})`
    stands(pieces, base, what + ' by itself')
    all.push(...pieces); blocks += pieces.length; if (w.name !== 'road') { buildings++; kinds.add(w.name) }
    // ---- 2. The goals ----
    if (!BATTLED.includes(w.name)) return
    const found = pairsOf(pieces)
    assert(found.length, `${what} has no raised pair on top`)
    for (const {pair, under, beside} of found) {
      const s = holding(pieces, base), fall = gone => { const down = []; for (let next = gone; next.length;) down.push(...next = s.fall(next)); return new Set(down) }
      assert.equal(fall(under).size, 0, what + ': the pair stays over a gap of two'); assert.equal(fall([beside[0]]).size, 0, what + ': and of three')
      assert.deepEqual(fall([beside[1]]), new Set(pair), what + ': and falls over one of four, alone')
      for (const p of pieces) p.there = true
      pairs++
    }
  })
  stands(all, base, `seed ${seed}, all of ${t.name}`)
}
// A town begun by a former order got as far by it as it did, and has the rest where there was room: other lots, other buildings.
const elsewhere = new Set()
for (const seed of pack.seeds) for (const t of survey.townsOf(seed)) (towns.former ?? []).forEach((names, order) => {
  for (let until = 1; until <= names.length; until++) {
    const old = survey.townSince(seed, t, [{order, until}])
    old.plan.works.forEach((w, i) => {
      const key = [t.index, w.structure, w.seed, w.door].join()
      if (w.name === 'road' || elsewhere.has(key)) return
      elsewhere.add(key); stands(piecesOf(old, i), t.site.base, `seed ${seed}, former order ${order} up to ${until}, ${t.name}'s ${w.name} (${i})`)
    })
  }
})
notes.push(`${elsewhere.size} more in towns begun by the ${(towns.former ?? []).length} former orders`)
assert.deepEqual([...kinds].sort(), [...new Set(towns.order)].sort(), 'every building there is was looked at')
notes.push(`${buildings} buildings on ${pack.seeds.length} seeds, ${blocks} blocks, stand alone and together`, `${pairs} raised pairs stay over a gap of three and fall over four`)

// ---- 3. By hand ----
const room = 'alpha', id = name => ({name, isEqual(o) { return o === this }, toHexString() { return 'c0ffee' + name }})
let clock = 1_000_000n, dice = 2463534242
const roll = () => { dice ^= dice << 13; dice ^= dice >>> 17; dice ^= dice << 5; return (dice >>> 0) / 4294967296 }
const a = client(id('A')), b = client(id('B')), people = [a, b]
const now = () => { for (const p of people) p.timestamp.microsSinceUnixEpoch = clock }
function run(seconds) {
  for (let i = 0; i < Math.round(seconds * 20); i++) {
    clock += 50_000n; now()
    while (rolls.length < 64) rolls.push(roll())
    for (const [table, turn] of [['attackClock', 'attackTurn'], ['shotClock', 'shotTurn']]) { const row = db[table].roomId.find(room); if (row) api[turn](timer(clock), {clock:row}) }
  }
}
now(); api.joinRoom(a, {roomId:room, intent:'host'}); api.joinRoom(b, {roomId:room, intent:'join'})
const me = () => db.player.identity.find(a.sender), body = () => db.motion.identity.find(a.sender)
const {id:sword} = db.item.insert({id:0n, roomId:room, def:'sword', owner:'', slot:'', scope:room, x:Math.round(me().x), z:Math.round(me().z)})
for (const [what, args] of [['pickUp', {itemId:sword}], ['moveItem', {itemId:sword, to:'kit0.mainHand'}], ['setDrawn', {drawn:true}]]) api[what](a, args)
assert.equal(db.item.id.find(sword).slot, 'kit0.mainHand')
for (let i = 0; i < 4; i++) { run(0.1); api.campTurn(timer(clock), {clock:db.campClock.roomId.find(room)}) } // the towns are founded
const t = survey.townsOf(survey.seedFor(room, 0))[0], {base} = t.site, town = room + '/' + t.name
// A gate that stands, as if the town had come to it. Nobody of the town's does anything from here on: no turn of theirs is run.
const index = t.plan.works.findIndex(w => w.name === 'ring'), {cubes, spots} = survey.raisedAt(t, index), work = town + '/' + index
const old = [...db.townWork.iter()].find(w => w.town === town && w.total), site = db.townSite.key.find(old.key)
assert.equal(old.key, town + '/' + old.index); assert(!db.townWork.key.find(work))
const span = of => [Math.min(...cubes.map(c => c[of])), Math.max(...cubes.map(c => c[of]))], [minX, maxX] = span('x'), [minZ, maxZ] = span('z')
const full = cubes.map(c => blockOf(towns, t.index, c.id).hits.toString(36)).join(''), sections = Math.ceil(full.length / SECTION)
db.townSite.insert({...site, key:work, name:'ring', index, minX, maxX, minZ, maxZ, sections})
db.townPlan.insert({...db.townPlan.key.find(old.key), key:work, blocks:packBlocks(cubes), full, spots:JSON.stringify(spots ?? [])})
for (let s = 0; s < sections; s++) db.townBlocks.insert({key:work + '/' + s, roomId:room, work, section:s, state:full.slice(s * SECTION, (s + 1) * SECTION)})
db.townWork.insert({...old, key:work, index, name:'ring', total:full.length, missing:0, hurt:0, finished:true})
const states = () => { let s = ''; for (let i = 0; i < sections; i++) s = s.padEnd(i * SECTION, '0') + (db.townBlocks.key.find(work + '/' + i)?.state ?? ''); return s.padEnd(full.length, '0') }
const nth = p => cubes.findIndex(c => c.x === p.x && c.z === p.z && survey.spanOf(c).lo === p.lo)
const missing = () => new Set([...states()].flatMap((c, i) => c === '0' ? [i] : []))
const pieces = piecesOf(t, index), feet = Math.max(...pieces.filter(p => p.bears).map(p => p.lo)) - 1
// The first pair with a walk to stand on behind it.
const boards = new Set(pieces.filter(p => p.hi === feet && p.hi - p.lo < 0.5).map(p => p.x + ',' + p.z)), clear = (x, z) => boards.has(x + ',' + z) && !pieces.some(p => p.x === x && p.z === z && p.lo >= feet)
let spot
for (const f of pairsOf(pieces)) for (const m of [1, -1]) spot ??= [-1, 0, 1, 2].every(n => clear(f.pair[0].x + n * f.dx + m * f.dz, f.pair[0].z + n * f.dz + m * f.dx)) ? {...f, m} : undefined
assert(spot, 'a pair with the walk behind it')
const ahead = {x:spot.m * spot.dz, z:spot.m * spot.dx}, face = p => ({x:p.x + ahead.x, z:p.z + ahead.z})
// Both come back where they were last seen, up there, so that the world is loaded round them.
for (const [p, at] of [[a, face(spot.under[0])], [b, face(spot.beside[1])]]) {
  api.leave(p); db.lastTile.identity.update({...db.lastTile.identity.find(p.sender), ...at, feet:base, feetSeed:BigInt(survey.seedFor(room, 0))}); api.joinRoom(p, {roomId:room, intent:'resume'})
}
const be = (p, {x, z}) => { db.player.identity.update({...db.player.identity.find(p.sender), x, z}); db.motion.identity.update({...db.motion.identity.find(p.sender), x, z, y:feet, vy:0, crouch:true}) }
be(b, {x:face(spot.beside[1]).x + ahead.x * 2, z:face(spot.beside[1]).z + ahead.z * 2}); be(a, face(spot.under[0]))
const text = v => JSON.stringify(v, (_, x) => typeof x === 'bigint' ? x + 'n' : x), wealth = () => text([[...db.townStock.iter()], db.town.key.find(town).gold, db.town.key.find(town).wood, [...db.item.iter()].length])
const seen = p => api.masonryInMyWindow(p).filter(r => r.work === work).sort((p, q) => p.section - q.section).map(r => r.state).join('')
const scores = p => Object.fromEntries(api.myReputation(p).map(r => [r.town.split('/').pop(), r.score])), rivals = towns.towns.filter(o => o.name !== t.name).map(o => o.name), naught = Object.fromEntries(towns.towns.map(o => [o.name, 0]))
const rich = wealth(), want = new Set
assert.deepEqual([scores(a), scores(b)], [naught, naught])
let blows = 0
const costs = []
for (const p of [...spot.under, ...spot.beside]) {
  want.add(nth(p)); be(a, face(p))
  const before = blows, said = scores(a)[t.name]
  while (states()[nth(p)] !== '0') {
    assert(blows - before < 6, `${blows - before} blows and it still stands: ${text(body())}, missing ${[...missing()]}`)
    api.windUp(a, {sequence:me().actionSeq + 1, ax:-ahead.x * 1e6, az:-ahead.z * 1e6, strafe:0}); api.cancelAttack(a); run(1.5); blows++
  }
  costs.push(said - scores(a)[t.name])
  if (p === spot.beside[1]) for (const q of spot.pair) want.add(nth(q))
  assert.deepEqual(missing(), want, 'just that')
}
// What it cost them, while a point comes back every three seconds.
const health = p => parseInt(full[nth(p)], 36), stones = [...spot.under, ...spot.beside], lost = [...stones, ...spot.pair].reduce((n, p) => n + health(p), 0), {block:rate, fade} = towns.reputation, faded = Math.ceil(blows * 1.5 / fade) + 1
const mine = scores(a)[t.name], theirs = rivals.map(n => scores(a)[n])
assert(-mine <= lost * rate.loss && -mine >= lost * rate.loss - faded, `${mine} for ${lost} points of health`)
assert.deepEqual(theirs, rivals.map(() => Math.min(lost * rate.gain, towns.reputation.most)), 'and half as much earned with every rival, which stays'); assert.deepEqual(scores(b), naught, 'the second player did nothing')
notes.push(`it cost them ${-mine} with ${t.name} (${costs.join(', ')}; the last with the pair) and earned them ${theirs[0]} with each of ${rivals.join(', ')}`)
assert.equal(wealth(), rich, 'nobody is paid for it'); assert.equal(db.townFall.count(), 0)
assert.equal(seen(a), states()); assert.equal(seen(b), seen(a), 'both are told the same')
assert.equal(db.townWork.key.find(work).missing, 6)
notes.push(`a player crouched on a wall walk took the four stones out in ${blows} blows, and the pair on them came down with the last`)
fs.rmSync(out, {recursive:true, force:true})
console.log('PASS support: ' + notes.join('; ') + `; dearest way of each block: ${[...most].sort(([p], [q]) => p - q).map(([id, cost]) => id + ' ' + cost).join(', ')}`)
