// A room written down as a file, and a game to open it in: for save-room.cjs, which writes one, and saved-room.test.cjs, which reads it.
'use strict'
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path')
const made = []
process.on('exit', () => made.forEach(d => fs.rmSync(d, {recursive: true, force: true})))
// One object to each, since a table looks a row up by the object itself.
const known = new Map(), identity = hex => known.get(hex) ?? known.set(hex, {hex, isEqual(o) { return o?.hex === hex }, toHexString() { return hex }}).get(hex)
/** ENGINE and GAME, compiled, with a clock and its people's turns. saved: a room to go on with. */
function open(engine, home, saved) {
  const game = path.resolve(home)
  const world = path.resolve(engine, 'network/world'), out = fs.mkdtempSync(path.join(os.tmpdir(), 'pn-room-')); made.push(out)
  const ts = require(path.join(world, 'node_modules/typescript')), lock = JSON.parse(fs.readFileSync(path.join(game, 'staging/static-void-package.lock.json'), 'utf8'))
  require(path.join(world, 'stage.cjs')).stage(out, {rules: path.join(game, lock.rules), world: path.join(game, lock.world), catalog: path.join(game, lock.tiles)})
  const program = ts.createProgram(['survey', 'walk', 'items', 'arrow', 'spawns', 'impact', 'sweep', 'rules', 'nav', 'masonry', 'support', 'towns', 'country'].map(f => out + '/src/' + f + '.ts'),
    {strict: true, skipLibCheck: true, target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, outDir: out + '/check'})
  assert.equal(ts.getPreEmitDiagnostics(program).length, 0); program.emit()
  const w = {...require(path.join(world, 'test-module.cjs'))(out), data: JSON.parse(fs.readFileSync(path.join(game, lock.world), 'utf8')), clock: 1_000_000n, from: f => require(out + '/check/' + f + '.js')}
  if (saved) thaw(w, saved)
  let ticks = 0, dice = 2463534242
  const roll = () => { dice ^= dice << 13; dice ^= dice >>> 17; dice ^= dice << 5; return (dice >>> 0) / 4294967296 }
  w.player = () => ({...w.client(identity('c0ffeeA')), connectionId: identity('00000000000000000000000000000001')})
  w.run = (seconds, until = () => false) => {
    for (let i = 0; i < seconds * 20; i++) {
      w.clock += 50_000n
      while (w.rolls.length < 64) w.rolls.push(roll())
      const camp = w.db.campClock.roomId.find('alpha'); if (camp && ++ticks % 2 === 0) { w.api.campTurn(w.timer(w.clock), {clock: camp}); if (until()) return true }
      for (const [table, turn] of [['attackClock', 'attackTurn'], ['shotClock', 'shotTurn']]) { const row = w.db[table].roomId.find('alpha'); if (row) w.api[turn](w.timer(w.clock), {clock: row}) }
    }
    return false
  }
  return w
}
// What JSON has no word for: whole numbers of 64 bits, who a player is, and bytes.
const word = v => typeof v === 'bigint' ? {$n: String(v)} : typeof v?.toHexString === 'function' && typeof v === 'object' ? {$who: v.toHexString()} : ArrayBuffer.isView(v) ? {$bytes: Buffer.from(v.buffer, v.byteOffset, v.byteLength).toString('base64'), as: v.constructor.name}
  : Array.isArray(v) ? v.map(word) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, word(x)])) : v
const plain = v => Array.isArray(v) ? v.map(plain) : !v || typeof v !== 'object' ? v : '$n' in v ? BigInt(v.$n) : '$who' in v ? identity(v.$who)
  : '$bytes' in v ? (b => new globalThis[v.as](b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)))(Buffer.from(v.$bytes, 'base64')) : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)]))
/** How a town of the room lies, as this game has it from the row that is kept: each work it has begun, by where it is, how
 * big and which way round, and the ground over the whole town and round what it has farther off. */
function lie(w, name) {
  const {db, data: {towns}} = w, row = db.town.key.find('alpha/' + name), [seed, mark, past = ''] = row.plan.split(':'), {townsOf, townSince} = w.from('survey'), {groundAt} = w.from('country')
  const today = townsOf(+seed).find(t => t.name === name), said = past.split(',').filter(Boolean).map(p => { const [order, until] = p.split('@').map(Number); return {order, until} })
  // A row says by which former orders it lies only from its next turn on: till then its mark tells, as the engine reads it (townsfolk.ts laidAs).
  const share = key => { let h = 7; for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 0x01000193) >>> 0; return h }
  const markOf = ({site: {x, z, size, base, front}, plan}) => plan.works.slice(0, row.next).reduce((all, {kind, name, tx, tz, turns, structure, cells, front: door}) => { const s = towns.structures[structure]; return String(share(JSON.stringify([all, kind, name, tx, tz, turns, s?.width, s?.depth, cells, door]))) }, String(share(JSON.stringify([x, z, size, base, front]))))
  const ways = [said, ...towns.former.map((_, order) => [...said, {order, until: row.next}]).slice((said[said.length - 1]?.order ?? -1) + 1).reverse()]
  const here = ways.map(way => townSince(+seed, today, way)).find(t => markOf(t) === mark); assert(here, name + ' is a town this game still has')
  const {site} = here, works = here.plan.works.slice(0, row.next).map(k => { const s = towns.structures[k.structure]; return {name: k.name, tx: k.tx, tz: k.tz, turns: k.turns, front: k.front && {x: k.front.x, z: k.front.z}, cells: k.cells, size: s && [s.width, s.depth]} })
  const boxes = [{minX: site.x - 6, minZ: site.z - 6, maxX: site.x + site.size + 6, maxZ: site.z + site.size + 6}, ...['outpost', 'lot'].flatMap(t => [...db[t].iter()].filter(o => o.town === row.key).sort((a, b) => a.n - b.n))]
  const land = boxes.map(({minX, minZ, maxX, maxZ}) => { const y = []; for (let z = minZ - 4; z <= maxZ + 4; z++) for (let x = minX - 4; x <= maxX + 4; x++) y.push(Math.round(groundAt('alpha', +seed, x, z) * 1000)); return {minX, minZ, maxX, maxZ, y} })
  return JSON.parse(JSON.stringify({site: {x: site.x, z: site.z, size: site.size, base: site.base}, works, land}))
}
/** Every row of every table. */
const pack = (w, about) => ({about, clock: String(w.clock), tables: Object.fromEntries(Object.entries(w.db).filter(([, t]) => t.count()).map(([n, t]) => [n, [...t.iter()].map(word)]))})
/** And back, into a game that has just started. A table numbers its new rows on from the last one it had. */
function thaw(w, {clock, tables}) {
  w.clock = BigInt(clock)
  for (const [name, rows] of Object.entries(tables)) {
    const table = w.db[name]; assert(table, 'there is still a table ' + name)
    const all = rows.map(plain), last = all.reduce((most, r) => typeof r.id === 'bigint' && r.id > most ? r.id : most, 0n)
    if (['item', 'projectile'].includes(name)) for (let i = 0n; i < last; i++) table.delete(table.insert({id: 0n}))
    for (const r of all) table.insert(r)
  }
}
module.exports = {open, pack, lie, word}
