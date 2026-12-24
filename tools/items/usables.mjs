// node tools/items/usables.mjs [--write] [--only=id,id]
// The client's rows for usable items: name, tooltip, charges and cue, taken from
// the same files the server's rules are made from (server/usables/*.json), so
// the two can't tell a player different things. It writes them into
// Assets/Resources/PrototypeNightItems.json, with the names of the conditions
// they put on somebody, for the usable items the server has
// (`usables` in server/world.json), or for the ones named by --only, and without
// --write says what would change. Then run python3 tools/characters/build.py,
// which gives each of them its model.
import {existsSync, readFileSync, readdirSync, writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {CONDITIONS} from '../usables/potions-scrolls/parts.mjs'

const game = new URL('../../', import.meta.url)
export const QUICK = ['quick:0', 'quick:1', 'quick:2', 'quick:3']

// The coloured block an item is without its model, and roughly as long as it.
const SCHOOL = {recovery: '#cf4433', resistance: '#8f979f', movement: '#86cdea', utility: '#d3a83e', battle: '#9b3f38',
  ember: '#ef8533', frost: '#86cdea', storm: '#9068c8', stone: '#a7a196', light: '#ffd23c', shade: '#553a86', thorn: '#8fd64a', rift: '#51b9a6', war: '#8a2927', wind: '#bfe0e0', mind: '#e080b8', oils: '#d9dee8'}
const KIND = {potion: ['#51b9a6', .3, .12], scroll: ['#e4d3a6', .35, .1], throwable: ['#97a4b0', .4, .06], device: ['#8a6038', .3, .2], artifact: ['#d3a83e', .2, .1]}

/** What the client shows of one entry of server/usables/*.json. */
export function row(entry) {
  const {id, name, kind, text, family, school, charges, every, cast = 0, cooldown, form} = entry
  if (!KIND[kind]) throw Error(`${id}: no such kind as ${kind}`)
  for (const [field, value] of Object.entries({name, text})) if (!value) throw Error(`${id} has no ${field}`)
  const [color, length, width] = KIND[kind]
  const out = {id, name, color: SCHOOL[school] ?? color, length, width, kind, text}
  // A potion's bottle and a scroll's sheet are drawn from these (tools/characters/usables.py).
  if (kind === 'potion' || kind === 'scroll') out.school = school
  if (kind === 'scroll') out.form = form.kind
  const cue = family ?? school
  if (cue && cue !== kind) out.cue = cue
  // Worn: it works by itself. With a cooldown it is one charge that comes back; without, it is there all the while.
  if (kind === 'artifact') return {...out, passive: true, ...(cooldown ? {charges: 1, every: cooldown} : {})}
  if (!(charges >= 1 && charges <= 8) || !(every > 0)) throw Error(`${id}: ${charges} charges, one every ${every}s`)
  return {...out, charges, every, ...(cast ? {cast} : {})}
}

/** Every condition these entries can put on somebody, in the order CONDITIONS has them, as the quick bar names it to whoever has it. */
export function conditions(entries) {
  const ids = new Set()
  const walk = value => {
    if (Array.isArray(value)) return value.forEach(walk)
    if (!value || typeof value !== 'object') return
    if (typeof value.is === 'string') ids.add(value.is)
    Object.values(value).forEach(walk)
  }
  walk(entries.map(({does, form, while: worn}) => ({does, form, worn})))
  for (const id of ids) if (!CONDITIONS[id]) throw Error(`no such condition as ${id}`)
  return Object.entries(CONDITIONS).filter(([id]) => ids.has(id)).map(([id, {bad, rule}]) => {
    const text = rule.replace(/\bharm\b/g, 'damage').replace(/\bit is\b/g, 'you are').replace('it stops or turns', 'you stop or turn')
      .replace('it lands', 'you land').replace(/\bits\b/g, 'your').replace(/\bit\b(?! came)/g, 'you')
    return {id, name: id[0].toUpperCase() + id.slice(1), text: text[0].toUpperCase() + text.slice(1) + '.', bad}
  })
}

const line = value => '    ' + JSON.stringify(value).replace(/^\{/, '{').replace(/":/g, '": ').replace(/,"/g, ', "')

/** PrototypeNightItems.json with these entries as its only usable items; everything else in it stays as written. */
export function merge(text, entries) {
  const from = text.indexOf('  "items": [\n'), to = text.indexOf('\n  ]', from)
  if (from < 0 || to < 0) throw Error('PrototypeNightItems.json is not laid out as it was')
  const head = text.slice(0, from), start = from + '  "items": [\n'.length
  const plain = text.slice(start, to).split('\n').map(l => l.replace(/,$/, '')).filter(l => !JSON.parse(l).kind)
  const usable = [...entries].sort((a, b) => a.id < b.id ? -1 : 1).map(e => line(row(e)))
  const slots = `  "quickSlots": ${JSON.stringify(QUICK).replace(/,/g, ', ')},\n`
  const named = conditions(entries), block = named.length ? '  "conditions": [\n' + named.map(line).join(',\n') + '\n  ],\n' : ''
  const out = head.replace(slots, '').replace(/  "conditions": \[\n[^]*?\n  \],\n/, '') + (usable.length ? slots : '') + block + '  "items": [\n' + [...plain, ...usable].join(',\n') + text.slice(to)
  JSON.parse(out)
  return out
}

/** Every entry there is, by id. */
export function catalog(folder = new URL('server/usables/', game)) {
  const all = new Map()
  if (existsSync(folder)) for (const file of readdirSync(folder).filter(f => f.endsWith('.json')).sort())
    for (const entry of JSON.parse(readFileSync(new URL(file, folder))).items) {
      if (all.has(entry.id)) throw Error(`${entry.id} is in two files`)
      all.set(entry.id, entry)
    }
  return all
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const only = process.argv.find(a => a.startsWith('--only='))
  const served = JSON.parse(readFileSync(new URL('server/world.json', game))).usables ?? []
  const ids = only ? only.slice(7).split(',') : (Array.isArray(served) ? served.map(u => u.id) : Object.keys(served))
  const all = catalog(), missing = ids.filter(id => !all.has(id))
  if (missing.length) throw Error(`not in server/usables: ${missing.join(', ')}`)
  const file = new URL('Assets/Resources/PrototypeNightItems.json', game), before = readFileSync(file, 'utf8')
  const after = merge(before, ids.map(id => all.get(id)))
  if (process.argv.includes('--write')) writeFileSync(file, after)
  else if (after !== before) {
    console.error('FAIL PrototypeNightItems.json differs from server/usables: run node tools/items/usables.mjs --write')
    process.exit(1)
  }
  console.log(`PASS usable items: ${ids.length} for the client`)
}
