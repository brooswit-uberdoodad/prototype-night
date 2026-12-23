// Grow a room under a published game and write down all that is in it, for server/saved-room.test.cjs.
// node server/save-room.cjs ENGINE GAME SEED OUT.json.gz
// ENGINE and GAME are checkouts of what was published: the engine commit GAME's staging/static-void-package.lock.json
// locks, with network/world/node_modules (ci/engine.sh). Nothing of either is changed: its own data, and its own people
// at work. What they own is topped up and nobody marches, so that it doesn't take days.
'use strict'
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), {gzipSync} = require('node:zlib'), {execFileSync} = require('node:child_process')
const {open, pack: freeze, lie} = require('./saved-room.cjs')
const [, , engine, game, seedText, to] = process.argv, seed = Number(seedText)
assert(to, 'usage: node server/save-room.cjs ENGINE GAME SEED OUT.json.gz')
const w = open(engine, game), {db} = w, a = w.player(), names = w.data.towns.towns.map(t => t.name)
db.roomSeed.insert({roomId: 'alpha', seed})
a.timestamp.microsSinceUnixEpoch = w.clock
w.api.joinRoom(a, {roomId: 'alpha', intent: 'host'})
const {OUT, hallAt} = w.from('country'), LOT = 64
const works = n => [...db.townWork.iter()].filter(k => k.town === 'alpha/' + n), going = () => names.filter(n => works(n).some(k => k.index >= hallAt(LOT) && !k.finished && k.missing > 5 && k.missing < k.total - 5))
const grown = n => works(n).some(k => k.index >= hallAt(LOT) && k.finished)
const top = () => { for (const t of [...db.town.iter()]) { db.town.key.update({...t, gold: Math.max(t.gold, 4000), wood: Math.max(t.wood, 3000), raidAt: w.clock + 600_000_000n})
  const s = db.townStock.key; for (const r of [...db.townStock.iter()]) if (r.town === t.key && r.amount < 1500) s.update({...r, amount: 1500}) } }
const calm = () => !db.attackClock.roomId.find('alpha') && !db.shotClock.roomId.find('alpha')
const done = () => calm() && names.some(grown) && going().length >= 1 && [...db.felling.iter()].some(f => f.left > 0)
const tell = m => console.log(m + ' min', names.map(n => `${n} ${db.town.key.find('alpha/' + n).next} works, ${[...db.folk.iter()].filter(f => f.town === 'alpha/' + n).length} people, out ${works(n).filter(k => k.index >= OUT).map(k => k.index + (k.finished ? '' : '~' + k.missing))}`).join('; '))
let m = 0
for (; m < 400 && !done(); m++) { top(); w.run(60, done); if (m % 5 === 0) tell(m) }
tell(m); assert(done(), 'grown on from an outpost, and something there is half built')
const head = dir => execFileSync('git', ['-C', dir, 'rev-parse', 'HEAD'], {encoding: 'utf8'}).trim()
// Not whole: a wall of a farm at home with a hole in it, for whoever mends.
const {unpackBlocks} = w.from('masonry'), [hurt] = works('tide').filter(k => k.name === 'farm' && k.finished && !k.missing && !k.hurt)
{ const row = db.townBlocks.key.find(hurt.key + '/0'), high = unpackBlocks(db.townPlan.key.find(hurt.key).blocks).slice(0, row.state.length).map((q, i) => [q.y, i]).sort((p, q) => q[0] - p[0]).slice(0, 3).map(([, i]) => i)
  db.townBlocks.key.update({...row, state: [...row.state].map((c, i) => high.includes(i) ? '0' : c).join('')}); db.townWork.key.update({...hurt, missing: high.length, stamp: hurt.stamp + 1n}) }
// Chunks and what is far off come anew.
const {chunk, farLand, farWork, ...rest} = db
const room = freeze({...w, db: rest}, {seed, engine: head(engine), game: head(game), hurt: hurt.key, lies: Object.fromEntries(names.map(n => [n, lie(w, n)]))})
fs.writeFileSync(to, gzipSync(JSON.stringify(room), {level: 9}))
console.log(fs.statSync(to).size + ' bytes; ' + Object.entries(db).map(([n, t]) => [n, t.count()]).filter(([, c]) => c).map(r => r.join(' ')).join(', '))
process.exit(0)
