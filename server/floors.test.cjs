// The laid floors of this game's buildings (server/world.json: `ground` of the
// tower and keep tilesets and of `towns`), on both coast worlds, with the pinned
// engine's real reducers over in-memory tables.
// node server/floors.test.cjs ENGINE_CHECKOUT [OLD_ENGINE OLD_GAME]
// ENGINE_CHECKOUT is the engine commit staging/static-void-package.lock.json
// locks, with network/world/node_modules (ci/engine.sh). The game before is this
// one's data without the floors; or, with OLD_ENGINE and OLD_GAME, checkouts of
// the two as they were published. In each room:
//   1. two towns grow for some minutes under the game before, and are then
//      loaded into this one: every saved row of theirs stays as it was, and all
//      their buildings have floors at once. Then they go on building by the same
//      blueprints;
//   2. in the tower, the nearest ruin and a town's hall, every ground cell a
//      player can walk to has a floor, in a colour far from the land it lies on
//      and from the walls around it, and the player walks from outside through
//      the door to the farthest of them without a step up or down.
// The floors are to look at: they cost a town nothing, nobody builds or breaks
// them, and what a building is made of and how it is paid for is as it was.
'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const [, , engine = '', oldEngine = engine, oldGame] = process.argv, game = path.join(__dirname, '..')
assert(fs.existsSync(path.join(engine, 'network/world/test-module.cjs')), 'usage: node server/floors.test.cjs ENGINE_CHECKOUT [OLD_ENGINE OLD_GAME]')
const lock = JSON.parse(fs.readFileSync(path.join(game, 'staging/static-void-package.lock.json'), 'utf8'))
const ts = require(path.resolve(engine, 'network/world/node_modules/typescript')), made = []

function build(engine, game, change) {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pn-floors-')), world = path.resolve(engine, 'network/world')
  made.push(out)
  let file = path.join(game, lock.world)
  const pack = JSON.parse(fs.readFileSync(file, 'utf8'))
  if (change) { change(pack); file = out + '/World.json'; fs.writeFileSync(file, JSON.stringify(pack)) }
  require(path.join(world, 'stage.cjs')).stage(out, {rules:path.join(game, lock.rules), world:file, catalog:path.join(game, lock.tiles)})
  const program = ts.createProgram(['survey', 'walk', 'items', 'arrow', 'spawns', 'impact', 'sweep', 'rules', 'nav', 'masonry', 'towns'].map(f => out + '/src/' + f + '.ts'),
    {strict:true, skipLibCheck:true, target:ts.ScriptTarget.ES2020, module:ts.ModuleKind.CommonJS, outDir:out + '/check'})
  assert.equal(ts.getPreEmitDiagnostics(program).length, 0)
  program.emit()
  return {pack, out, on:tables => require(path.join(world, 'test-module.cjs'))(out, tables)}
}
const next = build(engine, game), {tilesets, towns} = next.pack
const {findPath, flood, steer} = require(next.out + '/check/nav.js')
for (const [what, set] of Object.entries({tower:tilesets.tower, ruins:tilesets.keep, towns})) assert(set.ground, `the ${what} have a floor`)
const old = oldGame ? build(oldEngine, oldGame) : build(engine, game, p => { for (const set of [...Object.values(p.tilesets), p.towns]) delete set.ground })
assert(!old.pack.towns.ground, 'the game before had none')

// ---- What a floor looks like beside what is around it ----
const catalog = new Map(JSON.parse(fs.readFileSync(path.join(game, lock.tiles), 'utf8')).definitions.map(d => [d.id, d]))
const art = new Map(JSON.parse(fs.readFileSync(path.join(game, 'Assets/Resources/PrototypeNightPropArt.json'), 'utf8')).props.map(p => [p.id, p.boxes]))
const lab = rgb => { // CIE Lab, where a distance of 20 is plain to see
  const [r, g, b] = [16, 8, 0].map(s => (rgb >> s & 255) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)
  const [x, y, z] = [(.4124 * r + .3576 * g + .1805 * b) / .95047, .2126 * r + .7152 * g + .0722 * b, (.0193 * r + .1192 * g + .9505 * b) / 1.08883].map(t => t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)]
}
const apart = (a, b) => Math.hypot(...lab(a).map((v, i) => v - lab(b)[i]))
const source = fs.readFileSync(path.join(engine, 'Packages/com.brooswit.staticvoid/Runtime/StreamedWorld.cs'), 'utf8')
const biomes = [...source.slice(source.indexOf('Color32[] BiomeColors')).split('};')[0].matchAll(/Color32\((\d+), (\d+), (\d+), 255\)/g)].map(m => m[1] << 16 | m[2] << 8 | m[3] - 0)
assert.equal(biomes.length, 8)
// The floor a flat tile shows: its box over the whole cell, a little proud of the ground.
const slabOf = id => (art.get(id) ?? catalog.get(id).boxes).find(b => b.width === 1 && b.depth === 1 && !b.x && !b.z && Math.abs(b.base + b.height - .03) < 1e-9)?.rgb
for (const id of art.keys()) if (catalog.get(id)) assert.equal(slabOf(id), id === 202 ? slabOf(202) : undefined, 'no other prop has grown a floor')
assert(slabOf(202) !== undefined && slabOf(202) === slabOf(tilesets.keep.ground), 'the floor goes on under a brazier')

const NAMES = towns.towns.map(t => t.name), notes = [], least = {land:Infinity, wall:Infinity}
let clock = 1_000_000n, ticks = 0, dice = 2463534242
const roll = () => { dice ^= dice << 13; dice ^= dice >>> 17; dice ^= dice << 5; return (dice >>> 0) / 4294967296 }
const show = v => JSON.stringify(v, (_, x) => typeof x === 'bigint' ? x + 'n' : x)
const TABLES = ['town', 'townWork', 'townPlan', 'townSite', 'townBlocks', 'felling', 'training', 'folk', 'npc', 'npcBody', 'item']

for (const [r, room] of ['alpha', 'beta'].entries()) {
  // ---- 1. A saved room ----
  const seed = next.pack.terrain.profile.seeds[r], was = old.on(), id = {name:room, isEqual(o) { return o === this }, toHexString() { return 'f100' + r }}
  let m = was, p = m.client(id)
  const run = seconds => {
    for (let i = 0; i < seconds * 20; i++) {
      clock += 50_000n; p.timestamp.microsSinceUnixEpoch = clock
      while (m.rolls.length < 64) m.rolls.push(roll())
      const camp = m.db.campClock.roomId.find(room); if (camp && ++ticks % 2 === 0) m.api.campTurn(m.timer(clock), {clock:camp})
      for (const [table, turn] of [['attackClock', 'attackTurn'], ['shotClock', 'shotTurn']]) { const row = m.db[table].roomId.find(room); if (row) m.api[turn](m.timer(clock), {clock:row}) }
    }
  }
  p.timestamp.microsSinceUnixEpoch = clock
  m.api.joinRoom(p, {roomId:room, intent:'host'})
  run(7 * 60)
  const saved = () => TABLES.map(t => show([...was.db[t].iter()].map(show).sort())), before = saved(), blueprints = new Map([...was.db.townPlan.iter()].map(w => [w.key, w.blocks]))
  const {db, api, survey} = m = {...next.on(was.db)}
  // Everything a player near each building is told of it, and what stands of its floor.
  const stand = (x, z) => { for (const t of ['player', 'motion', 'explorer']) db[t].identity.update({...db[t].identity.find(id), x, z}) }
  const floors = () => {
    const found = new Map()
    for (const s of [...db.townSite.iter()]) {
      const w = db.townWork.key.find(s.key); if (!w || w.name === 'road') continue
      stand(s.minX, s.minZ)
      const row = api.worksInMyWindow(p).find(v => v.key === w.key), blocks = JSON.parse(row.blocks), cells = new Map(), down = new Set()
      for (let i = w.total * 5; i < blocks.length; i += 5) { assert.equal(blocks[i + 2], s.minY ?? blocks[i + 2]); cells.set(blocks[i + 1] + ',' + blocks[i + 3], blocks[i]) }
      let state = ''; for (const part of api.masonryInMyWindow(p).filter(v => v.work === w.key).sort((a, b) => a.section - b.section)) state = state.padEnd(part.section * 128, '0') + part.state
      for (let i = w.total; i < state.length; i++) if (state[i] === '1') down.add(blocks[i * 5 + 1] + ',' + blocks[i * 5 + 3])
      assert.equal(cells.size, (s.maxX - s.minX + 1) * (s.maxZ - s.minZ + 1), `${w.key} has a floor over all of it`)
      if (w.finished) assert.equal(down.size, cells.size, `all of ${w.key}'s floor is down`)
      found.set(w.key, {...w, cells, down, blocks, site:s})
    }
    return found
  }
  const first = floors(); assert.deepEqual(saved(), before, room + ': the update leaves every saved row of the towns as it was')
  const kept = [...first.values()].filter(w => w.finished).length; assert(kept >= 4, `${kept} buildings stood`)
  stand(0, 0)
  { const back = m.client(id); back.timestamp.microsSinceUnixEpoch = clock; api.leave(back); api.joinRoom(back, {roomId:room, intent:'resume'}); p = back } // the page loads again
  run(120)
  for (const [key, blocks] of blueprints) assert.equal(db.townPlan.key.find(key)?.blocks, blocks, key + ' keeps its blueprint')
  for (const w of first.values()) { const now = db.townWork.key.find(w.key); assert(now.index === w.index && (!w.finished || now.finished), w.key + ' keeps its place') }
  assert([...db.townWork.iter()].reduce((n, w) => n + w.total - w.missing, 0) > [...first.values()].reduce((n, w) => n + w.total - w.missing, 0), 'and they go on building')
  const grown = floors()

  // ---- 2. On foot ----
  const bodyOf = () => db.motion.identity.find(id), text = c => `${c.x},${c.z}`
  const chunk = (x, z) => JSON.parse(survey.materialize(room, seed, Math.floor(x / survey.size), Math.floor(z / survey.size)))
  const biomeAt = (x, z) => { const c = chunk(x, z); return Number(c.land[(z - c.cz * survey.size) * (survey.size + 1) + x - c.cx * survey.size]) }
  const regions = new Map()
  for (let cz = -5; cz <= 5; cz++) for (let cx = -5; cx <= 5; cx++) for (const g of JSON.parse(survey.materialize(room, seed, cx, cz)).regions) regions.set(show(g), g)
  const near = name => [...regions.values()].filter(g => g.name === name).sort((a, b) => Math.hypot(a.minX, a.minZ) - Math.hypot(b.minX, b.minZ))[0]
  const hall = [...grown.values()].find(w => w.town === room + '/' + NAMES[r] && w.name === 'hall'), tower = near('tower'), ruin = near('ruin')
  const laid = (g, pick) => { const cells = new Map()
    for (let cx = Math.floor(g.minX / survey.size); cx <= Math.floor(g.maxX / survey.size); cx++) for (let cz = Math.floor(g.minZ / survey.size); cz <= Math.floor(g.maxZ / survey.size); cz++)
      for (const c of pick(chunk(cx * survey.size, cz * survey.size))) cells.set(text(c), c.id)
    return cells }
  const places = [
    {what:'the tower', box:tower, base:tower.base, cells:laid(tower, c => (c.cubes ?? []).filter(q => q.y === tower.base && q.id === tilesets.tower.ground)), walls:[600, 601].map(i => catalog.get(i).rgb), colour:i => catalog.get(i).rgb},
    {what:'a ruin', box:ruin, base:0, cells:laid(ruin, c => c.tiles.filter(t => t.id === tilesets.keep.ground || t.id === 202)), walls:[200, 201].map(i => catalog.get(i).boxes[0].rgb), colour:slabOf},
    {what:NAMES[r] + "'s hall", box:hall.site, base:survey.townsOf(seed).find(t => t.name === NAMES[r]).site.base, cells:hall.cells, walls:[r ? 730 : 700].map(i => catalog.get(i).rgb), colour:i => catalog.get(i).rgb},
  ]
  for (const {what, box, base, cells, walls, colour} of places) {
    const at = `seed ${seed}: ${what}`, within = c => c.x >= box.minX && c.x <= box.maxX && c.z >= box.minZ && c.z <= box.maxZ
    // Nobody in the way or in a fight: this is about the ground.
    const clear = () => { for (const n of [...db.npc.iter()]) if (n.health) db.npc.key.update({...n, health:0}); const beast = db.entity.roomId.find(room); if (beast?.health) db.entity.roomId.update({...beast, health:0}) }
    api.leave(p)
    const town = what.includes('hall'), spot = {x:box.minX - 2, z:Math.round((box.minZ + box.maxZ) / 2)}
    db.lastTile.identity.update({...db.lastTile.identity.find(id), ...spot, feet:town ? base : 0, feetSeed:BigInt(db.room.roomId.find(room).seedIndex)})
    p = m.client(id); p.timestamp.microsSinceUnixEpoch = clock; api.joinRoom(p, {roomId:room, intent:'resume'}); clear(); run(.3); clear()
    const s = api.inside.sceneOf({...m.timer(clock), timestamp:{microsSinceUnixEpoch:clock}}, room, true), g = {columns:s.columns, solid:s.solid}
    const from = {x:Math.round(bodyOf().x), z:Math.round(bodyOf().z), y:bodyOf().y}, around = (x, z) => x > box.minX - 8 && x < box.maxX + 8 && z > box.minZ - 8 && z < box.maxZ + 8
    const ground = flood(g, from, {inside:around, hands:false}).filter(c => within(c) && Math.abs(c.y - base) < .5)
    assert(ground.length > 25, `${at} can be walked into: ${ground.length} cells from ${show(from)}`)
    for (const c of ground) {
      const id = cells.get(text(c)); assert(id !== undefined, `${at} has bare ground at ${text(c)}`)
      least.land = Math.min(least.land, apart(colour(id), biomes[biomeAt(c.x, c.z)]))
      for (const wall of walls) least.wall = Math.min(least.wall, apart(colour(id), wall))
    }
    const goal = ground.reduce((a, b) => Math.hypot(b.x - from.x, b.z - from.z) > Math.hypot(a.x - from.x, a.z - from.z) ? b : a)
    const way = findPath(g, from, [goal], {hands:false}); assert(way, `${at}: a way to ${text(goal)}`)
    let steps = 0
    for (let i = 0; i < way.length && steps < way.length * 12 + 200; steps++) {
      const go = steer(bodyOf(), way, i); i = go.at; if (i >= way.length) break
      api.stepIntent(p, {sequence:bodyOf().sequence + 1, mx:go.mx, mz:go.mz, act:go.act}); run(.05); clear()
      const b = bodyOf(); if (within({x:b.x, z:b.z})) assert.equal(b.y, base, `${at} is level underfoot at ${b.x},${b.z}`)
    }
    assert(Math.hypot(bodyOf().x - goal.x, bodyOf().z - goal.z) < .5, `${at}: walked to ${text(goal)}, stands at ${text(bodyOf())}`)
    notes.push(`${at}: ${ground.length} cells to walk on, all with a floor, crossed in ${steps} steps`)
  }
  notes.push(`${room}'s towns kept all they had, with floors in ${kept} finished buildings at once and in ${[...grown.values()].filter(w => w.finished).length} two minutes on`)
}
assert(least.land >= 20 && least.wall >= 20, 'floors stand out from land and wall: ' + show(least))
for (const out of made) fs.rmSync(out, {recursive:true, force:true})
console.log(`PASS floors: ${notes.join('; ')}; a floor is at least ${Math.round(least.land)} from the land under it and ${Math.round(least.wall)} from the walls around it, in colour`)
