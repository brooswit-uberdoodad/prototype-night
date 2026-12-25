// node server/build-manifest.mjs [--write]
// static-void.json tells Static Void whose each record of this game is: by hand, or written by a script here, which
// would write over an edit. Nobody keeps that by hand: each script is run on a copy in which every record it could own
// is marked, and those that lose the mark are its own. Usable items go by the file of server/usables they come from,
// which is itself written from tools/usables.
// Without --write it fails when static-void.json says something else. Needs python3, for the scripts that are Python.
import {cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {IN_GAME} from './build-usables.mjs'

const game = fileURLToPath(new URL('..', import.meta.url)), art = 'Assets/Resources/PrototypeNight'
const tiles = art + 'Tiles.json', items = art + 'Items.json', props = art + 'PropArt.json', characters = art + 'Characters.json', world = 'server/world.json'
const copy = mkdtempSync(path.join(tmpdir(), 'whose-'))
const read = file => readFileSync(path.join(copy, file), 'utf8')

/** Runs a script on the copy, with a file of it changed by `mark`, and gives what the file is then. */
function after(script, file, mark) {
  const was = read(file)
  writeFileSync(path.join(copy, file), mark(was))
  const [name, ...rest] = script.split(' '), ran = spawnSync(name.endsWith('.py') ? 'python3' : process.execPath, [name, ...rest], {cwd: copy, encoding: 'utf8'})
  if (ran.status !== 0) throw Error(`${script}: ${ran.error?.message ?? ran.stderr}`)
  const is = read(file)
  writeFileSync(path.join(copy, file), was)
  return {was, is}
}
/** The ids of the records of a list, one to a line, that a script takes a mark off. */
function own(script, file, list, from, to) {
  const {is} = after(script, file, text => { const next = text.replaceAll(from, to); if (next === text) throw Error(`nothing to mark in ${file}`); return next })
  const kept = JSON.parse(is)[list].filter(r => JSON.stringify(r).includes('"marked"')).map(r => r.id)
  return JSON.parse(read(file))[list].map(r => r.id).filter(id => !kept.includes(id))
}
/** Whether a script makes a file with nothing of what was in it. */
function whole(script, file) {
  const {was, is} = after(script, file, () => '{}')
  if (was !== is) throw Error(`${file} isn't what ${script} makes of it`)
  return {file, by: script}
}

try {
  for (const folder of ['tools', 'server', 'Assets/Resources']) cpSync(path.join(game, folder), path.join(copy, folder), {recursive: true})
  const looks = 'tools/looks/tiles.py', furnishings = 'tools/art/build-furnishings.py', usables = 'tools/items/usables.mjs --write', pack = 'server/build-usables.mjs --write'
  const record = /^( *\{"id": ?[^,]+,)/gm
  const sources = readdirSync(path.join(copy, 'server/usables')).sort().map(name => 'server/usables/' + name)
    .map(from => ({from, keys: JSON.parse(read(from)).items.map(e => e.id).filter(id => IN_GAME.includes(id)).sort()})).filter(s => s.keys.length)
  const same = (what, ids) => { const said = sources.flatMap(s => s.keys).sort(); if (JSON.stringify(said) !== JSON.stringify([...ids].sort())) throw Error(`${what} aren't those of server/usables`) }
  same('the items that tools/items/usables.mjs writes', own(usables, items, 'items', record, '$1"marked":1,'))
  same('the usable items of the world pack', JSON.parse(read(world)).usables.map(u => u.id))
  const generated = [
    {file: tiles, type: 'tile', keys: own(looks, tiles, 'definitions', record, '$1"marked":1,'), by: looks, from: 'tools/looks'},
    {file: tiles, type: 'tile', keys: own(furnishings, tiles, 'definitions', /"boxes":\[(\]?)/g, (_, end) => '"boxes":[{"marked":1}' + (end || ',')), fields: ['boxes'], by: furnishings},
    whole('tools/art/build-props.py', props),
    {...whole('tools/characters/build.py', characters), from: 'tools/characters'},
    ...['potions', 'scrolls'].map(k => ({...whole('tools/usables/potions-scrolls/build.mjs', `server/usables/${k}.json`), from: `tools/usables/potions-scrolls/${k}.mjs`})),
    ...['throwables', 'devices', 'artifacts'].map(k => ({...whole('tools/usables/throwables-artifacts/check.mjs --write', `server/usables/${k}.json`), from: 'tools/usables/throwables-artifacts/items.mjs'})),
    ...sources.map(({from, keys}) => ({file: items, type: 'item', keys, by: usables, from})),
    {file: items, type: 'condition', by: usables, from: 'server/usables'},
    {file: items, type: 'inventory-settings', fields: ['quickSlots'], by: usables},
    ...sources.map(({from, keys}) => ({file: world, type: 'world-usable', keys, by: pack, from})),
    {file: world, type: 'town-building', fields: ['wares'], by: pack, from: 'server/usables'},
  ]
  const authored = [world, ...readdirSync(path.join(game, 'Assets/Resources')).filter(n => n.endsWith('.json') && n !== 'PrototypeNightRoutes.json').map(n => 'Assets/Resources/' + n).filter(f => f !== props && f !== characters)].sort()
  const text = `{\n  "name": "Prototype Night",\n  "types": "server/data-types.json",\n  "authored": [\n${authored.map(f => '    ' + JSON.stringify(f)).join(',\n')}\n  ],\n  "generated": [\n${generated.map(g => '    ' + JSON.stringify(g)).join(',\n')}\n  ]\n}\n`
  const file = path.join(game, 'static-void.json')
  let is
  try { is = readFileSync(file, 'utf8') } catch {}
  if (process.argv.includes('--write')) writeFileSync(file, text)
  else if (is !== text) { console.error('FAIL static-void.json has other owners than the scripts: run node server/build-manifest.mjs --write'); process.exitCode = 1 }
  if (!process.exitCode) console.log(`PASS static-void.json: ${authored.length} files by hand but for what ${new Set(generated.map(g => g.by)).size} scripts write`)
} finally { rmSync(copy, {recursive: true, force: true}) }
