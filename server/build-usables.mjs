// node server/build-usables.mjs [--write]
// Puts the usable items and artifacts that are in the game (IN_GAME) into the
// world pack: `usables` in server/world.json, which the engine reads. Their data
// is server/usables/*.json. What only the client or a shop needs (name, tooltip,
// school, building, recipe) stays out of the pack: tools/items/usables.mjs gives
// the client its rows from the same files.
// Without --write it fails when the pack differs. server/usables.test.cjs asks the
// engine whether it can do all of them.
import {readFileSync, readdirSync, writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'

// One of each kind to begin with. Add an id here once the pinned engine can do it.
export const IN_GAME = ['potion_healing_draught', 'scroll_ember_dart', 'throwing_knife', 'ember_rune', 'phoenix_feather']

const NOT_THE_SERVERS = ['name', 'text', 'school', 'family', 'terms', 'building', 'recipe']

/** One entry of server/usables/*.json as the engine reads it. */
export function forEngine(entry) {
  const out = Object.fromEntries(Object.entries(entry).filter(([key]) => !NOT_THE_SERVERS.includes(key)))
  // A trap that is gone once it goes off is what every trap is, unless it says otherwise.
  if (out.form?.keeps === false) { const {keeps, ...form} = out.form; out.form = form }
  return out
}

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

/** world.json with these as its usables, last in the file; everything else in it stays as written. */
export function merge(text, entries) {
  const before = text.search(/,\n "usables": \[\n/), body = before < 0 ? text.replace(/\n}\n$/, '') : text.slice(0, before)
  const line = value => '  ' + JSON.stringify(value, null, 1).replace(/\n\s*/g, ' ').replace(/([[{]) /g, '$1').replace(/ ([\]}])/g, '$1')
  const out = `${body},\n "usables": [\n${entries.map(line).join(',\n')}\n ]\n}\n`
  JSON.parse(out)
  return out
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const all = catalog(), missing = IN_GAME.filter(id => !all.has(id))
  if (missing.length) throw Error(`not in server/usables: ${missing.join(', ')}`)
  const file = new URL('world.json', import.meta.url), was = readFileSync(file, 'utf8')
  const now = merge(was, IN_GAME.map(id => forEngine(all.get(id))))
  if (process.argv.includes('--write')) writeFileSync(file, now)
  else if (now !== was) {
    console.error('FAIL server/world.json differs from server/usables: run node server/build-usables.mjs --write')
    process.exit(1)
  }
  console.log(`PASS usable items: ${IN_GAME.length} in the world pack`)
}
