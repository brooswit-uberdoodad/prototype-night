// The ground floors of this game's buildings (server/world.json: `floor` of the
// tower, keep and town tilesets), on both coast worlds, with the pinned engine's
// real reducers over in-memory tables. They are the tiles upstairs has: blocks
// that are paid for, laid, broken and mended like any other.
// node server/floors.test.cjs ENGINE_CHECKOUT [OLD_ENGINE OLD_GAME]
// ENGINE_CHECKOUT is the engine commit staging/static-void-package.lock.json
// locks, with network/world/node_modules (ci/engine.sh). In each room:
//   1. two towns grow until some buildings stand and another is half built, some
//      of their blocks are damaged and some knocked out, and they are saved as
//      they were when a ground floor was only drawn. The game before is this one
//      with those tiles taken out of what is saved; or, with OLD_ENGINE and
//      OLD_GAME, checkouts of the two as they were published. The first look by
//      this game gives every building the plan a new one has: each block it had
//      is as it was by what and where it is, all of the floor lies in a finished
//      building and part of it in a half built one, nobody has paid, and
//      whoever could walk through it still can. A second look changes nothing.
//      Then the towns mend and finish what they had;
//   2. in the tower, the nearest ruin and a town's hall, every ground cell a
//      player can walk to has one floor tile, level with the ground at the door,
//      and the player walks from outside to the farthest without a step up or down.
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
  let file = require('./levelled.cjs')(require('./legacy-world.cjs')(path.join(game, lock.world))) // rooms begun before natural land
  const pack = JSON.parse(fs.readFileSync(file, 'utf8'))
  if (change) { change(pack); file = out + '/World.json'; fs.writeFileSync(file, JSON.stringify(pack)) }
  require(path.join(world, 'stage.cjs')).stage(out, {rules:path.join(game, lock.rules), world:file, catalog:path.join(game, lock.tiles)})
  const program = ts.createProgram(['survey', 'walk', 'items', 'arrow', 'spawns', 'impact', 'sweep', 'rules', 'nav', 'masonry', 'towns'].map(f => out + '/src/' + f + '.ts'),
    {strict:true, skipLibCheck:true, target:ts.ScriptTarget.ES2020, module:ts.ModuleKind.CommonJS, outDir:out + '/check'})
  assert.equal(ts.getPreEmitDiagnostics(program).length, 0)
  program.emit()
  return {pack, out, on:tables => require(path.join(world, 'test-module.cjs'))(out, tables)}
}
const next = build(engine, game), {towns} = next.pack, tilesets = {...next.pack.tilesets, ...towns.tilesets}, SECTION = 128
const {findPath, flood, steer} = require(next.out + '/check/nav.js')
for (const [what, set] of Object.entries(tilesets)) assert(set.floor && !set.ground, `the ${what} has an ordinary floor`)
assert(!towns.ground)
const old = oldGame ? build(oldEngine, oldGame) : next
const floorIds = new Set(Object.values(tilesets).flatMap(t => [t.floor, ...towns.towns.map(o => o.paint?.[t.floor] ?? t.floor)]))
const {Fabric, packBlocks, unpackBlocks} = require(next.out + '/check/masonry.js')

const NAMES = towns.towns.map(t => t.name), notes = []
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
  const {db} = was, bs = () => [...db.townWork.iter()].filter(w => w.name !== 'road' && w.total)
  const read = key => {
    const plan = db.townPlan.key.find(key), blocks = unpackBlocks(plan.blocks); let state = ''
    for (let s = 0; s * SECTION < blocks.length; s++) state = state.padEnd(s * SECTION, '0') + (db.townBlocks.key.find(key + '/' + s)?.state ?? '')
    return {blocks, full:plan.full, state:state.padEnd(blocks.length, '0'), row:db.townWork.key.find(key), site:db.townSite.key.find(key)}
  }
  const write = (w, blocks, full, state) => {
    const key = w.row.key, sections = Math.ceil(blocks.length / SECTION), count = f => [...state].filter(f).length
    db.townPlan.key.update({...db.townPlan.key.find(key), blocks:packBlocks(blocks), full})
    for (const s of [...db.townBlocks.iter()]) if (s.work === key) db.townBlocks.key.delete(s.key)
    for (let s = 0; s < sections; s++) { const part = state.slice(s * SECTION, (s + 1) * SECTION); if (/[^0]/.test(part)) db.townBlocks.insert({key:key + '/' + s, roomId:room, work:key, section:s, state:part}) }
    db.townSite.key.update({...w.site, sections})
    db.townWork.key.update({...w.row, total:blocks.length, missing:count(c => c === '0'), hurt:[...state].filter((c, i) => c !== '0' && c !== full[i]).length, stamp:w.row.stamp + 1n})
  }
  const lowest = w => w.blocks.reduce((y, b) => Math.min(y, b.y), Infinity), ground = w => { const y = lowest(w); return b => b.y === y && floorIds.has(b.id) }
  const half = w => !w.finished && w.missing && w.missing > w.total * .78 && w.missing < w.total * .95, grownEnough = () => bs().filter(w => w.finished).length >= 4 && bs().some(half)
  run(5 * 60)
  for (let i = 0; i < 200 && !grownEnough(); i++) run(5)
  assert(grownEnough(), room + ': some buildings stand and one is half built')
  // Fights leave their marks: some blocks damaged, some gone.
  for (const row of bs()) {
    const w = read(row.key), on = ground(w), keep = old === next ? w.blocks.map((_, i) => i).filter(i => !on(w.blocks[i])) : w.blocks.map((_, i) => i)
    if (old !== next) assert(!w.blocks.some(on), row.key + ' was saved with no floor of its own')
    const state = keep.map(i => w.state[i]); let k = 0
    state.forEach((c, i) => { if (c === '0') return; k++; if (k % 7 === 3) state[i] = '1'; if (k % 11 === 5) state[i] = '0' })
    write(w, keep.map(i => w.blocks[i]), keep.map(i => w.full[i]).join(''), state.join(''))
  }
  const at = b => [b.id, b.x, b.y, b.z, b.turns].join(), had = new Map(bs().map(w => [w.key, read(w.key)]))
  const nexts = new Map([...db.folk.iter(), ...db.town.iter()].map(r => [r.key, r.nextAt])), hold = f => { for (const t of ['folk', 'town']) for (const r of [...db[t].iter()]) db[t].key.update({...r, nextAt:f(r)}) }
  hold(() => clock + 60_000_000n) // one look, with nobody's turn come yet
  const others = TABLES.filter(t => !/^town./.test(t)), saved = ts => ts.map(t => show([...db[t].iter()].map(r => show(t === 'town' ? {...r, plan:0} : r)).sort())), before = saved(others)
  const roads = () => show([...db.townWork.iter()].filter(w => w.name === 'road').map(w => read(w.key))), paths = roads()
  m = next.on(db)
  const {api, survey} = m
  run(.5)
  saved(others).forEach((t, i) => assert(t === before[i], `${room}: the update leaves every row of ${others[i]} as it was: nobody pays`))
  assert.equal(roads(), paths)
  const walked = w => {
    const f = new Fabric(w.blocks, Uint8Array.from(w.full, c => parseInt(c, 36)), survey.spanOf), base = lowest(w), {minX, maxX, minZ, maxZ} = w.site
    ;[...w.state].forEach((c, i) => f.set(i, parseInt(c, 36)))
    return flood({solid:() => false, columns:(x, z) => ({base, spans:f.spansAt(x, z)})}, {x:minX - 2, z:minZ - 2, y:base}, {inside:(x, z) => x > minX - 4 && x < maxX + 4 && z > minZ - 4 && z < maxZ + 4}).map(c => `${c.x},${c.z},${c.y}`).sort().join(' ')
  }
  let whole = 0, part = 0, hurt = 0, gone = 0; const kinds = new Set()
  for (const [key, w] of had) {
    const now = read(key), on = ground(now), tiles = now.blocks.map((b, i) => i).filter(i => on(now.blocks[i])), {minX, maxX, minZ, maxZ} = w.site, states = new Map(w.blocks.map((b, i) => [at(b), w.state[i]]))
    assert.equal(tiles.length, (maxX - minX + 1) * (maxZ - minZ + 1), key + ' has a tile on every cell'); assert.equal(new Set(tiles.map(i => now.blocks[i].x + ',' + now.blocks[i].z)).size, tiles.length)
    assert.equal(now.blocks.length, w.blocks.length + tiles.length); assert.equal(states.size, w.blocks.length)
    now.blocks.forEach((b, i) => { if (on(b)) return void assert([now.full[i], '0'].includes(now.state[i]), 'what lies of it is whole'); assert.equal(now.state[i], states.get(at(b)), `${key} keeps ${at(b)}`); if (now.state[i] === '0') gone++; else if (now.state[i] !== now.full[i]) hurt++ })
    const down = tiles.filter(i => now.state[i] !== '0').length
    assert.equal(down, w.row.finished ? tiles.length : Math.min(tiles.length, Math.floor(4 * tiles.length * (w.row.total - w.row.missing) / w.row.total)), key + ' has as much of it as was drawn')
    if (down === tiles.length) whole++; else part++
    assert.deepEqual([now.row.total, now.row.missing, now.row.hurt, now.row.finished], [w.row.total + tiles.length, w.row.missing + tiles.length - down, w.row.hurt, w.row.finished])
    const town = db.town.key.find(w.row.town), here = survey.townsOf(seed).find(t => t.name === town.name), laid = survey.raisedAt(here, w.row.index)
    assert.equal(db.townPlan.key.find(key).blocks, packBlocks(laid.cubes), key + ' is laid out as a new one')
    assert.equal(walked(now), walked(w), key + ' is walked as it was'); kinds.add(w.row.name)
  }
  const WORKS = ['town', 'townWork', 'townPlan', 'townSite', 'townBlocks'], once = saved(WORKS)
  m = next.on(db); run(.5); assert.deepEqual(saved(WORKS), once, 'a second look changes nothing')
  { const back = m.client(id); back.timestamp.microsSinceUnixEpoch = clock; m.api.leave(back); m.api.joinRoom(back, {roomId:room, intent:'resume'}); p = back } // the page loads again
  hold(r => nexts.get(r.key))
  const fund = () => { for (const t of [...db.town.iter()]) db.town.key.update({...t, gold:Math.max(t.gold, 1500), wood:Math.max(t.wood, 1500)}) }, complete = () => [...had.keys()].every(k => { const w = db.townWork.key.find(k); return w.finished && !w.missing && !w.hurt })
  for (let i = 0; i < 40 && !complete(); i++) { fund(); run(60) }
  assert(complete(), `${room}: all they had is mended and finished: ` + show([...had.keys()].map(k => db.townWork.key.find(k)).filter(w => !w.finished || w.missing || w.hurt).map(w => [w.key, w.name, w.missing, w.hurt])))
  notes.push(`${room}'s towns kept ${had.size} buildings (${[...kinds].join(', ')}), ${whole} with their whole floor and ${part} with part of it, ${hurt} damaged and ${gone} missing blocks as they were, and then mended and finished them`)

  // ---- 2. On foot ----
  const bodyOf = () => db.motion.identity.find(id), text = c => `${c.x},${c.z}`
  const chunk = (x, z) => JSON.parse(survey.materialize(room, seed, Math.floor(x / survey.size), Math.floor(z / survey.size)))
  const regions = new Map()
  for (let cz = -5; cz <= 5; cz++) for (let cx = -5; cx <= 5; cx++) for (const g of JSON.parse(survey.materialize(room, seed, cx, cz)).regions) regions.set(show(g), g)
  const near = name => [...regions.values()].filter(g => g.name === name).sort((a, b) => Math.hypot(a.minX, a.minZ) - Math.hypot(b.minX, b.minZ))[0]
  const hall = read(bs().find(w => w.town === room + '/' + NAMES[r] && w.name === 'hall').key), tower = near('tower'), ruin = near('ruin')
  const tiles = (all, y, id) => { const cells = new Map(); for (const c of all) if (c.y === y && c.id === id) { assert(!cells.has(text(c)), 'one floor at ' + text(c)); cells.set(text(c), c) } return cells }
  const cubes = g => { const found = []
    for (let cx = Math.floor(g.minX / survey.size); cx <= Math.floor(g.maxX / survey.size); cx++) for (let cz = Math.floor(g.minZ / survey.size); cz <= Math.floor(g.maxZ / survey.size); cz++)
      found.push(...(chunk(cx * survey.size, cz * survey.size).cubes ?? []).filter(c => c.x >= g.minX && c.x <= g.maxX && c.z >= g.minZ && c.z <= g.maxZ))
    return found }
  const lands = survey.townsOf(seed).find(t => t.name === NAMES[r]).site.base, own = towns.towns[r].paint ?? {}, boards = tilesets.town.floor
  const places = [
    {what:'the tower', box:tower, base:tower.base, cells:tiles(cubes(tower), tower.base, tilesets.tower.floor)},
    {what:'a ruin', box:ruin, base:0, cells:tiles(cubes(ruin), cubes(ruin)[0].y, tilesets.keep.floor)},
    {what:NAMES[r] + "'s hall", box:hall.site, base:lands, cells:tiles(hall.blocks, lands, own[boards] ?? boards)},
  ]
  for (const {what, box, base, cells} of places) {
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
      assert(cells.has(text(c)), `${at} has bare ground at ${text(c)}`)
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
    notes.push(`${at}: ${ground.length} cells to walk on, each with one floor tile, crossed in ${steps} steps`)
  }
}
for (const out of made) fs.rmSync(out, {recursive:true, force:true})
console.log(`PASS floors: ${notes.join('; ')}`)
