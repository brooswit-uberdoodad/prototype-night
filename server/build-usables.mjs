// node server/build-usables.mjs [--write]
// Puts the usable items and artifacts that are in the game (IN_GAME) into the
// world pack: `usables` in server/world.json, which the engine reads. Their data
// is server/usables/*.json. What only the client or a shop needs (name, tooltip,
// school, building, recipe) stays out of the pack: tools/items/usables.mjs gives
// the client its rows from the same files.
// One that is in SOLD too is made and sold by its building: `wares` there
// ("What a shop makes to sell" in the engine's network/world/README.md), never part
// of anybody's kit.
// Without --write it fails when the pack differs. server/usables.test.cjs asks the
// engine whether it can do all of them.
import {readFileSync, readdirSync, writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'

const every = file => JSON.parse(readFileSync(new URL('usables/' + file, import.meta.url), 'utf8')).items
// The schools of potions and scrolls that are in the game: every entry of those two files that is of one of them is made and
// sold by its shop. What the engine can't do yet is not written into the files at all (tools/usables/potions-scrolls).
const SCHOOLS = [
  'recovery', 'resistance', 'light',   // temple
  'thorn', 'mind',   // temple
  'battle', 'oils', 'war',   // smith
  'ember', 'frost',   // arcane
  'storm', 'shade',   // arcane
  'wind', 'rift',   // arcane
]
const brews = [...every('potions.json'), ...every('scrolls.json')].filter(e => SCHOOLS.includes(e.school))
const BREWS = brews.map(e => e.id)
// Throwables, devices and artifacts that are in the game, beside one of each below that a new room starts with (tools/usables/throwables-artifacts).
const THROWABLES = [
  'briar_thorn', 'changeling_dagger', 'cinder_axe', 'drowse_dart', 'fan_of_knives', 'gale_axe', 'hook_axe',
  'hunters_mark', 'hush_dart', 'kind_dart', 'lantern_dart', 'long_needle', 'red_thimble', 'reed_dart', 'rime_shiv',
  'rootbound_axe', 'shield_biter', 'splitting_axe', 'throwing_axe',
]
const DEVICES = [
  'bramble_seed', 'chime_thread', 'dull_glass', 'ember_pot', 'gathering_star', 'jar_of_wind', 'leaping_plate',
  'mercy_censer', 'rime_rune', 'scatter_pod', 'shelter_stone', 'sleeping_bell', 'snapper', 'snare_vine',
  'spring_plate', 'tell_tale_rune', 'thunder_bell', 'watch_candle', 'wildfire_lantern', 'winter_flask',
]
const ARTIFACTS = [
  'boar_grips', 'captains_pin', 'cat_charm', 'clear_water_ring', 'climbers_gloves', 'couriers_sash', 'cutpurse_ring',
  'echo_ring', 'falcon_eye', 'fencers_gloves', 'first_bite_ring', 'fletchers_tab', 'glass_heart', 'grudge_coin',
  'hoarfrost_ring', 'ironbark_sash', 'jugglers_gloves', 'kite_belt', 'last_candle', 'menders_gloves', 'peddlers_belt',
  'quiet_bell', 'red_garnet_ring', 'sand_locket', 'second_wind_belt', 'shared_cup_ring', 'spark_ring', 'storm_medal',
  'swift_ring', 'thorn_girdle', 'tinkers_bandolier',
]
export const IN_GAME = [...new Set(['potion_healing_draught', 'scroll_ember_dart', 'throwing_knife', 'ember_rune', 'phoenix_feather', ...THROWABLES, ...DEVICES, ...ARTIFACTS, ...BREWS])]
// The shops of usable items and artifacts that are open, by building: what is theirs is made and sold there. Until a building has the
// counter, the shopkeeper, the bench and the materials it takes (shops() below, and the recipes), its items are in the game's
// data and on nobody's shelf.
const OPEN = []
// Those of them a shop makes and sells: each needs a recipe with a target, and a shop that shops() below passes.
export const sold = open => { const all = catalog(); return IN_GAME.filter(id => open.includes(all.get(id)?.building)) }
export const SOLD = sold(OPEN)

const NOT_THE_SERVERS = ['name', 'text', 'school', 'family', 'terms', 'building', 'recipe', 'flagship']

/** One entry of server/usables/*.json as the engine reads it. */
export function forEngine(entry) {
  const out = Object.fromEntries(Object.entries(entry).filter(([key]) => !NOT_THE_SERVERS.includes(key)))
  // A trap that is gone once it goes off is what every trap is, unless it says otherwise.
  if (out.form?.keeps === false) { const {keeps, ...form} = out.form; out.form = form }
  return out
}

/** What its building makes for the shop, of an entry with a recipe. What the shop is known for, it always has or is making. */
export const ware = ({recipe, flagship}) => flagship ? {...recipe, staple: true} : recipe

/** Every entry there is, by id. */
export function catalog(folder = new URL('usables/', import.meta.url)) {
  const all = new Map()
  for (const file of readdirSync(folder).filter(f => f.endsWith('.json')).sort())
    for (const entry of JSON.parse(readFileSync(new URL(file, folder), 'utf8')).items) {
      if (all.has(entry.id)) throw Error(`${entry.id} is in two files`)
      all.set(entry.id, entry)
    }
  return all
}

const line = value => JSON.stringify(value, null, 1).replace(/\n\s*/g, ' ').replace(/([[{]) /g, '$1').replace(/ ([\]}])/g, '$1')

/** world.json with these as its usables, last in the file; everything else in it stays as written. */
export function merge(text, entries) {
  const before = text.search(/,\n "usables": \[\n/), body = before < 0 ? text.replace(/\n}\n$/, '') : text.slice(0, before)
  const out = `${body},\n "usables": [\n${entries.map(e => '  ' + line(e)).join(',\n')}\n ]\n}\n`
  JSON.parse(out)
  return out
}

/** world.json with these recipes as a building's wares, the last thing written of it; an empty list takes them out. Everything else stays as written. */
export function stock(text, building, wares) {
  const from = text.indexOf('\n "towns": {'), at = text.indexOf(`\n   "${building}": {`, text.indexOf('\n  "buildings": {', from))
  if (from < 0 || at < 0) throw Error(`no building ${building} in the world pack`)
  const next = /\n(   "|  \})/g; next.lastIndex = at + 5
  const end = next.exec(text).index, was = text.slice(at, end).replace(/,\n    "wares": \[\n[^]*?\n    \]/, '')
  const close = was.lastIndexOf('}'), head = was.slice(0, close).trimEnd()
  const list = wares.length ? `,\n    "wares": [\n${wares.map(r => '     ' + line(r)).join(',\n')}\n    ]` : ''
  const out = text.slice(0, at) + head + list + (/\n    /.test(head + list) ? '\n   ' : '') + was.slice(close) + text.slice(end)
  JSON.parse(out)
  return out
}

// How many pieces lie on a shop's shelf where its building says nothing, and how many of them its flagships may take at most, on a smaller shelf
// no more than lie there: the rest is for what takes turns.
const SHELF = 24, FLAGSHIPS = 16

/** What keeps a shop from always having what it is to have, in words; none when all is well. A flagship is an entry with `flagship: true`. */
export function shops(world, entries) {
  const {towns} = world, bad = []
  for (const [name, b] of Object.entries(towns.buildings)) {
    const mine = entries.filter(e => e.building === name && e.recipe?.target), pieces = list => list.reduce((n, e) => n + e.recipe.target, 0), shelf = b.shelf ?? SHELF
    if (!mine.length) continue
    const always = pieces(mine.filter(e => e.flagship)), most = Math.min(FLAGSHIPS, shelf)
    if (always > most) bad.push(`${name}: its flagships are ${always} pieces, more than ${most}`)
    // The rest take turns, by the day, in the room the flagships leave (`staple` in the engine): each has to fit there.
    for (const e of mine) if (!e.flagship && e.recipe.target > shelf - always) bad.push(`${name}: no room for ${e.recipe.target} of ${e.id} beside its flagships`)
    // The places every such building has, as the engine counts them (`furnished`, mason.ts): those of its rooms, and at a door only what each tile that can stand there has.
    const {levels, openings = [], tileset} = towns.structures[b.structure], on = l => towns.tilesets[tileset].tiles.filter(t => l.groups.includes(t.group)), kinds = t => (t.stations ?? []).map(s => s.kind)
    const doors = openings.map(o => on(levels[o.level]).filter(t => !t.room && t.sockets.some(s => s.split('|').includes(o.socket))).map(kinds))
    const places = new Set([...levels.flatMap(l => on(l).filter(t => t.room && l.rooms?.includes(t.room)).flatMap(kinds)), ...doors.flatMap(could => could[0]?.filter(k => could.every(c => c.includes(k))) ?? [])])
    for (const e of mine) if (!e.recipe.station.some(kind => places.has(kind))) bad.push(`${name}: no ${e.recipe.station.join(' or ')} to make ${e.id} at`)
    if (!places.has('counter')) bad.push(`${name}: no counter to sell at`)
    for (const t of towns.towns) if (!t.units.some(u => u.role === 'shopkeeper' && (u.at === name || b.jobs?.[u.creature]))) bad.push(`${name}: nobody in ${t.name} keeps shop there`)
  }
  for (const e of entries) if (!Object.hasOwn(towns.buildings, e.building ?? '')) bad.push(`${e.id}: no building ${e.building ?? 'named'} to make and sell it`)
  for (const e of entries) if (e.flagship && !e.recipe?.target) bad.push(`${e.id}: a flagship that no shop makes`)
  return bad
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const all = catalog(), missing = IN_GAME.filter(id => !all.has(id))
  if (missing.length) throw Error(`not in server/usables: ${missing.join(', ')}`)
  const file = new URL('world.json', import.meta.url), was = readFileSync(file, 'utf8')
  const inGame = IN_GAME.map(id => all.get(id)), made = inGame.filter(e => SOLD.includes(e.id) && e.recipe?.target)
  const now = Object.keys(JSON.parse(was).towns.buildings).reduce((text, b) => stock(text, b, made.filter(e => e.building === b).map(ware)), merge(was, inGame.map(forEngine)))
  const bad = [...SOLD.filter(id => !made.some(e => e.id === id)).map(id => `${id}: a shop can't sell what isn't in the game or has no target`),
    ...shops(JSON.parse(now), made)]
  if (bad.length) { console.error('FAIL ' + bad.join('\nFAIL ')); process.exit(1) }
  if (process.argv.includes('--write')) writeFileSync(file, now)
  else if (now !== was) {
    console.error('FAIL server/world.json differs from server/usables: run node server/build-usables.mjs --write')
    process.exit(1)
  }
  console.log(`PASS usable items: ${IN_GAME.length} in the world pack, ${made.length} of them made and sold in towns`)
}
