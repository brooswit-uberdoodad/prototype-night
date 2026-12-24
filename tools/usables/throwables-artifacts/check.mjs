// node tools/usables/throwables-artifacts/check.mjs [--write]
// Holds items.mjs to its rules, then to server/usables/throwables.json, devices.json and artifacts.json. --write writes those.
// It proves the DATA. Whether an item works is for a test that uses it through the engine.
import assert from 'node:assert/strict'
import {readFileSync, writeFileSync} from 'node:fs'
import {throwables, devices, artifacts, FLAGSHIPS} from './items.mjs'

// The station each building with a shopkeeper has (nobody keeps a shop in a mill, tower or smelter), and what a resource is worth in gold. Nothing sells for less than its materials.
const STATION = {hall: 'workbench', smith: 'bench', barracks: 'rack', temple: 'sigil-bench', arcane: 'sigil-bench', siege: 'bench'}
export const WORTH = {gold: 1, wood: 2, stone: 2, ore: 3, metal: 9, gems: 12, food: 2, fiber: 4, cloth: 8}
// What these items ask of the engine. A new word goes in here once Static Void main can do it; README.md names the items the pin is too old for.
const FORMS = ['self', 'bolt', 'lob', 'lance', 'nova', 'trap', 'fan']
const PARTS = ['harm', 'mend', 'push', 'burst', 'zone', 'halo', 'reveal', 'veil', 'has', 'cleanse', 'strip', 'revive', 'pull', 'lift', 'after', 'user', 'other', 'linger', 'absorb', 'refund', 'recharge', 'swap']
const CONDITIONS = ['burning', 'poisoned', 'regrowing', 'slowed', 'shelled', 'steadfast', 'unburnt', 'brittle', 'marked', 'keen', 'forceful', 'withered', 'silenced',
  'clumsy', 'exposed', 'dazed', 'unyielding', 'hasty', 'piercing', 'primed', 'hushed', 'rooted', 'quick', 'swift', 'nimble', 'springy']
const EVENTS = ['falling', 'struck', 'felled', 'low', 'afflicted', 'blocked', 'bashed', 'hit', 'shotHit', 'thrownHit', 'usedScroll', 'gaveHealth', 'drank', 'landing']
// What an artifact may ask before it works: of its wearer, or of the other one in the event.
const TESTS = ['hurt', 'climbing'], OF_THE_OTHER = ['whole'], CAUSES = ['strike']

// What a shop keeps on its shelf of each, made only out of what the town can spare. An item lasts and gets its charges back, so nobody needs many.
const TARGET = {throwable: 2, device: 1, artifact: 1}
// How many pieces of a building's shelf (24) all its flagships of these three kinds may take together. Potions and scrolls may take 10, and 8 stay for what takes turns.
const KEPT = 6

/** What it does: once, or all the while it is worn. */
const parts = e => e.does ?? e.while
const num = (v, min, max) => Number.isFinite(v) && v >= min && v <= max
const finish = ({family, from, building, seconds, id, name, kind, text, ...rest}) => {
  const terms = [...new Set(parts(rest).flatMap(d => [d, ...d.then ?? []]).filter(d => d.do === 'has').map(d => d.is))]
  const price = Math.ceil(Object.entries(from).reduce((s, [r, n]) => s + WORTH[r] * n, 0) / 4) * 4
  return {id, name, kind, family, text, ...(terms.length ? {terms} : {}), ...rest, price, building, ...(id in FLAGSHIPS ? {flagship: true} : {}),
    recipe: {name: id.replaceAll('_', '-'), from, items: {[id]: 1}, seconds, station: [STATION[building]], target: FLAGSHIPS[id] ?? TARGET[kind]}}
}
const files = {throwables: throwables.map(finish), devices: devices.map(finish), artifacts: artifacts.map(finish)}

// What an item does without its name and numbers. Two alike would be recolors, and so is the same thing with damage on top.
// Only the plain knife and the plain dart may be alike.
const PLAIN = ['throwing_knife', 'reed_dart']
const shape = d => d.do === 'has' ? d.is : d.do + (d.do === 'push' ? (d.n > 2 ? ' down' : ' off balance') : '') + (d.who ? '@' + d.who : '') + (d.what ?? '') + (d.then ? `(${d.then.map(shape).sort()})` : '')
const does = (e, drop) => `${e.form ? `${e.form.kind}@${e.form.who}${e.form.keeps ? ' keeps' : ''}` : e.on ? [e.on, e.cause, e.if?.other] : `while ${e.if}`}: ${parts(e).filter(d => d.do !== drop).map(shape).sort().join('+')}`

// Friends are allies and any player who is no foe, so what is for them never hurts them or takes something good away.
const HURTS = ['harm', 'push', 'pull', 'lift', 'strip', 'steal'], BAD = ['burning', 'poisoned', 'slowed', 'brittle', 'marked', 'withered', 'silenced', 'rooted']
const kindTo = (l, who, what) => { for (const d of l) { const to = d.do === 'other' ? 'foes' : d.who ?? who
  if (['friends', 'others'].includes(to)) assert(!HURTS.includes(d.do) && !BAD.includes(d.is), `${what}: ${d.is ?? d.do} is not for friends`)
  if (d.then) kindTo(d.then, to, what) } }

const ids = new Set(), seen = new Map(), bare = new Map(), all = Object.values(files).flat()
for (const e of all) {
  const what = e.id, art = e.kind === 'artifact'
  assert(/^[a-z][a-z_]{0,47}$/.test(what) && !ids.has(what), what + ': id'); ids.add(what)
  assert.equal(what, e.name.replace(/\u2019/g, '').toLowerCase().replace(/[^a-z]+/g, '_'), 'an id is its name')
  assert(e.text.length <= 125 && e.text.endsWith('.'), `${what}: tooltip of ${e.text.length}`)
  if (!PLAIN.includes(what)) {
    const whole = does(e), less = does(e, 'harm')
    assert(!seen.has(whole), `${what} does what ${seen.get(whole)} does`); seen.set(whole, what)
    if (!less.endsWith(': ')) { assert(!bare.has(less), `${what} is ${bare.get(less)} with or without damage`); bare.set(less, what) }
  }
  // A recipe stays small: a few resources towns have, and gold only for artifacts.
  const from = Object.entries(e.recipe.from), units = from.reduce((s, [r, n]) => s + (r === 'gold' ? 0 : n), 0)
  assert(from.length <= 4 && from.every(([r, n]) => WORTH[r] && Number.isInteger(n) && n > 0) && units <= 34 && (e.recipe.from.gold ?? 0) <= (art ? 80 : 0), what + ': recipe')
  assert(e.recipe.station[0] && num(e.recipe.seconds, 5, 60), what + ': station')
  assert(Number.isInteger(e.recipe.target) && e.recipe.target > 0, what + ': no shop would ever make one without a target')

  kindTo(parts(e), art ? 'self' : e.form.who, what)
  for (const list of [parts(e), ...parts(e).filter(d => d.then).map(d => d.then)]) for (const d of list) {
    assert(PARTS.includes(d.do), `${what}: ${d.do}`)
    if (d.do === 'has') assert(CONDITIONS.includes(d.is) && (e.while ? !('seconds' in d) : num(d.seconds, 0.5, 60)), `${what}: ${d.is}`)
    if (['after', 'linger'].includes(d.do)) assert(num(d.seconds, 0.5, 10), what + ': how long')
    if (d.do === 'recharge') assert(e.while && num(d.by, 0.05, 0.5), what + ': how much faster')
    if (d.do === 'refund') assert(num(d.seconds ?? d.charges, 1, 10), what + ': how much comes back')
    if (d.do === 'harm' || d.do === 'mend') assert(Number.isInteger(d.n) && num(d.n, 1, 3), what + ': whole health')
    if (d.then) assert(d.then.length && (['user', 'other', 'after'].includes(d.do) || num(d.radius, 0.5, 6)), what + ': a burst or patch')
  }
  if (art) {
    // Worn: it asks for no hand and has no charges.
    assert(!e.motion && !e.charges && !e.form && e.slots.length && (e.while ? !e.on && !e.cooldown : EVENTS.includes(e.on) && num(e.cooldown, 1, 604800)), what + ': artifact')
    assert(!e.if || (e.if.other ? OF_THE_OTHER.includes(e.if.other) : TESTS.includes(e.if)), what + ': its test')
    assert(!e.cause || CAUSES.includes(e.cause), what + ': what caused it')
    assert.equal(e.shares, e.on === 'falling' ? 'falling' : undefined, what + ': one deadline for all that stop a fall')
    if (e.on === 'falling') assert(e.cooldown >= 1200, what + ': comes back too soon')
  } else {
    const f = e.form
    assert(FORMS.includes(f.kind) && ['foes', 'friends', 'self'].includes(f.who), what + ': form')
    // It is seen used in the free offhand. That the offhand has to be free is the engine's one rule for all, so no field here says so.
    assert(e.motion === (['trap', 'self'].includes(f.kind) ? 'place' : 'throw') && !('hands' in e), what + ': motion')
    assert(Number.isInteger(e.charges) && num(e.charges, 1, 8) && num(e.every, 1, 86400) && num(e.cast, 0, 3) && num(e.recover, 0.2, 5), what + ': charges')
    if (f.speed) assert(num(f.speed, 0.1, 120) && num(f.range, 0.1, 64) && num(f.gravity ?? 0, 0, 100) && num(f.through ?? 0, 0, 15), what + ': flight')
    if (f.kind === 'fan') assert(num(f.count, 2, 8) && num(f.arc, 10, 180), what + ': fan')
    if (f.kind === 'trap') assert(num(f.arm, 0.5, 5) && num(f.seconds, 5, 600) && num(f.reach, 0.5, 3), what + ': trap')
  }
}

assert(Object.keys(FLAGSHIPS).every(id => ids.has(id)), 'a flagship nobody knows')
for (const b of Object.keys(STATION)) {
  const kept = all.filter(e => e.building === b).reduce((n, e) => n + (FLAGSHIPS[e.id] ?? 0), 0)
  assert(kept <= KEPT, `${b}: ${kept} pieces always kept, room for ${KEPT}`)
}

for (const [name, list] of Object.entries(files)) {
  const url = new URL(`../../../server/usables/${name}.json`, import.meta.url)
  const text = '{"items":[\n' + [...list].sort((a, b) => a.id < b.id ? -1 : 1).map(e => JSON.stringify(e)).join(',\n') + '\n]}\n'
  if (process.argv.includes('--write')) writeFileSync(url, text)
  assert.equal(readFileSync(url, 'utf8'), text, `${name}.json is not what items.mjs says: run this with --write`)
}
console.log(Object.entries(files).map(([k, l]) => `${l.length} ${k}`).join(', ') + ': data in order')
