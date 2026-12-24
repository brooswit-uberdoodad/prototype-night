// The catalog's rules. node check.mjs [a folder with the engine's compiled arrow.js in it]
// With that folder every entry that needs nothing new goes through the engine's own checkShot.
// It proves the DATA. It doesn't prove that anything works in the game: README.md has that count.
// WHOLE: all entries are here. In Prototype Night they come in batches, so there a word nobody uses yet is no fault.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {createRequire} from 'node:module'
import {catalog, STATION, WORTH, walk, FLAGSHIPS, SHARE} from './build.mjs'
import {FORMS, PARTS, CONDITIONS, TESTS, STEPS, IN_BURST} from './parts.mjs'
const WHOLE = false
const HURTS = ['burning', 'poisoned', 'bleeding']
const all = [...catalog.potions, ...catalog.scrolls], num = (v, a, b) => Number.isFinite(v) && v >= a && v <= b, bad = []
const no = (ok, e, why) => ok || bad.push(`${e.id}: ${why}`)

// What an entry does with every name, word, color and NUMBER taken out: form, side, and the tree of parts,
// conditions and tests. Two entries alike here differ only in name or number, so one of them has to go.
// Straight up, ahead and back are three different leaps.
const way = d => d.do === 'leap' ? d.out < 0 ? ' back' : d.out ? ' ahead' : ' up' : ''
const shape = d => d.do === 'has' ? d.is : `${d.do}${way(d)}${d.if ? `?${d.if}${d.ends ? '!' : ''}` : ''}${d.act || d.shape || d.kind ? `=${d.act || d.shape || d.kind}` : ''}${d.who ? `@${d.who}` : ''}${d.then ? `(${d.then.map(shape).sort()})` : ''}`
export const signature = (e, drop = '') => `${e.form.kind}@${e.form.who}:${e.does.filter(d => d.do !== drop).map(shape).sort().join('+')}`
const seen = new Map(), bare = new Map(), pay = new Map(), ids = new Set(), names = new Set(), texts = new Set(), used = new Set(), asked = new Set()
for (const e of all) {
  const sig = signature(e); no(!seen.has(sig), e, `does what ${seen.get(sig)} does`); seen.set(sig, e.id)
  // "The same with some damage on top" isn't a new spell either.
  const less = signature(e, 'harm'); if (!less.endsWith(':')) { no(!bare.has(less), e, `is ${bare.get(less)} with or without damage`); bare.set(less, e.id) }
  const load = e.does.map(shape).sort().join('+'); pay.set(load, [...(pay.get(load) ?? []), e.id])
  no(!ids.has(e.id) && !names.has(e.name.toLowerCase()) && !texts.has(e.text), e, 'name, id or words twice'); ids.add(e.id); names.add(e.name.toLowerCase()); texts.add(e.text)
  no(/^(potion|scroll)_[a-z_]+$/.test(e.id) && e.id.length <= 48, e, 'id')
  no(e.text.length <= 260 && !/undefined|NaN|[\u2013\u2014]/.test(e.text), e, `text ${e.text.length}`)
  no(e.does.length >= 1 && e.does.length <= 3, e, 'one to three effects')
  no(Number.isInteger(e.charges) && num(e.charges, 1, 8) && num(e.every, 1, 86400) && num(e.cast, 0, 3) && num(e.recover, 0.2, 5), e, 'charges or timing')
  no(Object.entries(e.recipe.from).every(([r, n]) => WORTH[r] && r !== 'gold' && Number.isInteger(n) && num(n, 1, 100)), e, 'recipe')
  no(STATION[e.building] === e.recipe.station[0], e, 'station')
  no(Number.isInteger(e.recipe.target) && num(e.recipe.target, 1, 3), e, 'target')
  no(e.price >= Object.entries(e.recipe.from).reduce((n, [r, c]) => n + WORTH[r] * c, 0) && Number.isInteger(e.price), e, 'price under its materials')
  no(FORMS[e.form.kind] && ['self', 'foes', 'friends'].includes(e.form.who), e, 'form')
  // ../contract.md, sections 1 and 5, and John's free offhand.
  no(!('hands' in e) && e.motion === (['coat', 'trap'].includes(e.form.kind) ? 'place' : e.kind === 'potion' ? 'drink' : 'read'), e, 'its motion in the free offhand')
  no(!('ai' in e) || ['foe', 'hurt', 'friend'].includes(e.ai), e, 'ai')
  const f = e.form, deep = does => does.length > 8 ? 99 : 1 + Math.max(0, ...does.map(d => d.then ? deep(d.then) : 0))
  no(deep(e.does) <= 5, e, 'then deeper than 4, or over 8 parts')
  no((f.speed ?? 1) <= 120 && (f.range ?? 1) <= 64 && (f.gravity ?? 0) <= 100 && (f.through ?? 0) <= 15, e, 'past the limits of a shot')
  if (f.kind === 'trap') no(num(f.arm, 0.5, 5) && num(f.reach, 0.5, 3) && num(f.seconds, 1, 600) && f.keeps === false, e, 'trap')
  let ground = 0
  walk(e.does, (d, inside) => {
    no(PARTS[d.do], e, `part ${d.do}`); used.add(d.do)
    if (d.do === 'has') { no(CONDITIONS[d.is] && num(d.seconds, 0.5, 60), e, `condition ${d.is}`); used.add(d.is) }
    if (d.do === 'when') { no(CONDITIONS[d.if] || TESTS[d.if], e, `asks for ${d.if}`); no(d.then.length, e, 'empty when'); asked.add(d.if); used.add(d.if) }
    if (d.do === 'harm') no(Number.isInteger(d.n) && num(d.n, 1, 3), e, 'damage')
    if (d.do === 'mend') no(Number.isInteger(d.n) && num(d.n, 1, 3), e, 'mending')
    if (d.radius) no(num(d.radius, 0.5, d.do === 'reveal' ? 16 : d.do === 'noise' ? 24 : d.do === 'lamp' ? 10 : 6), e, `${d.do} radius`)
    if (d.do === 'zone') { ground++; no(num(d.every, 0.25, 5) && num(d.seconds, 1, 30), e, 'zone') }
    if (d.do === 'breach') no(num(d.n, 1, 35) && num(d.radius, 0, 3), e, 'breach')
    // Parts that could do nothing where they stand.
    if (d.do === 'hook') no(['bolt', 'returning', 'lob'].includes(e.form.kind), e, 'nothing to be pulled to')
    if (d.do === 'swap' || d.do === 'fetch' || d.do === 'steal' || d.do === 'hand') no(e.form.kind !== 'self', e, `${d.do} on oneself`)
    if (d.do === 'user') no(e.form.kind !== 'self' || inside, e, 'user inside self')
  })
  no(ground < 3, e, 'zones')
  // Friends may be any player there is no quarrel with (Static Void #179): nothing that reaches them may hurt. What is for the user or a foe inside it may.
  const kind = (does, who) => { for (const d of does) { if (who === 'friends') no(!['harm', 'push', 'pull'].includes(d.do) && !HURTS.includes(d.is), e, `${d.is ?? d.do} is not for friends`); if (d.then) kind(d.then, d.do === 'user' ? 'self' : d.who ?? who) } }
  kind(e.does, f.who)
  if (e.kind === 'potion') no(['self', 'coat'].includes(e.form.kind), e, 'a potion is drunk or put on a weapon')
}
for (const [load, who] of pay) if (who.length > 6) bad.push(`${load}: carried by ${who.length} entries: ${who}`)
if (WHOLE) for (const k of [...Object.keys(PARTS), ...Object.keys(CONDITIONS), ...Object.keys(TESTS)]) if (!used.has(k)) bad.push(`${k}: in parts.mjs, but nothing uses it`)
// A condition somebody waits for has to come from somewhere.
const given = new Set(); for (const e of all) walk(e.does, d => d.do === 'has' && given.add(d.is))
if (WHOLE) for (const t of asked) if (CONDITIONS[t] && !given.has(t)) bad.push(`${t}: asked for, but nothing puts it on anybody`)

// ---- today's engine
export const toShot = e => {
  const f = e.form, get = k => e.does.find(d => d.do === k), z = get('zone'), b = get('burst'), h = get('halo'), v = get('veil'), r = get('reveal')
  return {kind:e.id, speed:f.speed, range:f.range, ...(f.gravity ? {gravity:f.gravity} : {}), ...(f.through ? {pierce:f.through} : {}), damage:get('harm')?.n ?? 0,
    ...(get('push') ? {impact:get('push').n} : {}), ...(get('mend') ? {mends:get('mend').n} : {}), ...(b ? {burst:{radius:b.radius, damage:b.then[0].n}} : {}),
    ...(z ? {leaves:{kind:e.id + '_ground', radius:z.radius, damage:z.then[0].n, seconds:z.seconds, every:z.every}} : {}), ...(h ? {wards:{kind:e.id + '_ward', radius:h.radius, seconds:h.seconds, takes:h.takes}} : {}),
    ...(v ? {veils:{kind:e.id + '_veil', seconds:v.seconds}} : {}), ...(r ? {reveals:{kind:e.id + '_eye', radius:r.radius, seconds:r.seconds}} : {}),
    windupMicros:BigInt(Math.round(e.cast * 1e6)), cooldownMicros:BigInt(Math.round((e.cast + e.recover) * 1e6))}
}
export const ready = all.filter(e => !e.needs.length)
let engine = 'not asked'
const sv = process.argv[1]?.endsWith('check.mjs') && process.argv[2]
if (sv) {
  const arrow = createRequire(import.meta.url)(path.resolve(sv, 'arrow.js'))
  for (const e of ready) { let ok = false, why = ''; try { ok = arrow.checkShot(toShot(e)) } catch (x) { why = x.message } no(ok, e, `the engine refuses this shot ${why}`) }
  engine = `checkShot takes ${ready.length} of ${ready.length}`
}
// Flagships: each one's name is an entry of that shop, and all of a shop's together fit these files' share of its shelf.
for (const [b, names] of Object.entries(FLAGSHIPS)) {
  const mine = all.filter(e => e.flagship && e.building === b), pieces = mine.reduce((n, e) => n + e.recipe.target, 0)
  if (WHOLE && mine.length !== names.length) bad.push(`${b}: a flagship that is no entry of that shop`)
  if (pieces > SHARE) bad.push(`${b}: its flagships are ${pieces} pieces, and there is room for ${SHARE}`)
}
if (bad.length) { console.log(bad.join('\n')); console.log(`${bad.length} to fix`); process.exitCode = 1 }

console.log(`${catalog.potions.length} potions, ${catalog.scrolls.length} scrolls, ${seen.size} different behaviors, ${bad.length} faults`)
