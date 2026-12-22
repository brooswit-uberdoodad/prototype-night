// The coast worlds of this game's world pack (server/world.json
// terrain.profile), with the pinned engine's real reducers over in-memory
// tables and this game's rules, world and tile catalog.
// node server/landscape.test.cjs ENGINE_CHECKOUT
// The checkout is the engine commit staging/static-void-package.lock.json
// locks, with network/world/node_modules (ci/engine.sh). On both worlds:
//   1. the tower and both towns stand on dry, level ground, and trees and
//      shrubs only where they grow;
//   2. a player walks from the start down to the water and up to the snow
//      with nine chunks loaded, while all of their distant view stays there;
//   3. a second player gets the same land;
// and the older worlds have no sea and no distant view. The engine's own
// network/world/coast.test.cjs covers the generation and streaming rules.
'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const engine = path.resolve(process.argv[2] || '')
const world = path.join(engine, 'network/world')
assert(fs.existsSync(path.join(world, 'test-module.cjs')), 'usage: node server/landscape.test.cjs ENGINE_CHECKOUT')
const game = path.join(__dirname, '..')
const lock = JSON.parse(fs.readFileSync(path.join(game, 'staging/static-void-package.lock.json'), 'utf8'))
const ts = require(path.join(world, 'node_modules/typescript'))

const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pn-landscape-'))
require(path.join(world, 'stage.cjs')).stage(out, {rules:path.join(game, lock.rules),
  world:path.join(game, lock.world), catalog:path.join(game, lock.tiles)})
const program = ts.createProgram(['survey', 'walk', 'items', 'arrow', 'spawns', 'impact', 'sweep', 'rules'].map(f => out + '/src/' + f + '.ts'),
  {strict:true, skipLibCheck:true, target:ts.ScriptTarget.ES2020, module:ts.ModuleKind.CommonJS, outDir:out + '/check'})
const errors = ts.getPreEmitDiagnostics(program)
assert.equal(errors.length, 0, ts.formatDiagnostics(errors, {getCanonicalFileName:f => f, getCurrentDirectory:() => out, getNewLine:() => '\n'}))
program.emit()

const {api, client, timer, db, survey} = require(path.join(world, 'test-module.cjs'))(out)
const pack = JSON.parse(fs.readFileSync(path.join(game, lock.world), 'utf8'))
const {size} = survey, coasts = pack.terrain.profile.seeds
// The playtest room is on alpha's ground (server/playtest.test.cjs).
const rooms = survey.rooms.filter(r => r !== 'playtest')
assert.equal(survey.seedFor('playtest', 0), coasts[0])
const TREE = 20, SHRUB = 21, DRY = 0.5
assert.equal(coasts.length, rooms.length, 'a coast world for each room')

let now = 1_000_000n
const id = name => ({name, isEqual(o) { return o === this }, toHexString() { return 'c0a57' + name }})
const call = (who, name, args = {}) => { who.timestamp.microsSinceUnixEpoch = now; return api[name](who, args) }

const notes = []
rooms.forEach((room, r) => {
  const seed = survey.seedFor(room, 0)
  assert.equal(seed, coasts[r], room + ' starts on a coast world')
  const land = (x, z) => survey.landAt(seed, x, z)

  // ---- 1. What stands on it ----
  let trees = 0
  for (let cz = -6; cz < 6; cz++) for (let cx = -6; cx < 6; cx++) {
    const c = JSON.parse(survey.materialize(room, seed, cx, cz))
    for (const t of c.tiles) {
      const g = land(t.x, t.z)
      assert(g.height > 0, `seed ${seed}: object ${t.id} stands in the sea at ${t.x},${t.z}`)
      if (t.id !== TREE && t.id !== SHRUB) continue
      trees++
      assert(g.height >= DRY && ['grass', 'forest', 'hills'].includes(g.biome), `seed ${seed}: a plant on ${g.biome} at ${t.x},${t.z}`)
    }
    for (const reg of c.regions.filter(reg => reg.kind === 'tower')) {
      const x = Math.round((reg.minX + reg.maxX) / 2), z = Math.round((reg.minZ + reg.maxZ) / 2)
      assert(survey.buildable(seed, x, z, 12), `seed ${seed}: the tower stands on uneven ground`)
    }
  }
  assert(trees > 20, `seed ${seed}: plants grow`)
  assert.equal(survey.townsOf(seed).length, pack.towns.towns.length)
  for (const {name, site} of survey.townsOf(seed)) assert(site.base > DRY, `seed ${seed}: ${name} stands on dry ground`)

  // ---- 2. From the water to the snow ----
  const ann = client(id('a' + r)), bob = client(id('b' + r))
  call(ann, 'joinRoom', {roomId:room, intent:'host'})
  const tick = () => { const clock = db.farClock.roomId.find(room); if (clock) api.farTurn(timer(now), {clock}); return !!clock }
  const view = who => api.viewDistance(who)[0]
  for (let i = 0; tick(); i++) assert(i < 60, 'the first view is made')
  assert.deepEqual([view(ann).cells, view(ann).most], [pack.terrain.profile.view.default, pack.terrain.profile.view.max])
  const at = () => db.motion.identity.find(ann.sender)
  let solid = new Map(), window = '', chunks = 0, sequence = 0, inputs = 0
  const open = (x, z) => {
    // Whoever stands there is in the way too: the creature by the start, the people round a fire.
    for (const b of [db.entity.roomId.find(room), ...[...db.npc.iter()].filter(n => n.roomId === room)])
      if (b?.health && Math.max(Math.abs(b.x - x), Math.abs(b.z - z)) < 2) return false
    const p = db.chunk.key.find(room + ':' + Math.floor(x / size) + ':' + Math.floor(z / size))
    if (!p) return false
    if (!solid.has(p.key)) solid.set(p.key, {cells:survey.solidCells(p.payload), towers:survey.towersOf(p.payload).regions})
    const {cells, towers} = solid.get(p.key)   // round the tower, not through it
    return !cells.has(x + ',' + z) && !towers.some(t => x >= t.minX - 1 && x <= t.maxX + 1 && z >= t.minZ - 1 && z <= t.maxZ + 1)
  }
  // The open cell nearest a goal, by breadth-first search over the loaded chunks, and the way there.
  const way = to => {
    const start = {x:Math.round(at().x), z:Math.round(at().z)}, key = c => c.x + ',' + c.z
    const far = c => Math.hypot(c.x - to.x, c.z - to.z), from = new Map([[key(start), undefined]]), queue = [start]
    let best = start
    for (let q = 0; q < queue.length && q < 4000; q++) {
      const c = queue[q]
      if (far(c) < far(best)) best = c
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const n = {x:c.x + dx, z:c.z + dz}
        if (from.has(key(n)) || !open(n.x, n.z)) continue
        from.set(key(n), c); queue.push(n)
      }
    }
    const steps = []
    for (let c = best; c; c = from.get(key(c))) steps.push(c)
    return steps.reverse().slice(1, 40)
  }
  const met = new Set()
  const walk = (to, done) => {
    for (let leg = 0; leg < 120; leg++) for (const c of way(to)) {
      for (let i = 0; ; i++) {
        const dx = c.x - at().x, dz = c.z - at().z, d = Math.hypot(dx, dz)
        if (d < 0.12) break
        assert(i < 20, `seed ${seed}: stuck at ${at().x},${at().z}`)
        now += 50_000n; inputs++
        call(ann, 'walkIntent', {sequence:++sequence, mx:Math.round(dx / d * 1000 * Math.min(1, d / 0.2)), mz:Math.round(dz / d * 1000 * Math.min(1, d / 0.2))})
        tick()
        assert.equal(api.distantLand(ann).length, view(ann).tiles, `seed ${seed}: the distant view is whole at every step`)
      }
      const w = Math.floor(c.x / size) + ',' + Math.floor(c.z / size)
      if (w !== window) { window = w; solid = new Map() }
      chunks = Math.max(chunks, [...db.chunk.iter()].filter(k => k.roomId === room).length)
      met.add(land(c.x, c.z).biome)
      if (done(land(c.x, c.z))) return land(c.x, c.z)
    }
    assert.fail(`seed ${seed}: never got to ${to.x},${to.z}`)
  }
  const nearest = test => {
    let best
    for (let z = -600; z <= 600; z += 12) for (let x = -600; x <= 600; x += 12)
      if (test(land(x, z)) && (!best || Math.hypot(x, z) < Math.hypot(best.x, best.z))) best = {x, z}
    return best
  }
  const low = walk(nearest(l => l.height < -3), l => l.biome === 'shallows')
  const high = walk(nearest(l => l.biome === 'snow'), l => l.biome === 'snow')
  for (const b of ['shallows', 'beach', 'grass', 'hills', 'rock', 'snow']) assert(met.has(b), `seed ${seed}: the way crosses ${b}`)
  assert.equal(chunks, 9, 'the view brings no chunks')

  // ---- 3. Two players, one land ----
  for (let i = 0; tick(); i++) assert(i < 60)
  call(bob, 'joinRoom', {roomId:room, intent:'join'})
  for (let i = 0; tick(); i++) assert(i < 60)
  const theirs = new Map(api.distantLand(bob).map(t => [t.key, t.payload]))
  const shared = api.distantLand(ann).filter(t => theirs.has(t.key))
  assert(shared.length > 0 && shared.every(t => theirs.get(t.key) === t.payload), `seed ${seed}: both players hold the same distant land`)
  notes.push(`${seed}: ${low.height.toFixed(2)} to ${high.height.toFixed(1)} in ${inputs} steps, ${trees} plants near the start`)
  call(bob, 'leave'); call(ann, 'leave')
})

// ---- The older worlds ----
const old = pack.seeds.filter(s => !coasts.includes(s))
assert(old.length >= 4)
for (const seed of old) {
  assert.equal(survey.viewFor(seed).max, 0, `seed ${seed}: no distant view`)
  const c = JSON.parse(survey.materialize('alpha', seed, 0, 0))
  assert(!('sea' in c) && !('land' in c), `seed ${seed}: an older world gained a sea`)
}
fs.rmSync(out, {recursive:true, force:true})
console.log('PASS landscape, water to snow on both coast worlds with nine chunks and a whole view: ' + notes.join('; ') + '; ' + old.length + ' older worlds have no sea')
