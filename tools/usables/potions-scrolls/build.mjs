// Turns scrolls.mjs and potions.mjs into scrolls.json and potions.json: ids, timings, costs and
// the tooltip. The tooltip is written from the parts, so it can't promise anything else.
//   node build.mjs   (check.mjs runs it first)
import fs from 'node:fs'
import {FORMS, PARTS, CONDITIONS, TESTS} from './parts.mjs'
import {scrolls} from './scrolls.mjs'
import {potions} from './potions.mjs'

// Placeholders for John, by weight 1..4. `every` is one charge, in seconds, as the quick bar asked.
const PACE = [null, {charges:4, every:10, cast:0.4, recover:0.3}, {charges:3, every:18, cast:0.7, recover:0.4},
  {charges:2, every:30, cast:1.0, recover:0.6}, {charges:1, every:60, cast:1.6, recover:0.8}]
// `recipe` is the shop's own `wares` row; its `target` is how many the shelf keeps while the shop offers it: two of the plain ones, one of the strong.
const DRINK = {cast:0.8, recover:0.3}, SECONDS = [0, 8, 12, 18, 30]
// What a school is written or brewed with besides cloth (the page) or food (the drink) and gems,
// and the building whose own station makes and sells it. No new resource, building or station.
const SCHOOL = {
  ember:[{wood:2}, 'arcane'], frost:[{stone:2}, 'arcane'], storm:[{metal:1}, 'arcane'], shade:[{fiber:2}, 'arcane'], rift:[{gems:1}, 'arcane'],
  light:[{food:2}, 'temple'], thorn:[{fiber:3}, 'temple'], mind:[{food:1}, 'temple'],
  stone:[{stone:4}, 'siege'], wind:[{wood:1, fiber:1}, 'arcane'], war:[{metal:2}, 'smith'],
  recovery:[{fiber:2}, 'temple'], resistance:[{stone:2}, 'temple'], movement:[{fiber:2}, 'hall'],
  utility:[{wood:1}, 'hall'], battle:[{metal:1}, 'smith'], oils:[{metal:1}, 'smith'],
}
export const STATION = {arcane:'sigil-bench', temple:'sigil-bench', siege:'bench', smith:'bench', hall:'workbench'}
// What each shop always keeps: things its trade is known for, that this engine can do. Everything else takes turns on the rest of the shelf.
// A shelf holds 24 pieces of all kinds. Flagships of every file take 16 at most, these two files' 10 (SHARE); the numbers are each recipe's `target`.
export const SHARE = 10, FLAGSHIPS = {
  temple:['Healing Draught', 'Antidote', 'Slow Mending Tonic', 'Bulwark Ale', 'Mending Light'],
  arcane:['Ember Dart', 'Ice Shard', 'Shell of Ice', 'Veil of Dusk', 'Fireball', 'Void Lance'],
  smith:['Bull\'s Blood', 'Glass Dagger', 'Keen Edge', 'Firebelly', 'Rallying Cry'],
  hall:['Clean Slate', 'Chameleon Milk', 'Dream Tea'], siege:['Hurled Rock', 'Granite Skin', 'Boulder', 'Siege Drill'],
}
// The same worth per resource as ../throwables-artifacts/check.mjs: never sold under its materials.
export const WORTH = {gold:1, wood:2, stone:2, ore:3, metal:9, gems:12, food:2, fiber:4, cloth:8}

const good = does => does.some(d => PARTS[d.do].helps === true || d.do === 'has' && !CONDITIONS[d.is].bad || d.then && d.do !== 'user' && good(d.then))
// Bursts and zones say whom they act on: the form's side, or for a self form what they do.
const sided = (does, who) => does.map(d => {
  const o = {...d}
  if (o.do === 'burst' || o.do === 'zone') o.who ??= who === 'self' ? good(o.then) ? 'friends' : 'foes' : who
  if (o.then) o.then = sided(o.then, o.do === 'user' ? 'self' : o.who ?? who)
  return o
})

// ---- words
const s = n => `${n} second${n === 1 ? '' : 's'}`, cells = n => `${n} cell${n === 1 ? '' : 's'}`, cap = t => t[0].toUpperCase() + t.slice(1)
const NAMES = {arrowproof:'proof against arrows', unburnt:'proof against steady damage', clearheaded:'clear-headed', surefooted:'sure-footed', wallborne:'able to wallrun',
  farsighted:'far-sighted', lit:'glowing'}
export const nameOf = is => NAMES[is] ?? is
const say = o => ({
  harm:() => `${o.n} damage`, mend:() => `${o.n} health back`, push:() => ['', 'a flinch', 'knocked back', 'thrown off their feet'][Math.min(3, o.n)],
  burst:() => `each ${one(o.who)} within ${cells(o.radius)}: ${list(o.then)}`,
  zone:() => `the ground there stays for ${s(o.seconds)}. Each ${one(o.who)} within ${cells(o.radius)}, every ${o.every === 1 ? 'second' : s(o.every)}: ${list(o.then)}`,
  halo:() => `a ward there takes the next ${o.takes} damage for ${s(o.seconds)}`, reveal:() => `your side sees everybody within ${cells(o.radius)} of there for ${s(o.seconds)}`,
  breach:() => `${o.n} blows to town blocks there`, veil:() => `hidden for ${s(o.seconds)} or until attacking`, has:() => `${nameOf(o.is)} for ${s(o.seconds)}`,
  when:() => `if ${TESTS[o.if] ?? o.if}${o.ends ? ', which this ends' : ''}: ${list(o.then)}`, cleanse:() => 'every bad condition ends', strip:() => 'every good condition ends',
  steal:() => 'you take one of their good conditions', hand:() => 'your bad conditions move to them', spread:() => `their bad conditions spread to foes within ${cells(o.radius)}`,
  after:() => `${s(o.seconds)} later: ${list(o.then)}`, fell:() => `on going down within ${s(o.seconds)}: ${list(o.then)}`, user:() => `for you: ${list(o.then)}`,
  pull:() => `dragged ${cells(o.n)} in`, lift:() => 'thrown into the air', blink:() => `moved up to ${cells(o.n)} ahead at once`, scatter:() => `sent ${cells(o.n)} off in a random direction`,
  swap:() => 'you trade places', hook:() => 'you are pulled to where it stops', fetch:() => 'brought to your side', anchor:() => `back on this spot after ${s(o.seconds)}`,
  leap:() => o.out < 0 ? 'a leap up and back' : o.out === 0 ? 'a leap straight up' : o.up <= 3 ? 'a dash forward' : 'a leap up and forward',
  raise:() => `a ${o.shape === 'steps' ? 'flight of steps' : o.shape} of conjured blocks for ${s(o.seconds)}`, lamp:() => `a light ${cells(o.radius)} wide for ${s(o.seconds)}`,
  decoy:() => `a likeness of you that ${{stand:'stands still', run:'runs ahead', fight:'pretends to fight'}[o.act]} for ${s(o.seconds)}`,
  noise:() => `foes within ${cells(o.radius)} who see nobody come to look`, quit:() => `they forget whom they were after for ${s(o.seconds)}`,
  taunt:() => `they go for you first for ${s(o.seconds)}`, call:() => `a ${o.kind} fights beside you for ${s(o.seconds)}`,
})[o.do]()
const one = who => who === 'friends' ? 'friend' : 'foe'
const list = does => does.map(say).join(', ')
const REACH = o => { const w = one(o.who); return ({
  bolt:() => `The first ${w} it meets`, lob:() => 'Thrown in an arc', lance:() => `Up to ${o.through + 1} foes in a row`, self:() => '', touch:() => `One ${w} within reach`,
  fan:() => `${o.count} bolts at once in a fan`, volley:() => `${o.count} bolts, one after another`, chain:() => `Leaps between up to ${o.count} ${o.who}`,
  seeker:() => `${o.speed < 10 ? 'Slowly follows' : 'Follows'} the nearest ${w}`, returning:() => `Flies out and back to you, the first ${w} each way`, cone:() => 'Every foe close in front', nova:() => `Every ${w} within ${cells(o.radius)}`,
  spot:() => `Every ${w} in a ring you aim, after ${s(o.delay)}`, line:() => `Every ${w} who crosses a line, for ${s(o.seconds)}`, trap:() => `Laid at your feet for ${s(o.seconds)}. The first foe to step on it`,
  aura:() => `Every ${w} within ${cells(o.radius)}, every ${s(o.every)} for ${s(o.seconds)}`, tether:() => `A ${w} tied to you for ${s(o.seconds)}, up to ${cells(o.reach)} away`,
  coat:() => `Your weapon's next ${o.hits === 1 ? 'hit' : o.hits + ' hits'}`})[o.kind]() }
export const walk = (does, f, inside) => does.forEach(d => { f(d, inside); if (d.then) walk(d.then, f, d) })
// A place rather than a body: what goes up or lies there, not what is done to whoever stands in it.
const PLACE = ['raise', 'call', 'noise', 'lamp', 'decoy', 'breach', 'zone', 'reveal']
const mine = t => t.replace(/\bit is\b/g, 'you are').replace(/\bits\b/g, 'your').replace(/\bit\b/g, 'you')
const wordsOf = (form, does, terms) => {
  const reach = form.kind === 'spot' && PLACE.includes(does[0].do) ? `A ring you aim, after ${s(form.delay)}` : form.kind === 'bolt' && does[0].do === 'hook' ? `As far as the first ${one(form.who)} or wall` : REACH(form), rest = does.map(say)
  // A reveal from oneself or a ring round oneself is round the user, not round a place somebody was hit.
  if (['self', 'nova', 'aura'].includes(form.kind)) does.forEach((d, i) => { if (d.do === 'reveal') rest[i] = rest[i].replace('of there', 'of you') })
  // What pulls its user does so with nobody hit too, and one that comes back pulls them to where it turned.
  const pulls = does.findIndex(d => d.do === 'hook')
  if (pulls >= 0) rest[pulls] = form.kind === 'returning' ? 'you are pulled to where it turns back' : pulls ? rest[pulls] : 'you are pulled there'
  const t = (reach ? [`${reach}: ${rest[0]}`, ...rest.slice(1)] : rest).map(cap).join('. ') + '.'
  // One condition is explained on the spot; the tooltip lists the rules of `terms` under the text.
  return terms.length === 1 ? `${t} ${cap(nameOf(terms[0]))}: ${(form.who === 'self' ? mine : x => x)(CONDITIONS[terms[0]].rule).replace(/\bharm\b/g, 'damage')}.` : t
}
const lacks = (form, does) => {
  const out = new Set(); if (FORMS[form.kind].engine === 'lacks') out.add(`form:${form.kind}`)
  walk(does, (d, inside) => {
    if (d.do === 'has') out.add(`condition:${d.is}`); else if (PARTS[d.do].engine === 'lacks') out.add(`part:${d.do}`)
    if (inside && PARTS[inside.do].engine === 'has' && !PARTS[inside.do].inner?.includes(d.do)) out.add(`inside:${inside.do}`)
    if (d.do === 'when') out.add(TESTS[d.if] ? `test:${d.if}` : `condition:${d.if}`)
  }); return [...out].sort()
}
// John's rule (JW, Dec 23): an active item needs a free offhand and is seen used in it. The motion says how: an oil
// is put on the weapon and a trap on the floor, so both are `place`. The engine asks for the offhand; no field here does.
const motionOf = (kind, form) => form.kind === 'coat' || form.kind === 'trap' ? 'place' : kind === 'potion' ? 'drink' : 'read'
// When an NPC that has one uses it (contract section 1). Left out: it never does.
const aiOf = (form, does) => {
  const all = new Set(); walk(does, d => all.add(d.do === 'has' ? d.is : d.do === 'when' ? `if ${d.if}` : d.do))
  if (form.kind === 'coat') return
  if (form.who === 'foes') return PLACE.includes(does[0].do) && !['zone', 'call', 'breach'].includes(does[0].do) ? undefined : 'foe'
  if (['mend', 'regrowing', 'shelled', 'if hurt', 'unyielding', 'halo'].some(k => all.has(k))) return form.who === 'self' ? 'hurt' : 'friend'
}
// Drawn as a shot the game has today, until the look work gives it one of its own.
const lookOf = (school, form) => !form.speed ? {} : {look:form.who === 'friends' ? 'mend' : school === 'stone' ? 'stone' : 'arcane'}
const slug = t => t.toLowerCase().replace(/'/g, '').replace(/[^a-z]+/g, '_')
const finish = kind => raw => {
  const {weight, school, form} = raw, [extra, building] = SCHOOL[school], id = `${kind}_${slug(raw.name)}`, does = sided(raw.does, form.who)
  const from = {gems:weight * 2}
  if (kind === 'scroll') from.cloth = weight > 2 ? 2 : 1; else if (form.kind === 'coat') from.fiber = 1; else from.food = weight + 1
  for (const [r, n] of Object.entries(extra)) from[r] = (from[r] || 0) + n
  const terms = []; walk(does, d => { const t = d.do === 'has' ? d.is : d.do === 'when' && CONDITIONS[d.if] ? d.if : ''; if (t && !terms.includes(t)) terms.push(t) })
  const price = Math.ceil(Object.entries(from).reduce((n, [r, c]) => n + WORTH[r] * c, 0) / 4) * 4
  return {id, name:raw.name, kind, school, text:wordsOf(form, does, terms), terms, form, does, ...PACE[weight], ...(kind === 'potion' ? DRINK : {}), motion:motionOf(kind, form), ...lookOf(school, form), ...(aiOf(form, does) ? {ai:aiOf(form, does)} : {}), price, building,
    recipe:{name:id.replaceAll('_', '-'), from, items:{[id]:1}, seconds:SECONDS[weight], station:[STATION[building]], target:weight > 2 ? 1 : 2}, ...(FLAGSHIPS[building].includes(raw.name) ? {flagship:true} : {}), needs:lacks(form, does)}
}
export const catalog = {scrolls:scrolls.map(finish('scroll')), potions:potions.map(finish('potion'))}
export const OUT = new URL('../../../server/usables/', import.meta.url)
for (const [k, v] of Object.entries(catalog)) fs.writeFileSync(new URL(`${k}.json`, OUT), '{"items":[\n' + [...v].sort((a, b) => a.id < b.id ? -1 : 1).map(({needs, ...e}) => JSON.stringify(e)).join(',\n') + '\n]}\n')
