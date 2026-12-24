// The shopkeepers of the towns' other buildings (server/world.json towns), with the
// pinned engine's real reducers over in-memory tables and this game's rules, world
// and tile catalog.
// node server/shops.test.cjs ENGINE_CHECKOUT
// The Chapel and the Sigil spire each offer a place to every town's shopkeeper, and
// somebody takes it and gets to work there once they stand. These towns build the two
// straight after the hall and a farm, not after the mill and the smithy, to be there sooner.
'use strict'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const engine = path.resolve(process.argv[2] || ''), world = path.join(engine, 'network/world'), game = path.join(__dirname, '..')
assert(fs.existsSync(path.join(world, 'test-module.cjs')), 'usage: node server/shops.test.cjs ENGINE_CHECKOUT')
const lock = JSON.parse(fs.readFileSync(path.join(game, 'staging/static-void-package.lock.json'), 'utf8'))
const ts = require(path.join(world, 'node_modules/typescript')), pack = JSON.parse(fs.readFileSync(path.join(game, lock.world), 'utf8'))
const def = pack.towns, NAMES = def.towns.map(t => t.name), SHOPS = ['temple', 'arcane'], notes = []
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'pn-shops-')); process.on('exit', () => fs.rmSync(out, {recursive:true, force:true}))
def.start = {...def.start, gold:4000, wood:4000, stone:4000, metal:1000, food:1000, gems:1000, built:1}; def.raid = {...def.raid, first:36_000}
def.order = ['hall', 'farm', ...SHOPS, 'farm']; def.former = []
for (const name of SHOPS) {
  assert.deepEqual(def.buildings[name].jobs, Object.fromEntries(def.towns.map(t => [t.name + '-shopkeeper', 1])), 'a shopkeeper of every town in the ' + def.buildings[name].label)
  assert(def.buildings[name].homes >= 1, 'and a bed for them'); delete def.buildings[name].needs
}
fs.writeFileSync(out + '/World.json', JSON.stringify(pack))
require(path.join(world, 'stage.cjs')).stage(out, {rules:path.join(game, lock.rules), world:out + '/World.json', catalog:path.join(game, lock.tiles)})
const program = ts.createProgram(['survey', 'walk', 'items', 'arrow', 'spawns', 'impact', 'sweep', 'rules', 'nav', 'masonry', 'towns'].map(f => out + '/src/' + f + '.ts'),
  {strict:true, skipLibCheck:true, target:ts.ScriptTarget.ES2020, module:ts.ModuleKind.CommonJS, outDir:out + '/check'})
assert.equal(ts.getPreEmitDiagnostics(program).length, 0); program.emit()

const {api, client, db, timer, rolls} = require(path.join(world, 'test-module.cjs'))(out), room = 'alpha'
const a = client({name:room, isEqual(o) { return o === this }, toHexString() { return 'c0ffeeA' }})
let clock = 1_000_000n, dice = 2463534242
const roll = () => { dice ^= dice << 13; dice ^= dice >>> 17; dice ^= dice << 5; return (dice >>> 0) / 4294967296 }
a.timestamp.microsSinceUnixEpoch = clock; api.joinRoom(a, {roomId:room, intent:'host'})
const run = seconds => { for (let i = 0; i < seconds * 10; i++) { clock += 100_000n; a.timestamp.microsSinceUnixEpoch = clock; while (rolls.length < 64) rolls.push(roll()); const camp = db.campClock.roomId.find(room); if (camp) api.campTurn(timer(clock), {clock:camp}) } }
const until = (what, seconds, done) => { let s = 0; for (; s < seconds && !done(); s++) run(1); assert(done(), `${what} within ${seconds} s`); return s }
const shopkeeper = (town, name) => [...db.folk.iter()].find(f => f.town === room + '/' + town && f.unit === town + '-shopkeeper' && db.npc.key.find(f.key)?.health
  && f.job === 'wait' && db.townWork.key.find(db.station.key.find(f.key)?.work ?? '')?.name === name)
for (const name of SHOPS) {
  const s = until('a shopkeeper at work in the ' + def.buildings[name].label, 1500, () => NAMES.some(t => shopkeeper(t, name)))
  notes.push(`one at work in the ${def.buildings[name].label} of ${NAMES.find(t => shopkeeper(t, name))} after another ${s} s`)
}
console.log(notes.join('; ')); console.log('PASS shops')
