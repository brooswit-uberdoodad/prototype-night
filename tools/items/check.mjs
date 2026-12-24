// node tools/items/check.mjs [FILE.json ...]
// The client's side of usable items: its rows are the server's own data, the
// sounds are clips the game has, and each family of things thrown or laid has
// one of its own. A row with no clips is silent, and is a sound still to be
// made; those are counted at the end.
import assert from 'node:assert/strict'
import {existsSync, readFileSync} from 'node:fs'
import {catalog, conditions, merge, row, QUICK} from './usables.mjs'

const game = new URL('../../', import.meta.url)
const text = readFileSync(new URL('Assets/Resources/PrototypeNightItems.json', game), 'utf8'), items = JSON.parse(text)
const usable = items.items.filter(i => i.kind)
if (usable.length) assert.deepEqual(items.quickSlots, QUICK)

const flask = {id: 'flask', name: 'Flask', kind: 'potion', school: 'recovery', text: '2 health back.', charges: 4, every: 10, cast: .8, does: [{do: 'mend', n: 2}], price: 36}
const axe = {id: 'axe', name: 'Axe', kind: 'throwable', family: 'axe', text: 'A heavy throw.', charges: 2, every: 7}
const feather = {id: 'feather', name: 'Feather', kind: 'artifact', family: 'artifact', text: 'Stands you up.', slots: ['amulet'], on: 'falling', cooldown: 1800}
const sash = {id: 'sash', name: 'Sash', kind: 'artifact', family: 'artifact', text: 'Holds you.', slots: ['belt'], while: []}
assert.deepEqual(row(flask), {id: 'flask', name: 'Flask', color: '#cf4433', length: .3, width: .12, kind: 'potion', text: '2 health back.', school: 'recovery', cue: 'recovery', charges: 4, every: 10, cast: .8})
assert.equal(row(axe).cue, 'axe')
assert(!('cast' in row(axe)))
assert.deepEqual([row(feather).passive, row(feather).charges, row(feather).every], [true, 1, 1800])
assert(!('charges' in row(sash)) && row(sash).passive)
assert.throws(() => row({...flask, charges: 9}), /9 charges/)
assert.throws(() => row({...flask, text: ''}), /no text/)
const bare = merge(text, [])
assert.equal(merge(merge(bare, [feather, axe]), []), bare, 'taking them out again leaves the file as it was')
const full = JSON.parse(merge(bare, [flask, axe]))
assert.deepEqual([full.quickSlots, full.items.slice(-2).map(i => i.id)], [QUICK, ['axe', 'flask']])
assert.equal(full.items.length, JSON.parse(bare).items.length + 2, 'another item is lost')

// The quick bar names each condition an item can put on somebody, inside whatever does it, once.
const pot = {...axe, id: 'pot', does: [{do: 'burst', radius: 2, does: [{do: 'has', is: 'burning', seconds: 4}, {do: 'has', is: 'brittle', seconds: 6}]}]}
const charm = {...sash, id: 'charm', while: [{is: 'keen'}, {is: 'burning'}]}
const named = JSON.parse(merge(bare, [pot, charm])).conditions
assert.deepEqual(named, [
  {id: 'burning', name: 'Burning', text: 'Takes 1 damage every 2 seconds.', bad: true},
  {id: 'brittle', name: 'Brittle', text: 'The next hit on you has 2 more Impact, which ends this.', bad: true},
  {id: 'keen', name: 'Keen', text: 'Your next hit does 1 more damage, which ends this.', bad: false}])
assert(!('conditions' in full), 'conditions nobody can have are named')
assert.equal(merge(merge(bare, [pot]), []), bare, 'the conditions stay when the item goes')
assert.throws(() => conditions([{does: [{do: 'has', is: 'sleepy'}]}]), /no such condition/)

// Every usable item shown says what the server's file says.
const all = catalog()
for (const item of usable) if (all.has(item.id)) assert.deepEqual(item, row(all.get(item.id)), `${item.id}: run node tools/items/usables.mjs --write`)
assert.deepEqual(items.conditions ?? [], conditions(usable.map(i => all.get(i.id)).filter(Boolean)), 'conditions: run node tools/items/usables.mjs --write')

// So would every one that isn't in the game yet, in words that fit the bar and its tooltip.
// FILE.json ... on the command line are read as well, for a catalog that isn't on this branch.
const others = process.argv.slice(2).flatMap(file => JSON.parse(readFileSync(file, 'utf8')).items)
const every = [...new Map([...all.values(), ...others].map(e => [e.id, e])).values()]
for (const entry of every) {
  const {id, name, text} = row(entry)
  assert(name.length <= 22, `${id}: ${name} is too long for a name`)
  assert(text.length <= 240 && /[.!]$/.test(text), `${id}: a tooltip is a sentence or three`)
  assert(!/undefined|NaN|\[object/.test(text), `${id}: ${text}`)
}
assert.equal(new Set(every.map(e => e.name)).size, every.length, 'two items have one name')

// The engine draws an area on the floor for everybody (StaticVoidFields), in its item's colour and at its size, so the
// tooltip says the size, and the colour can be told from the ground: as far from each kind of it as OKLab has these two
// apart, with the light the ground gets when it's level. The colours are the engine's own (StreamedWorld BiomeColors).
const LEVEL = 1.1, OUTLINE = .9, APART = .07
const GROUND = {shallows: [48, 104, 128], beach: [214, 196, 142], grass: [104, 140, 70], forest: [58, 98, 54], hills: [128, 132, 84], rock: [118, 112, 106], snow: [238, 242, 248]}
const oklab = rgb => {
  const [r, g, b] = rgb.map(v => v / 255 <= .04045 ? v / 255 / 12.92 : ((v / 255 + .055) / 1.055) ** 2.4)
  const l = Math.cbrt(.4122 * r + .5363 * g + .0514 * b), m = Math.cbrt(.2119 * r + .6807 * g + .1074 * b), s = Math.cbrt(.0883 * r + .2817 * g + .63 * b)
  return [.2105 * l + .7936 * m - .0041 * s, 1.978 * l - 2.4286 * m + .4506 * s, .0259 * l + .7828 * m - .8087 * s]
}
const apart = (color, ground) => {
  const lit = ground.map(v => Math.min(255, v * LEVEL)), rgb = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16))
  const drawn = oklab(rgb.map((v, i) => OUTLINE * v + (1 - OUTLINE) * lit[i])), bare = oklab(lit)
  return Math.hypot(...drawn.map((v, i) => v - bare[i]))
}
const inside = does => (does ?? []).flatMap(d => [d, ...inside(d.then)])
/** How big what an entry leaves on the floor is, in cells: a line by its length, anything round by its radius. */
const sizes = ({form, does}) => [...(form?.kind === 'line' ? [form.length] : ['spot', 'aura'].includes(form?.kind) ? [form.radius] : []),
  ...inside(does).filter(d => d.do === 'zone').map(d => d.radius)]
assert(apart('#69a34c', GROUND.grass) < APART, 'grass green on grass')
const areas = every.filter(e => sizes(e).length)
for (const entry of areas) {
  const {id, text, color} = row(entry)
  for (const n of sizes(entry)) assert(text.includes(` ${n} cell${n === 1 ? '' : 's'}`), `${id}: its tooltip doesn't say it is ${n} cells`)
  for (const [kind, rgb] of Object.entries(GROUND)) assert(apart(color, rgb) >= APART, `${id}: ${color} can't be told from ${kind}`)
}
conditions(every)

const table = JSON.parse(readFileSync(new URL('Assets/Resources/PrototypeNightUseSounds.json', game)))
assert.equal(table.format, 1)
const taken = new Map()
for (const {event, of, clips, volume, near, far} of table.sounds) {
  assert(['cast', 'use', 'broken', 'trigger', 'refused'].includes(event), event)
  assert(volume > 0 && volume <= 1 && near > 0 && far > near, `${of} ${event}`)
  for (const clip of clips) {
    assert(existsSync(new URL(`Assets/Resources/${clip}.wav`, game)), `${clip} isn't one of the game's clips`)
    // What a blow lands on, and a raised shield, say something of their own.
    assert(!/CombatSounds\/(flesh|block|wall)/.test(clip), `${of} sounds like a hit`)
    assert(!taken.has(clip), `${of} sounds like ${taken.get(clip)}`)
    taken.set(clip, of)
  }
}
assert.equal(new Set(table.sounds.map(s => `${s.event} ${s.of}`)).size, table.sounds.length, 'two rows for one sound')
const heard = new Set(table.sounds.filter(s => s.event === 'use' && s.clips.length).map(s => s.of))
const silent = every.map(row).filter(i => !heard.has(i.id) && !heard.has(i.cue) && !heard.has(i.kind))
console.log(`PASS usable items on the client: ${usable.length} shown, ${table.sounds.filter(s => s.clips.length).length} sounds and ${table.sounds.filter(s => !s.clips.length).length} still to be made, no sound of their own yet: ${silent.length} of ${every.length}, areas on the floor: ${areas.length}`)
