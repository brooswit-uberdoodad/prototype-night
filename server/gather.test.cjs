// What a player gathers (server/rules.ts resource items), with the pinned engine's
// real reducers over in-memory tables and this game's rules, world and tile catalog.
// node server/gather.test.cjs ENGINE_CHECKOUT [natural]
//   1. On both coast worlds as rooms begun before natural land have them, or with `natural` on both seeds of towns.natural, at every town: a stroke at its gold mine and at each
//      kind of deposit round it, and one at a tree, puts what a worker takes into the
//      player's backpack, takes as much out of what it came from, and leaves every
//      town's stores as they were.
//   2. From as near as Assets/Resources/PrototypeNightItems.json says for the hint on
//      screen, and from no further.
//   3. A player and a worker at the same gems: between them exactly what there was.
//   4. A full backpack: a place holds as much as the item says, then nothing comes off.
'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const engine = path.resolve(process.argv[2] || ''), world = path.join(engine, 'network/world'), game = path.join(__dirname, '..')
assert(fs.existsSync(path.join(world, 'test-module.cjs')), 'usage: node server/gather.test.cjs ENGINE_CHECKOUT')
const lock = JSON.parse(fs.readFileSync(path.join(game, 'staging/static-void-package.lock.json'), 'utf8'))
const ts = require(path.join(world, 'node_modules/typescript')), pack = JSON.parse(fs.readFileSync(path.join(game, lock.world), 'utf8'))
const natural = process.argv[3] === 'natural', land = natural ? path.join(game, lock.world) : require('./levelled.cjs')(path.join(game, lock.world))
const {towns} = pack, {nodes} = JSON.parse(fs.readFileSync(path.join(game, 'Assets/Resources/PrototypeNightItems.json'), 'utf8'))
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pn-gather-')); process.on('exit', () => fs.rmSync(out, {recursive:true, force:true}))
require(path.join(world, 'stage.cjs')).stage(out, {rules:path.join(game, lock.rules), world:land, catalog:path.join(game, lock.tiles)})
const program = ts.createProgram(['survey', 'walk', 'items', 'arrow', 'spawns', 'impact', 'sweep', 'rules', 'nav', 'masonry', 'towns'].map(f => out + '/src/' + f + '.ts'),
  {strict:true, skipLibCheck:true, target:ts.ScriptTarget.ES2020, module:ts.ModuleKind.CommonJS, outDir:out + '/check'})
assert.equal(ts.getPreEmitDiagnostics(program).length, 0); program.emit()
const survey = require(out + '/check/survey.js'), {items, backpackSize} = require(out + '/check/rules.js')
const {api, client, db, timer, rolls} = require(path.join(world, 'test-module.cjs'))(out), {perform, characterOf, sceneOf} = api.inside
const reachOf = object => nodes.find(n => n.objects.includes(object)).reach
const totals = {}, notes = [], NATURAL = natural ? 2 ** 32 : 0 // what the engine adds to the number of a natural room's seed

for (const [room, number] of natural ? [['alpha', 117], ['beta', 127]] : [['alpha', 21], ['beta', 4242]]) {
  const seed = number + NATURAL
  const hex = 'c0ffee' + room, a = client({name:room, isEqual(o) { return o === this }, toHexString() { return hex }})
  let clock = 1_000_000n
  a.timestamp.microsSinceUnixEpoch = clock; api.joinRoom(a, {roomId:room, intent:'host'})
  assert.equal(db.roomSeed.roomId.find(room).seed, number)
  // The towns come with the room's first turns, and their first people with them.
  const workers = name => [...db.folk.iter()].filter(f => f.town === room + '/' + name && towns.towns.find(t => t.name === name).units.find(u => u.creature === f.unit).role === 'worker')
  for (let i = 0; i < 4 || i < 4000 && !survey.townsOf(seed).every(t => workers(t.name).length); i++) { clock += 50_000n; while (rolls.length < 64) rolls.push(.5); api.campTurn(timer(clock), {clock:db.campClock.roomId.find(room)}) }
  const sites = survey.townsOf(seed), who = a.sender, scene = () => sceneOf(a, room, true)
  const row = () => db.player.identity.find(who), mine = () => [...db.item.iter()].filter(i => i.owner === hex)
  const has = r => mine().filter(i => i.def === r).reduce((n, i) => n + db.stack.id.find(i.id).amount, 0)
  const empty = () => { for (const i of mine()) { db.item.id.delete(i.id); db.stack.id.delete(i.id) } }
  const stand = (x, z) => {
    const cell = {x:Math.round(x), z:Math.round(z)}
    db.explorer.identity.update({...db.explorer.identity.find(who), ...cell})
    for (const c of survey.windowFor(db.explorer.identity.find(who))) if (!db.chunk.key.find(c.key)) db.chunk.insert({key:c.key, roomId:room, payload:survey.materialize(room, seed, c.cx, c.cz)})
    db.player.identity.update({...row(), ...cell, health:3}); db.motion.identity.update({...db.motion.identity.find(who), x, z, y:0, vy:0})
  }
  const stroke = (ax, az) => {
    db.explorer.identity.update({...db.explorer.identity.find(who), readyAt:0n, downUntil:0n}); a.timestamp.microsSinceUnixEpoch = clock
    api.gatherIntent(a, {sequence:row().actionSeq + 1, ax, az})
  }
  // The side of it that is open and level, seen from out there.
  const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]]
  const beside = (at, far) => SIDES.map(([x, z]) => ({x:at.x + x * far, z:at.z + z * far, ax:-x, az:-z})).filter(p => {
    const {world} = scene(), floor = (x, z) => world.floor(Math.round(x), Math.round(z)), up = floor(p.x, p.z)
    return ![.5, 1.5].some(y => world.solid(p.x, up + y, p.z)) && Math.abs(up - floor(at.x + (p.x - at.x) * .8, at.z + (p.z - at.z) * .8)) < 1
  })
  const stores = () => JSON.stringify([[...db.town.iter()].map(t => [t.key, t.gold, t.wood, t.warGold, t.warWood]), [...db.townStock.iter()].map(s => [s.key, s.amount, s.war])])
  const before = stores()
  /** From as far as the hint goes, from a little further, and from close by. */
  const each = (object, what, at, left) => {
    const reach = reachOf(object), was = left()
    const near = beside(at, reach - .05).find(p => { stand(p.x, p.z); stroke(p.ax, p.az); return has(what) })
    assert(near, `${what} at ${at.x},${at.z} of ${seed} comes off from ${reach} away`)
    const got = has(what); totals[what] = (totals[what] ?? 0) + got
    assert.deepEqual([got, was - left(), mine().length], [Math.min(towns.bite, was), got, 1], what + ': a worker\'s stroke, once, and nothing else')
    stand(near.x - near.ax * .1, near.z - near.az * .1); stroke(near.ax, near.az)
    assert.deepEqual([has(what), was - left()], [got, got], `no ${what} from further than the hint says`)
    empty()
    return near
  }
  for (const site of sites) {
    const key = room + '/' + site.name, {name} = site
    each(towns.gold.mine, 'gold', site.site.mine, () => db.town.key.find(key).ore)
    for (const [kind, d] of towns.deposits.entries()) {
      const at = site.deposits.find(o => o.kind === kind); assert(at, `${name} of ${seed} has ${d.resource}`)
      each(d.object, d.resource, at, () => db.growth.key.find(`${key}/deposit/${at.x},${at.z}`)?.left ?? d.each)
    }
  }
  // The first tree by the mine that stands by itself.
  const {tree} = scene(), {x, z} = sites[0].site.mine
  let wood
  for (let r = 4; r < 160 && !wood; r++) for (let dx = -r; dx <= r && !wood; dx++) for (let dz = -r; dz <= r && !wood; dz++)
    if (Math.max(Math.abs(dx), Math.abs(dz)) === r && tree(x + dx, z + dz) && ![-1, 0, 1].some(i => [-1, 0, 1].some(j => (i || j) && tree(x + dx + i, z + dz + j)))) wood = {x:x + dx, z:z + dz}
  each(towns.wood.trees[0], 'wood', wood, () => [...db.felling.iter()].find(t => t.x === wood.x && t.z === wood.z)?.left ?? towns.wood.each)

  // ---- 3. Beside a worker ----
  {
    const site = sites[1], kind = towns.deposits.findIndex(d => d.resource === 'gems'), at = site.deposits.filter(d => d.kind === kind)[1], key = `${room}/${site.name}/deposit/${at.x},${at.z}`
    const [worker] = workers(site.name); assert(worker, site.name + ' has somebody at work')
    const [p, q] = beside(at, 1), all = towns.deposits[kind].each; assert(p && q, 'room for both')
    stand(p.x, p.z); db.npcBody.key.update({...db.npcBody.key.find(worker.key), x:q.x, z:q.z, y:0, vy:0})
    let theirs = 0
    for (let i = 0; i < 4; i++) {
      stroke(p.ax, p.az)
      db.npcBody.key.update({...db.npcBody.key.find(worker.key), readyAt:0n})
      perform(a, characterOf(a, 'npc:' + worker.key), {act:'work', task:{on:'deposit', x:at.x, z:at.z}}, scene())
      theirs = db.burden.key.find(worker.key)?.amount ?? 0
      assert.equal(has('gems') + theirs + db.growth.key.find(key).left, all, 'every gem is somewhere, once')
    }
    assert(has('gems') && theirs && !db.growth.key.find(key).left, 'both had some, and none are left')
    empty()
  }
  // ---- 4. Until it is full ----
  {
    const kind = towns.deposits.findIndex(d => d.resource === 'stone'), site = sites[0], at = site.deposits.find(d => d.kind === kind), most = items.stone.stack * backpackSize
    const [p] = beside(at, 1); stand(p.x, p.z)
    for (let i = 0; i < Math.ceil(most / towns.bite) + 2; i++) stroke(p.ax, p.az)
    const {left} = db.growth.key.find(`${room}/${site.name}/deposit/${at.x},${at.z}`)
    assert.deepEqual([has('stone'), mine().length], [most, backpackSize], 'as much as it holds')
    assert.equal(towns.deposits[kind].each - left, most + towns.bite, 'and nothing came off for nothing')
    empty()
  }
  assert.equal(stores(), before, 'no town has any more or less for any of it')
  notes.push(`seed ${number}: ${sites.length} towns`)
}
assert.deepEqual(Object.keys(totals).sort(), [...towns.deposits.map(d => d.resource), 'gold', 'wood'].sort())
console.log(`PASS gathering by hand: ${notes.join(', ')}; ${Object.entries(totals).map(([r, n]) => n + ' ' + r).join(', ')}, a stroke at each, out of what the workers gather, as far as the hints say, into the backpack and no town's stores`)
