// A room that grew up under the game as it was on staging goes on under this one, whatever has become of its buildings'
// sizes and of the ground in towns since: it is still the same town, on the same ground, with all it had.
// node server/saved-room.test.cjs ENGINE_CHECKOUT [ROOM.json.gz]
// server/saved/*.json.gz are such rooms, every row of every table, each written by server/save-room.cjs with the engine
// and the game named in it, and none of this game in it. They are never written again: a change that can't take one on
// as it is needs a way for it (server/world.json towns.former, or definitions of its own for what stands), not another room.
//   1. Each town lies as it did: every work it has begun at its place, as big and the same way round, its roads and
//      its wall too, and the ground in it and round its outposts as high as it was.
//   2. The first looks at it change no row: people, stock, works and their blocks, outposts, what is held in hand.
//   3. It goes on: what was knocked out of a farm is mended, what was half built by an outpost is finished, nothing
//      that stood falls or moves, and its people are who they were.
//   4. Saved again and opened again, it is what it was, and still at work.
'use strict'
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), {gunzipSync} = require('node:zlib')
const {open, pack, lie, word} = require('./saved-room.cjs')
const [, , engine, only] = process.argv, game = path.join(__dirname, '..'), dir = path.join(__dirname, 'saved')
assert(engine, 'usage: node server/saved-room.test.cjs ENGINE_CHECKOUT [ROOM.json.gz]')
const KEPT = ['town', 'townWork', 'townPlan', 'townSite', 'townBlocks', 'townStock', 'townDent', 'outpost', 'lot', 'posted', 'felling', 'training', 'hiring', 'growth', 'burden', 'folk', 'npc', 'npcBody', 'item']
const text = r => JSON.stringify(word(r)), id = r => String(r.key ?? r.id)

function goesOn(file) {
  const saved = JSON.parse(gunzipSync(fs.readFileSync(file))), {about} = saved, names = Object.keys(about.lies)
  let w = open(engine, game, saved)
  const rows = t => new Map([...w.db[t].iter()].map(r => [id(r), text(r)])), town = n => w.db.town.key.find('alpha/' + n), works = n => [...w.db.townWork.iter()].filter(k => k.town === 'alpha/' + n)
  const lies = why => { for (const n of names) { const was = about.lies[n], is = lie(w, n)
    assert.deepEqual(is.site, was.site, `${n} is where it was ${why}`)
    was.works.forEach((k, i) => assert.deepEqual(is.works[i], k, `${n}'s work ${i}, ${k.name}, lies as it did ${why}`))
    for (const [i, l] of was.land.entries()) { const now = is.land[i], off = l.y.findIndex((y, j) => y !== now.y[j]); assert(off < 0, `the ground of ${n} is as it was ${why}: ${i ? 'by its outpost ' + i : 'at home'}, cell ${off}: ${l.y[off]} and now ${now.y[off]}`) } } }
  lies('at first')

  // ---- Looked at, with nobody's turn come yet ----
  const hold = () => { const turns = new Map([...w.db.folk.iter(), ...w.db.town.iter()].map(r => [r.key, r.nextAt])); for (const t of ['folk', 'town']) for (const r of [...w.db[t].iter()]) w.db[t].key.update({...r, nextAt: w.clock + 60_000_000n}); return turns }
  const free = turns => { for (const t of ['folk', 'town']) for (const r of [...w.db[t].iter()]) w.db[t].key.update({...r, nextAt: turns.get(r.key) ?? r.nextAt}) }
  // A look may write down by which former order a town lies, once a later game has another: that is all a town's row gains.
  const noted = (is, was) => is && is.replace(/("plan":"\d+:\d+)(?::[\d@,]+)?"/, (all, plan) => was.includes(plan + '"') ? plan + '"' : all)
  const look = why => {
    const turns = hold(), was = KEPT.map(rows); w.run(0.5)
    KEPT.forEach((t, i) => { const is = rows(t); for (const [k, r] of was[i]) assert.equal(t === 'town' ? noted(is.get(k), r) : is.get(k), r, `${why} leaves ${k} of ${t} as it was`); assert.equal(is.size, was[i].size, `${why} adds nothing to ${t}`) })
    const back = w.player(); back.timestamp.microsSinceUnixEpoch = w.clock; w.api.leave(back); w.api.joinRoom(back, {roomId: 'alpha', intent: 'resume'}); free(turns)
  }
  look('the update')

  // ---- And on it goes ----
  const people = new Set([...w.db.folk.iter()].map(f => f.key)), before = new Map([...w.db.townWork.iter()].map(k => [k.key, k])), plans = rows('townPlan'), posts = ['outpost', 'lot'].map(rows), half = [...before.values()].filter(k => k.index >= 1000 && !k.finished && k.missing < k.total)
  assert(half.length && before.get(about.hurt).missing, 'something is half built and something is broken')
  const peace = () => { for (const t of [...w.db.town.iter()]) w.db.town.key.update({...t, gold: Math.max(t.gold, 2000), wood: Math.max(t.wood, 2000), raidAt: w.clock + 600_000_000n}) }
  const whole = () => !w.db.townWork.key.find(about.hurt).missing && half.every(k => w.db.townWork.key.find(k.key)?.finished)
  const start = w.clock; for (let m = 0; m < 30 && !whole(); m++) { peace(); w.run(60, whole) }
  assert(whole(), 'it is mended, and finished: ' + [about.hurt, ...half.map(k => k.key)].map(k => k + ' lacks ' + w.db.townWork.key.find(k)?.missing).join(', '))
  const took = Number(w.clock - start) / 60_000_000
  // A plan keeps every block. Its spots stay in their rooms: a game may add some to one that stands, and move the middle of a room off them.
  for (const [k, r] of plans) { const was = JSON.parse(r), now = JSON.parse(rows('townPlan').get(k)), spots = JSON.parse(now.spots), near = q => spots.some(o => o.name === q.name && o.y === q.y && Math.hypot(o.x - q.x, o.z - q.z) < 2)
    assert.deepEqual({...now, spots: ''}, {...was, spots: ''}, k + ' is laid as it was'); for (const q of JSON.parse(was.spots)) assert(near(q), `${k} keeps its ${q.name}`) }
  posts.forEach((was, i) => { const is = rows(['outpost', 'lot'][i]); for (const [k, r] of was) assert.equal(is.get(k), r, k + ' is still theirs') })
  for (const k of before.values()) { const now = w.db.townWork.key.find(k.key); assert(now && now.index === k.index && now.name === k.name && now.total === k.total, k.key + ' is still that'); assert(now.missing <= k.missing, `nothing falls out of ${k.key}: ${k.missing} and now ${now.missing}`) }
  assert.equal(w.db.townFall.count(), 0); const still = [...w.db.folk.iter()].filter(f => people.has(f.key)).length; assert.equal(still, people.size, 'everybody is still there')
  lies('later on')

  // ---- Saved again, and opened again ----
  const again = JSON.parse(JSON.stringify(pack(w))), had = names.map(n => works(n).length)
  delete again.tables.chunk; delete again.tables.farLand; delete again.tables.farWork
  const was = KEPT.map(rows); w = open(engine, game, again); KEPT.forEach((t, i) => assert.deepEqual(rows(t), was[i], t + ' is what it was'))
  look('opening it again'); lies('opened again')
  const next = names.map(n => town(n).nextAt); peace(); w.run(60)
  assert(names.every((n, i) => town(n).nextAt > next[i] && works(n).length >= had[i]), 'and they are at work')
  return `${path.basename(file)}: ${names.length} towns, ${people.size} people, ${before.size} works and ${posts[0].size} outposts with ${posts[1].size} buildings by them are all still there, mended and finished in ${took.toFixed(1)} minutes`
}
for (const file of only ? [only] : fs.readdirSync(dir).filter(f => f.endsWith('.json.gz')).map(f => path.join(dir, f))) console.log('PASS ' + goesOn(file))
