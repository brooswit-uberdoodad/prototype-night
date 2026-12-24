// What build-usables.mjs refuses, on the real world pack with a counter and a shopkeeper put in where it has none.
//   node server/build-usables.test.mjs
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {catalog, shops, sold, stock, ware, IN_GAME} from './build-usables.mjs'

const text = readFileSync(new URL('world.json', import.meta.url), 'utf8')
const placesOf = ({towns}, name) => { const {levels, tileset} = towns.structures[towns.buildings[name].structure]
  return towns.tilesets[tileset].tiles.filter(t => t.room && t.stations && levels.some(l => l.groups.includes(t.group) && l.rooms?.includes(t.room))) }
const whole = JSON.parse(text), at = Object.keys(whole.towns.buildings).find(name => placesOf(whole, name).some(t => t.stations.some(s => s.kind !== 'counter')))
const bench = placesOf(whole, at)[0].stations.find(s => s.kind !== 'counter').kind
// The pack with that building a shop: a counter in a room of it, and somebody of every town who keeps it.
const pack = ({counter = true, keeper = true, shelf} = {}) => {
  const world = JSON.parse(text), {towns} = world
  if (shelf) towns.buildings[at].shelf = shelf
  for (const t of Object.values(towns.tilesets)) t.tiles?.forEach(x => { if (x.stations) x.stations = x.stations.filter(s => s.kind !== 'counter') })
  if (counter) placesOf(world, at)[0].stations.push({kind: 'counter'})
  for (const t of towns.towns) { t.units = t.units.filter(u => u.role !== 'shopkeeper'); if (keeper) t.units.push({role: 'shopkeeper', creature: 'x', at}) }
  return world
}
const piece = (id, target, flagship, station = [bench]) => ({id, building: at, ...flagship && {flagship}, recipe: {name: id, from: {wood: 1}, items: {[id]: 1}, seconds: 1, station, target}})
const refused = (world, entries, ...why) => { const bad = shops(world, entries); assert.equal(bad.length, why.length, bad.join('\n')); why.forEach((w, i) => assert.match(bad[i], w)) }

refused(pack(), [piece('a', 8, true), piece('b', 8, true), piece('c', 8)])
refused(pack(), [piece('a', 8, true), piece('b', 9, true)], /its flagships are 17 pieces, more than 16/)
refused(pack(), [piece('a', 16, true), piece('b', 9)], /no room for 9 of b beside its flagships/)
refused(pack(), [piece('a', 16, true), piece('b', 8), piece('c', 8), piece('d', 8)])
// On a shelf of its own size too: what always lies there has to fit, with room beside it for each that takes turns.
refused(pack({shelf: 4}), [piece('a', 4, true)])
refused(pack({shelf: 4}), [piece('a', 5, true)], /its flagships are 5 pieces, more than 4/)
refused(pack({shelf: 4}), [piece('a', 3, true), piece('b', 1), piece('c', 1)])
refused(pack({shelf: 4}), [piece('a', 4, true), piece('b', 1)], /no room for 1 of b beside its flagships/)
refused(pack({shelf: 40}), [piece('a', 17, true)], /its flagships are 17 pieces, more than 16/)
refused(pack({counter: false}), [piece('a', 1, true)], /no counter to sell at/)
// By the door too, which is of no room: only where every tile that can stand there has one, since any of them may be the one that does.
const door = some => { const world = pack({counter: false}), {towns} = world, {levels, openings: [o], tileset} = towns.structures[towns.buildings[at].structure], {tiles} = towns.tilesets[tileset]
  const could = tiles.filter(t => !t.room && levels[o.level].groups.includes(t.group) && t.sockets.some(s => s.split('|').includes(o.socket)))
  assert(could.length); for (const t of could) t.stations = [...t.stations ?? [], {kind: 'counter'}]
  if (some) tiles.push({...could[0], name: 'other', stations: []})
  return world }
refused(door(), [piece('a', 1, true)])
refused(door(true), [piece('a', 1, true)], /no counter to sell at/)
refused(pack({keeper: false}), [piece('a', 1, true)], ...whole.towns.towns.map(t => new RegExp(`nobody in ${t.name} keeps shop there`)))
refused(pack(), [piece('a', 1, true, ['nowhere'])], /no nowhere to make a at/)
refused(pack(), [{id: 'a', building: at, flagship: true}], /a flagship that no shop makes/)

// A building there isn't, or none named, whether it is a flagship or not; beside one that is well.
refused(pack(), [piece('a', 1), {...piece('b', 2, true), building: 'nowhere'}, {...piece('c', 1), building: 'nowhere'}, {...piece('d', 1), building: undefined}],
  /b: no building nowhere to make and sell it/, /c: no building nowhere to make and sell it/, /d: no building named to make and sell it/)

// Wares go into the pack and come out of it again without another letter changing.
const wares = [ware(piece('a', 2, true)), ware(piece('b', 1))]
assert.deepEqual(wares.map(r => r.staple), [true, undefined])
const none = stock(text, at, [])
const put = stock(none, at, wares)
assert.deepEqual(JSON.parse(put).towns.buildings[at].wares, wares)
assert.equal(stock(put, at, wares), put)
assert.equal(stock(put, at, []), none)

// Every entry written so far, whether in the game yet or not: each is of a building there is, and one shop's flagships fit its shelf beside those of the other files.
const all = [...catalog().values()].filter(e => e.flagship || e.recipe?.target), over = shops(whole, all).filter(b => /no building|its flagships are|that no shop makes|no room for/.test(b))
assert.deepEqual(over, [])
// One switch for all of them: an open building sells whatever in the game is its own, of every file, and a closed one nothing.
const kept = catalog(), homes = [...new Set(IN_GAME.map(id => kept.get(id).building))]
assert.deepEqual(sold([]), []); assert.deepEqual(sold(homes), IN_GAME)
for (const b of homes) assert.deepEqual(sold([b]), IN_GAME.filter(id => kept.get(id).building === b))
console.log(`PASS shops: what ${at} may not be left without, and ${IN_GAME.length} items in the game`)
