// What build-usables.mjs refuses, on the real world pack with a counter and a shopkeeper put in where it has none.
//   node server/build-usables.test.mjs
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {catalog, shops, stock, ware, IN_GAME} from './build-usables.mjs'

const text = readFileSync(new URL('world.json', import.meta.url), 'utf8')
const placesOf = ({towns}, name) => { const {levels, tileset} = towns.structures[towns.buildings[name].structure]
  return towns.tilesets[tileset].tiles.filter(t => t.room && t.stations && levels.some(l => l.groups.includes(t.group) && l.rooms?.includes(t.room))) }
const whole = JSON.parse(text), at = Object.keys(whole.towns.buildings).find(name => placesOf(whole, name).some(t => t.stations.some(s => s.kind !== 'counter')))
const bench = placesOf(whole, at)[0].stations.find(s => s.kind !== 'counter').kind
// The pack with that building a shop: a counter in a room of it, and somebody of every town who keeps it.
const pack = ({counter = true, keeper = true} = {}) => {
  const world = JSON.parse(text), {towns} = world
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
refused(pack({counter: false}), [piece('a', 1, true)], /no counter to sell at/)
refused(pack({keeper: false}), [piece('a', 1, true)], ...whole.towns.towns.map(t => new RegExp(`nobody in ${t.name} keeps shop there`)))
refused(pack(), [piece('a', 1, true, ['nowhere'])], /no nowhere to make a at/)
refused(pack(), [{id: 'a', building: at, flagship: true}], /a flagship that no shop makes/)

// Wares go into the pack and come out of it again without another letter changing.
const wares = [ware(piece('a', 2, true)), ware(piece('b', 1))]
assert.deepEqual(wares.map(r => r.staple), [true, undefined])
const none = stock(text, at, [])
const put = stock(none, at, wares)
assert.deepEqual(JSON.parse(put).towns.buildings[at].wares, wares)
assert.equal(stock(put, at, wares), put)
assert.equal(stock(put, at, []), none)

// Every entry written so far, whether in the game yet or not: one shop's flagships fit its shelf beside those of the other files.
const all = [...catalog().values()], over = shops(whole, all.filter(e => e.flagship)).filter(b => /its flagships are|that no shop makes/.test(b))
assert.deepEqual(over, [])
console.log(`PASS shops: what ${at} may not be left without, and ${IN_GAME.length} items in the game`)
