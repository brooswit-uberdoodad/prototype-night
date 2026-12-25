// node --experimental-strip-types server/rules.test.mjs
import assert from 'node:assert/strict'
import * as r from './rules.ts'
import {readFileSync} from 'node:fs'

// A small map: open ground except a wall at (3,0).
const walls = new Set(['3,0'])
const ground = {walkable: (x, z) => !walls.has(`${x},${z}`) && Math.abs(x) < 20 && Math.abs(z) < 20}
const creature = (x, z, health = 3) => ({x, z, health})

// Sword: only next to the creature.
assert.deepEqual(r.primaryAction({x:0, z:0, equipment:'sword'}, creature(1, 0), ground), {health:2, cooldownMicros:500_000n})
assert.equal(r.primaryAction({x:0, z:0, equipment:'sword'}, creature(2, 0), ground), 3)

// Bows don't swing, even next to the creature: they shoot arrows the server
// flies, so walls and range are the engine's to check.
for (const equipment of ['bow', 'staff', 'wand', 'sling']) assert.equal(r.primaryAction({x:0, z:0, equipment}, creature(1, 0), ground), 3)
// Each melee weapon swings under its own name, so a confirmed swing says which one.
for (const id of ['sword', 'knife', 'mace', 'club', 'handaxe', 'battleaxe', 'greatsword', 'katana']) {
  assert.equal(r.items[id].equipment, id, `the ${id} swings as ${id}`)
  assert.deepEqual(r.primaryAction({x:0, z:0, equipment:id}, creature(1, 0), ground), {health:2, cooldownMicros:500_000n}, `the ${id} hits`)
}
assert.equal(r.items.katana.twoHandedEquipment, 'katana')
// Every weapon that swings has its own wind-up, cut and recovery. Weight is
// in the wind-up and recovery: light blades quickest, one-handed weapons in
// the middle, two-handed weapons slowest. The cut itself stays a quick woosh
// (at most 150 ms) and shorter than either side of it.
const light = ['knife'], oneHanded = ['sword', 'katana', 'handaxe', 'mace', 'club'], heavy = ['greatsword', 'battleaxe']
const swinging = Object.entries(r.items).filter(([, d]) => d.equipment && !['bow', 'longbow', 'crossbow', 'scattergun', 'staff', 'wand', 'greatstaff', 'greatwand', 'sling', 'catapult'].includes(d.equipment)).map(([id]) => id)
assert.deepEqual([...swinging].sort(), [...light, ...oneHanded, ...heavy].sort(), 'every swing-capable weapon is classed')
const ms = v => Number(v) / 1000
for (const id of swinging) {
  const t = r.items[id].swing
  assert(t && typeof t.windupMicros === 'bigint' && typeof t.activeMicros === 'bigint' && typeof t.recoveryMicros === 'bigint', `the ${id} has swing timing`)
  assert(ms(t.activeMicros) === 20, `the ${id}'s cut is quick (${ms(t.activeMicros)} ms)`)
  assert(t.activeMicros < t.windupMicros && t.activeMicros < t.recoveryMicros, `the ${id}'s weight is in its wind-up and recovery`)
}
for (const id of ['bow', 'longbow', 'staff', 'wand', 'sling', 'shield']) assert.equal(r.items[id].swing, undefined, `the ${id} doesn't swing`)
const longest = ids => Math.max(...ids.map(id => ms(r.items[id].swing.windupMicros)))
const shortest = ids => Math.min(...ids.map(id => ms(r.items[id].swing.windupMicros)))
// Bare hands swing under a name no item has, on their own timing: slower than
// the light blades and quicker than the one-handed weapons.
assert.equal(r.fists.equipment, 'fists')
assert(!Object.entries(r.items).some(([id, d]) => id === 'fists' || d.equipment === 'fists' || d.twoHandedEquipment === 'fists'), 'no item swings as fists')
const punch = ms(r.fists.swing.windupMicros)
assert(punch > longest(light) && punch < shortest(oneHanded), 'a punch winds up between a knife and a one-handed weapon')
assert.equal(r.fists.swing.activeMicros, r.items.sword.swing.activeMicros, 'with the same quick cut')
assert(longest(light) < shortest(oneHanded), 'light blades wind up quicker than one-handed weapons')
assert(longest(oneHanded) < shortest(heavy), 'one-handed weapons wind up quicker than two-handed ones')
const slowest = ids => Math.max(...ids.map(id => ms(r.items[id].swing.recoveryMicros)))
const quickest = ids => Math.min(...ids.map(id => ms(r.items[id].swing.recoveryMicros)))
assert(slowest(light) < quickest(oneHanded) && slowest(oneHanded) < quickest(heavy), 'recovery follows the same order')
// A sprint builds up by a player's skills, so it names no speed of its own, and has a short recovery.
assert.equal(r.sprint.speed, undefined)
assert(r.sprint.turnRate >= 1 && r.sprint.turnRate <= 100_000 && r.sprint.recoveryMicros > 0n && r.sprint.recoveryMicros <= 1_000_000n)
assert.deepEqual(r.skills, {sprint:1, wallrun:3, feather:3}, 'a player\'s skills, the rest 0')
assert.deepEqual(r.sweep, {fixedSide:'rl'}, 'no shared sweep wind-up: each weapon times its own')
assert(r.counterActiveMicros > 0n && r.counterActiveMicros < r.counterWindupMicros, 'the creature\'s cut is short beside its tell')
assert.equal(r.primaryAction({x:0, z:0, equipment:'shield'}, creature(1, 0), ground), 3, 'a shield alone doesn\'t hit')
const bow = r.projectile({x:0, z:0, equipment:'bow'})
assert(bow && bow.speed > 0 && bow.range > 0 && bow.damage === 1 && bow.cooldownMicros > 0n)
assert.equal(bow.pierce ?? 0, 0, 'the plain bow stops at its first target')
assert.equal(r.projectile({x:0, z:0, equipment:'longbow'}).pierce, 1, 'the longbow passes through one')
assert.equal(r.projectile({x:0, z:0, equipment:'bow boots_leather'}), bow, 'boots don\'t change the bow')
assert.equal(r.projectile({x:0, z:0, equipment:'sword'}), undefined, 'swords don\'t shoot')
assert.equal(r.projectile({x:0, z:0, equipment:''}), undefined)
// Within what the engine flies (arrow.ts MAX_SPEED, MAX_RANGE, MAX_PIERCE, MAX_GRAVITY).
for (const equipment of ['bow', 'longbow', 'crossbow', 'scattergun', 'staff', 'wand', 'greatstaff', 'greatwand', 'sling', 'catapult']) {
  const s = r.projectile({x:0, z:0, equipment})
  assert(s.speed <= 120 && s.range <= 64 && (s.pierce ?? 0) <= 15 && s.gravity <= 100, equipment)
  assert.equal(r.items[equipment].equipment, equipment, `the ${equipment} item shoots as ${equipment}`)
  assert.equal(r.items[equipment].pierce ?? 0, s.pierce ?? 0, `item data and the shot agree on ${equipment} Pierce`)
}
// The crossbow: quicker, flatter and harder than an arrow, loaded before each shot. It never runs out.
const crossbow = r.projectile({x:0, z:0, equipment:'crossbow'})
assert(crossbow.speed > bow.speed && crossbow.gravity < bow.gravity && crossbow.damage > bow.damage)
assert(crossbow.loads > 0 && crossbow.loads < 1, 'whoever loads it walks slower, and still walks')
assert(['bow', 'longbow', 'staff', 'wand', 'sling', 'catapult'].every(equipment => r.projectile({x:0, z:0, equipment}).loads === undefined), 'nothing else is loaded')
const between = Number(crossbow.windupMicros + crossbow.cooldownMicros)
assert(between > Number(bow.cooldownMicros) && crossbow.damage / between < bow.damage / Number(bow.cooldownMicros), 'no more harm over time than the bow')
assert.equal(crossbow.kind, bow.kind); assert.equal(r.items.crossbow.worth, r.items.bow.worth, 'no archer swaps its bow for one')
assert.equal(r.items.crossbow.swing, undefined)
// The Scattershot: loaded the same way and for longer, several at a press, each no harder than an arrow and none far. It never runs out either.
const scattershot = r.projectile({x:0, z:0, equipment:'scattergun'})
assert(scattershot.windupMicros > crossbow.windupMicros, 'it takes longer to load than a crossbow')
assert(scattershot.loads > 0 && scattershot.loads < 1, 'whoever loads it walks slower, and still walks')
assert(scattershot.scatter.count > 1 && scattershot.scatter.spread > 0 && scattershot.damage === bow.damage && scattershot.range < bow.range)
assert(scattershot.scatter.count * scattershot.damage / Number(scattershot.windupMicros + scattershot.cooldownMicros) <= bow.damage / Number(bow.cooldownMicros), 'no more harm over time than the bow, with every one of them landing')
assert.equal(scattershot.kind, bow.kind); assert.equal(r.items.scattergun.worth, r.items.bow.worth, 'no archer swaps its bow for one'); assert.equal(r.items.scattergun.swing, undefined)
assert(['bow', 'longbow', 'crossbow', 'staff', 'wand', 'sling', 'catapult'].every(equipment => r.projectile({x:0, z:0, equipment}).scatter === undefined), 'nothing else scatters')
// The staff shoots by the same rules, straight, and mends where a bow hurts.
const staff = r.projectile({x:0, z:0, equipment:'staff'})
assert(Number.isInteger(staff.mends) && staff.mends > 0 && staff.damage === 0 && staff.gravity === 0)
for (const equipment of ['bow', 'longbow']) assert.equal(r.projectile({x:0, z:0, equipment}).mends, undefined, `the ${equipment} mends nobody`)
assert(staff.speed < bow.speed, 'its light is slow enough to watch, where an arrow is quick')
const {wards} = staff
assert(wards.kind !== 'mend' && Number.isInteger(wards.takes) && wards.takes >= 1 && wards.radius > 0 && wards.radius <= 6 && wards.seconds >= .25 && wards.seconds <= 30, 'the halo it leaves takes a little, near by, for a while')
for (const equipment of ['bow', 'longbow', 'wand', 'sling']) assert.equal(r.projectile({x:0, z:0, equipment}).wards, undefined, `the ${equipment} shelters nobody`)
const {veils} = staff
assert(![staff.kind, 'mend', wards.kind].includes(veils.kind) && veils.seconds >= .25 && veils.seconds <= 30, 'whom it mends goes unseen for a while')
// The wand shoots by the same rules too: a slow bolt that hits harder than an
// arrow and bursts, drawn as a kind of its own.
const wand = r.projectile({x:0, z:0, equipment:'wand'})
assert(wand.kind === 'arcane' && wand.mends === undefined && wand.damage > bow.damage && wand.speed < bow.speed && wand.cooldownMicros > bow.cooldownMicros)
assert(wand.burst.radius > 0 && wand.burst.radius <= 6 && Number.isInteger(wand.burst.damage) && wand.burst.damage >= 1 && wand.burst.damage < wand.damage, 'the burst is less than the bolt')
const {leaves} = wand
assert(leaves.kind !== wand.kind && leaves.damage >= 1 && leaves.damage < wand.damage && leaves.every >= 1 && leaves.every <= leaves.seconds && leaves.seconds <= 30 && leaves.radius <= 6, 'the sigil it leaves hurts less than the bolt, with time to step out')
const {reveals} = wand
assert(![wand.kind, leaves.kind].includes(reveals.kind) && reveals.radius > leaves.radius && reveals.radius <= 16 && reveals.seconds >= .25 && reveals.seconds <= 30, 'and it shows who is about, further round than it hurts')
for (const equipment of ['bow', 'longbow', 'sling']) assert.deepEqual([r.projectile({x:0, z:0, equipment}).veils, r.projectile({x:0, z:0, equipment}).reveals], [undefined, undefined], `the ${equipment} hides and shows nobody`)
for (const equipment of ['bow', 'longbow', 'staff', 'sling']) assert.equal(r.projectile({x:0, z:0, equipment}).leaves, undefined, `the ${equipment} leaves nothing`)
for (const equipment of ['bow', 'longbow', 'staff']) assert.equal(r.projectile({x:0, z:0, equipment}).burst, undefined, `the ${equipment} doesn't burst`)
// The siege sling alone breaks blocks, by the kind of its shot.
// The masters' greatstaff and greatwand are the same spells, stronger and no quicker.
const greatstaff = r.projectile({x:0, z:0, equipment:'greatstaff'}), greatwand = r.projectile({x:0, z:0, equipment:'greatwand'})
assert(greatstaff.mends > staff.mends && greatstaff.wards.takes > staff.wards.takes && greatstaff.damage === 0 && greatstaff.cooldownMicros === staff.cooldownMicros)
assert(greatwand.damage > wand.damage && greatwand.kind === wand.kind && greatwand.cooldownMicros === wand.cooldownMicros)
assert.deepEqual([greatwand.leaves, greatwand.reveals, greatwand.burst, greatstaff.veils, greatstaff.wards.radius], [wand.leaves, wand.reveals, wand.burst, staff.veils, staff.wards.radius], 'and look the same on the floor')
const sling = r.projectile({x:0, z:0, equipment:'sling'}), shots = ['bow', 'longbow', 'staff', 'wand', 'sling'].map(equipment => r.projectile({x:0, z:0, equipment}))
assert(sling.speed ** 2 / sling.gravity >= sling.range * .9, 'a stone can be thrown nearly as far as its range')
assert(shots.every(s => s === sling || s.cooldownMicros < sling.cooldownMicros), 'and is the slowest to follow up')
assert.deepEqual(Object.keys(r.breaks), [sling.kind]); assert.deepEqual(shots.filter(s => s.kind in r.breaks), [sling])
// A catapult throws the sling's stone, once its arm has been down for a while.
const {windupMicros, ...thrown} = r.projectile({x:0, z:0, equipment:'catapult'})
assert.deepEqual(thrown, sling); assert(windupMicros >= 500_000n && windupMicros < sling.cooldownMicros, 'long enough to see')
console.log('PASS sword reach, bows shoot, the longbow pierces one, the staff mends, hides and leaves a halo, the wand bursts, shows who is about and leaves a sigil, the sling and the catapult break walls')

// Placement and movement stay on open ground.
assert.deepEqual(r.initialEntity({x:0, z:0}, ground), creature(4, 0), 'skips the wall east of the start')
assert.equal(r.entityStep({x:4, z:0}, [{x:0, z:0}], ground), undefined, 'wall west and player level: it waits')
assert.deepEqual(r.entityStep({x:6, z:4}, [{x:0, z:0}, {x:6, z:1}], ground), {x:6, z:3}, 'heads for the nearest player')
assert.equal(r.entityStep({x:1, z:0}, [{x:0, z:0}], ground), undefined, 'already adjacent')
assert.equal(r.counterDamage({x:1, z:0}, {x:0, z:0}, ground), 1)
assert.equal(r.counterDamage({x:2, z:0}, {x:0, z:0}, ground), 0)
console.log('PASS creature placement, steps and counter hits')

// Choices. The old loadout picks and switches are refused: weapons come only
// from real kits, so nothing armed exists outside them.
for (const choice of [r.SWORD, r.BOW, r.USE_SWORD, r.USE_BOW, 5, 6])
  assert.equal(r.validLoadout(choice), false, `loadout pick ${choice} is refused`)
for (const loadout of [0, r.SWORD, r.BOW]) {
  assert.equal(r.equipmentFor(loadout, {x:0, z:0}), '', `a stale loadout ${loadout} carries no weapon`)
  for (const choice of [r.USE_SWORD, r.USE_BOW, 5, 6]) assert.equal(r.selectEquipment(loadout, choice), undefined)
}
assert.equal(r.encounterRequest(r.RECOVER), 'recover')
assert.equal(r.encounterRequest(r.NEXT), 'next')
assert.equal(r.encounterRequest(r.WORLD), 'world')
assert.equal(r.encounterRequest(r.SWORD), undefined)
assert.equal(r.USE_SWORD_BOOTS, undefined)
// A drawn kit weapon still fights as it did.
assert.deepEqual(r.primaryAction({x:0, z:0, equipment:'sword boots_leather'}, creature(1, 0), ground), {health:2, cooldownMicros:500_000n})
assert.equal(r.kitsOnly, true, 'the engine takes weapons only from kits')
console.log('PASS no loadout weapons, kits only, encounter choices')

// Items: every ground item is a known item on open ground, off the creature's
// row, and item data stays within what the engine accepts.
const placed = r.roomItems({x:0, z:0}, ground)
const usable = new Set(JSON.parse(readFileSync(new URL('world.json', import.meta.url), 'utf8')).usables.map(u => u.id))
assert.equal(placed.length, 23)
for (const p of placed) {
  assert(r.items[p.item] || usable.has(p.item), `unknown item ${p.item}`)
  assert(ground.walkable(p.x, p.z) && p.z > 0 && p.x >= 0, `${p.item} on open ground north-east of the start`)
}
assert.equal(new Set(placed.map(p => p.x + ',' + p.z)).size, placed.length, 'one item per cell')
assert.equal(placed.filter(p => p.item === 'sword').length, 2, 'a sword for each of two players')
assert.equal(placed.filter(p => p.item === 'shield').length, 2, 'and a shield each')
for (const item of ['mace', 'handaxe', 'battleaxe', 'katana']) assert(placed.some(p => p.item === item), `a ${item} on the ground`)
const blocked = {walkable: (x, z) => x === 5 && z === 7}
assert.deepEqual(r.roomItems({x:0, z:0}, blocked), [{item:'sword', x:5, z:7}], 'only open cells are used')
for (const [id, def] of Object.entries(r.items)) {
  for (const s of def.slots ?? []) assert(r.equipmentSlots.includes(s), `${id} names slot ${s}`)
  for (const stat of ['pierce', 'cleave', 'impact'])
    assert(def[stat] === undefined || (Number.isInteger(def[stat]) && def[stat] >= 0 && def[stat] <= 16), `${id} ${stat}`)
  if (def.dual) assert(def.hand === 'one' || def.hand === 'versatile', `${id} dual`)
}
assert.equal(r.items.quiver_basic.hand, undefined, 'the quiver is worn, never held')
assert.equal(r.items.bow.hand, 'two')
// The melee values JW gave: hand axes Pierce 1, battle axes up to 3 (and a
// wider arc), large swords 1, katanas 1; the mace adds 1 Impact; only the
// shield blocks.
assert.equal(r.items.handaxe.pierce, 1)
assert.equal(r.items.battleaxe.pierce, 3)
assert(r.items.battleaxe.cleave > 0, 'the battle axe has Cleave too')
assert.equal(r.items.greatsword.pierce, 1)
assert.equal(r.items.katana.pierce, 1)
assert.equal(r.items.sword.pierce ?? 0, 0, 'a plain sword stops on its first target')
assert.equal(r.items.sword.cleave ?? 0, 0, 'and sweeps the narrow arc')
assert.equal(r.items.mace.impact, 1)
for (const [id, def] of Object.entries(r.items)) {
  if (id !== 'mace') assert.equal(def.impact ?? 0, 0, `${id} adds no Impact`)
  assert.equal(!!def.block, id === 'shield', `${id} ${id === 'shield' ? 'blocks' : 'doesn\'t block'}`)
}
// Worth only says what an NPC would trade up to: every weapon has one, armour
// (looks only so far) and the shield none, so nobody trades for those.
for (const [id, def] of Object.entries(r.items)) {
  if (id === 'catapult') assert.equal(def.worth, 0, 'nobody wants one in hand: it is ridden')
  else if (def.equipment) assert(Number.isInteger(def.worth) && def.worth > 0 && def.worth <= 1000, `the ${id} is worth something`)
  else assert.equal(def.worth, undefined, `nobody trades for ${id}`)
}
assert(r.items.longbow.worth > r.items.bow.worth && r.items.katana.worth > r.items.sword.worth && r.items.sword.worth > r.items.knife.worth)
// What towns live on, by the unit: every resource there is, one item each, in the backpack only.
const units = Object.entries(r.items).filter(([, def]) => def.resource || def.stack || def.hundred)
assert.deepEqual(units.map(([id]) => id).sort(), ['cloth', 'fiber', 'food', 'gems', 'gold', 'metal', 'ore', 'stone', 'wood'])
for (const [id, def] of units) {
  assert.equal(def.resource, id, `the ${id} item is of ${def.resource}`)
  assert.equal(def.stack, id === 'gold' ? 1000 : 150, `how much ${id} fits one place`)
  assert.equal(def.hundred === undefined, id === 'gold', 'everything but gold has a price in gold')
}
// Metal is dearer than its ore and cloth than its fiber, or nobody would make them.
assert(r.items.metal.hundred > r.items.ore.hundred && r.items.cloth.hundred > r.items.fiber.hundred)
console.log('PASS ground items, slots, Pierce, Cleave, Impact, block and resource data')

// Everything somebody can hold takes a short while to bring to hand and a
// little less to put away: light ones quickest, two-handed ones slowest, all
// short enough for a fight. Nothing worn takes any.
const held = Object.keys(r.items).filter(id => r.items[id].hand && id !== 'catapult'), worn = Object.keys(r.items).filter(id => r.items[id].slots)
for (const id of held) {
  const {drawMicros, stowMicros} = r.items[id]
  assert(typeof drawMicros === 'bigint' && typeof stowMicros === 'bigint', `the ${id} takes time to draw and to stow`)
  assert(stowMicros >= 100_000n && stowMicros < drawMicros && drawMicros <= 700_000n, `the ${id}: 0.1 to 0.7 s, and quicker away than out`)
}
for (const id of [...worn, 'catapult']) assert(!('drawMicros' in r.items[id]) && !('stowMicros' in r.items[id]), `the ${id} is never drawn`)
for (const time of ['drawMicros', 'stowMicros']) {
  const of = ids => ids.map(id => ms(r.items[id][time]))
  assert(Math.max(...of(light)) < Math.min(...of(oneHanded)) && Math.max(...of(oneHanded)) < Math.min(...of(heavy)), `${time} follows the weight of the weapon`)
}
// Each of them has a row in the gear sounds for all that can happen to it, and
// one for whatever has none. A row without clips is a sound still to be made.
const gear = JSON.parse(readFileSync(new URL('../Assets/Resources/PrototypeNightGearSounds.json', import.meta.url)))
const inHand = ['draw', 'stow', 'swap'], carried = ['equip', 'unequip', 'move']
const wanted = [...inHand.flatMap(e => ['', ...held].map(id => e + ' ' + id)), ...carried.flatMap(e => ['', ...held, ...worn].map(id => e + ' ' + id))]
assert.deepEqual(gear.sounds.map(s => s.event + ' ' + s.item).sort(), wanted.sort(), 'one gear sound for each item and what happens to it')
const without = gear.sounds.filter(s => !s.clips.length)
console.log(`PASS draw and stow times, and a gear sound row for each item (${without.length} of ${gear.sounds.length} still without a clip)`)

// The sweep counts everything that fights, one point each, and lets the blade
// pass friendly NPCs.
const victim = (kind, stance = 'hostile') => ({kind, name:kind, stance, health:3, x:1, z:0})
assert.equal(r.sweepHit({x:0, z:0, equipment:'sword'}, victim('creature'), ground), 1)
assert.equal(r.sweepHit({x:0, z:0, equipment:'sword'}, victim('npc', 'hostile'), ground), 1)
assert.equal(r.sweepHit({x:0, z:0, equipment:'sword'}, victim('npc', 'neutral'), ground), 1)
assert.equal(r.sweepHit({x:0, z:0, equipment:'sword'}, victim('npc', 'friendly'), ground), undefined)
assert.equal(r.sweepHit({x:0, z:0, equipment:'sword'}, victim('player', 'player'), ground), 1)
// Placeholder reaction odds: legal (each 0 to 1, together at most 1) and more with
// a bigger share of current health. The engine adds Impact to what they come to, so
// they leave it out: odds that grew with it as well would count it twice.
const odds = (ratio, impact) => r.reactionOdds({ratio, impact, damage:1, health:3, cause:'swing', weapon:'sword'})
const total = o => o.flinch + o.stagger + o.knockdown
for (const ratio of [0, 1 / 3, 1 / 2, 1]) for (const impact of [0, 1, 2, 3, 16]) {
  const o = odds(ratio, impact)
  for (const v of Object.values(o)) assert(v >= 0 && v <= 1)
  assert(total(o) <= 1 + 1e-9, `odds at ${ratio}, ${impact} add past 1`)
}
assert.equal(total(odds(0, 0)), 0, 'no damage and no Impact: no reaction')
assert(total(odds(1 / 2, 0)) > total(odds(1 / 3, 0)), 'a bigger share of current health reacts more')
for (const ratio of [0, 1 / 3, 1]) assert.deepEqual(odds(ratio, 2), odds(ratio, 0), 'Impact is the engine\'s to add')
console.log('PASS sweep targets and placeholder reaction odds')

// Items playtest goals (their own list; the default list stays the towns'):
// event goals use only events the engine raises from what the server
// confirmed. There is no confirmed swing yet, so weapon use is an observation:
// no selection or refused attack can tick it.
const goals = JSON.parse(readFileSync(new URL('../Assets/Resources/PlaytestGoalsItems.json', import.meta.url)))
assert.equal(goals.milestone, 'items-and-kits')
assert.equal(JSON.parse(readFileSync(new URL('../Assets/Resources/PlaytestGoalsTowns.json', import.meta.url))).milestone, 'rival-towns')
// A town's land is a tower to the engine too, so the ledge goals name the lodge.
for (const goal of JSON.parse(readFileSync(new URL('../Assets/Resources/PlaytestGoalsLedges.json', import.meta.url))).goals.filter(g => /^world\.(region|storey)/.test(g.event ?? '')))
  assert(goal.where?.some(w => w.key === 'region' && w.value === 'lodge'), `${goal.id} would tick in a town`)
const confirmed = ['items.pickedUp', 'items.equipped', 'items.swapped', 'items.dropped', 'items.takenByOther']
for (const goal of goals.goals)
  if (goal.kind === 'event') assert(confirmed.includes(goal.event), `${goal.id} waits on ${goal.event}, which nothing confirms`)
assert.equal(goals.goals.find(goal => goal.id === 'use')?.kind, 'observation')
// Every item has a look, and every look is an item.
const looks = JSON.parse(readFileSync(new URL('../Assets/Resources/PrototypeNightItems.json', import.meta.url)))
assert.deepEqual(looks.items.map(item => item.id).sort(), [...Object.keys(r.items), ...usable].sort())
// The hint on screen knows everything there is to gather, and calls it what comes off it.
const pack = JSON.parse(readFileSync(new URL('./world.json', import.meta.url)))
const gathered = [...pack.towns.wood.trees.map(o => [o, 'wood']), [pack.towns.gold.mine, 'gold'], ...pack.towns.deposits.map(d => [d.object, d.resource])]
assert.deepEqual(looks.nodes.flatMap(n => n.objects.map(o => [o, n.item])).sort((a, b) => a[0] - b[0]), gathered.sort((a, b) => a[0] - b[0]))
// Combat goals, a list of their own: the default list stays the towns', and
// event goals tick only on what this game raises from server frames.
const combat = JSON.parse(readFileSync(new URL('../Assets/Resources/PlaytestGoalsCombat.json', import.meta.url)))
assert.equal(combat.milestone, 'melee-combat')
const raised = ['combat.swing', 'combat.reaction', 'combat.bash', 'combat.block']
for (const goal of combat.goals) {
  if (goal.kind === 'event') assert(raised.includes(goal.event), `${goal.id} waits on ${goal.event}, which nothing raises`)
  assert(!/Space/.test(goal.prompt) || /never|only jumps|doesn't/.test(goal.prompt), `${goal.id} asks for Space to fight`)
}
// One press swings and holding repeats, alternating whatever the movement, so
// the old goal (A and D force the side) is gone, and the list's version moved
// on so a pass saved against it can't count for the new one.
assert(combat.version >= 2, 'the combat list has a new version for press-to-swing')
assert(!combat.goals.some(g => g.id === 'alternate'), 'the old strafing-picks-the-side goal is gone')
assert(!combat.goals.some(g => /strafing picks|every swing goes/i.test(g.title + ' ' + (g.prompt ?? ''))), 'no goal says movement picks the side')
const tapHold = combat.goals.find(g => g.id === 'tap-hold-alternate')
assert(tapHold && /tap/i.test(tapHold.prompt) && /hold/i.test(tapHold.prompt) && /A and D/.test(tapHold.prompt) && /Let go/.test(tapHold.prompt),
  'the goal asks for a tap, a hold while switching strafe, then letting go')
for (const id of ['sword-contact', 'swing-miss', 'shield-raised', 'shield-bash', 'kick', 'knockback-wall', 'knockback-crowd', 'axe-pierce', 'tell-apart'])
  assert(combat.goals.some(g => g.id === id), `combat goals lack ${id}`)
// Tower stays the default list; the others are picked under the open panel, never in its place.
const chooser = readFileSync(new URL('../Assets/Scripts/PrototypeNightGoalLists.cs', import.meta.url), 'utf8')
const offered = [...chooser.matchAll(/\("(\w+)", "(\w+)"\)/g)].map(m => [m[1], m[2]])
assert.deepEqual(offered, [['Tower', 'PlaytestGoals'], ['Combat', 'PlaytestGoalsCombat'], ['Movement', 'PlaytestGoalsMovement'], ['Ledges', 'PlaytestGoalsLedges'], ['Landscape', 'PlaytestGoalsLandscape'], ['Towns', 'PlaytestGoalsTowns'], ['Riding', 'PlaytestGoalsRiding'], ['Items', 'PlaytestGoalsItems']], 'the lists offered, Tower first')
// Each offered list loads as the engine's PlaytestRun.Parse would take it, and
// has its own milestone, so the engine keeps each list's progress apart.
const milestones = new Set()
for (const [name, resource] of offered) {
  const list = JSON.parse(readFileSync(new URL(`../Assets/Resources/${resource}.json`, import.meta.url)))
  assert(readFileSync(new URL(`../Assets/Resources/${resource}.json.meta`, import.meta.url)), `${resource} is a Unity asset`)
  assert(list.format === 1 && list.milestone && list.version >= 1, `${name} needs format 1, a milestone and a version`)
  assert(list.goals.length >= 1 && list.goals.length <= 64, `${name} has 1 to 64 goals`)
  assert.equal(new Set(list.goals.map(g => g.id)).size, list.goals.length, `${name} goal ids are unique`)
  for (const g of list.goals) {
    assert(g.title && (g.kind === 'event' ? g.event : g.kind === 'observation' && !g.event), `${name} goal ${g.id} is a valid event or observation`)
  }
  assert(!milestones.has(list.milestone), `${name} shares a milestone with another offered list`)
  milestones.add(list.milestone)
}
// The five quick slot goals are on a list a tester can pick, and say where the first items are.
for (const id of ['quick-use', 'quick-offhand', 'quick-same-item', 'quick-recharge', 'quick-keys']) assert(goals.goals.some(g => g.id === id), `the offered items list lacks ${id}`)
assert.match(goals.goals.find(g => g.id === 'quick-use').prompt, /fresh one \(Play solo in the desktop app, or staging’s playtest room\)/, 'the first quick slot goal sends testers to a fresh room')
const movementList = JSON.parse(readFileSync(new URL('../Assets/Resources/PlaytestGoalsMovement.json', import.meta.url)))
for (const id of ['climb-tagged', 'climb-plain', 'climb-let-go', 'climb-others', 'ledge-catch', 'ledge-pull-peek', 'ledge-drop', 'ladder-top', 'ledge-others'])
  assert(movementList.goals.some(g => g.id === id), `the offered movement list lacks ${id}`)
// The landscape goals tick on ground a coast world really has, and the pack plays those worlds first.
const landscape = JSON.parse(readFileSync(new URL('../Assets/Resources/PlaytestGoalsLandscape.json', import.meta.url)))
for (const g of landscape.goals.filter(g => g.kind === 'event')) {
  assert(['world.biomeReached', 'world.viewDrawn'].includes(g.event), `${g.id} waits on ${g.event}, which nothing raises`)
  for (const w of g.where ?? []) assert(w.key === 'biome' && ['shallows', 'beach', 'hills', 'snow'].includes(w.value), `${g.id} waits on ${w.key} ${w.value}`)
}
assert.deepEqual(pack.seeds, [...pack.terrain.profile.seeds, 1337, 2718, 31415, 8086], 'the coast worlds come first and the four old worlds are still played')
// The ledge goals tick at the lodge, a building that is there, and on nothing else but a second player.
const ledges = JSON.parse(readFileSync(new URL('../Assets/Resources/PlaytestGoalsLedges.json', import.meta.url)))
for (const g of ledges.goals.filter(g => g.kind === 'event' && g.event !== 'room.shared')) {
  assert(['world.regionReached', 'world.regionEntered', 'world.storeyReached'].includes(g.event), `${g.id} waits on ${g.event}, which nothing raises`)
  assert(g.where?.some(w => w.key === 'region' && w.value === 'lodge'), `${g.id} would tick somewhere else`)
}
assert(pack.structures.some(s => s.name === 'lodge' && s.tower.storeys === 2), 'there is a lodge of two storeys to find')
// The towns goals tick on events the town notice raises, for towns and changes there are.
const townGoals = JSON.parse(readFileSync(new URL('../Assets/Resources/PlaytestGoalsTowns.json', import.meta.url)))
const notice = readFileSync(new URL('../Assets/Scripts/PrototypeNightTowns.cs', import.meta.url), 'utf8')
// It shows all a town can have in stock, and doesn't call what the server says nothing of none.
for (const name of [...new Set(['gold', 'wood', 'food', 'metal', ...pack.towns.deposits.map(d => d.resource)])]) assert(notice.includes(`{t.${name}}`), `the town notice leaves out ${name}`)
assert.match(notice, /t\.stocked\s*\? /, 'the town notice asks whether the server said what is in stock')
const raises = new Map([...notice.matchAll(/PlaytestEvents\.Raise\("([\w.]+)"([\s\S]*?)\);/g)].map(m => [m[1], [...m[2].matchAll(/\("(\w+)",/g)].map(f => f[1])]))
for (const g of townGoals.goals.filter(g => g.kind === 'event')) {
  assert(raises.has(g.event), `${g.id} waits on ${g.event}, which nothing raises`)
  for (const key of [...(g.where ?? []).map(w => w.key), ...(g.evidence ?? [])]) assert(raises.get(g.event).includes(key), `${g.id} needs ${key}, which ${g.event} doesn't carry`)
  for (const w of g.where ?? []) assert(w.key === 'town' ? pack.towns.towns.some(t => t.name === w.value) : w.key === 'change' && notice.includes(`"${w.value}"`), `${g.id} waits on ${w.key} ${w.value}`)
}
const bootstrap = readFileSync(new URL('../Assets/Scripts/PrototypeNightBootstrap.cs', import.meta.url), 'utf8')
assert(bootstrap.includes('PrototypeNightGoalLists.Install();') && !bootstrap.includes('PlaytestGoals.Install('),
  'the game installs the goals panel through the list chooser')
// Far land is drawn in this game's light: its materials exist and share the ground's sky colour.
const fogOf = name => readFileSync(new URL(`../Assets/Resources/${name}.mat`, import.meta.url), 'utf8').match(/_Fog: (\{.*\})/)[1]
for (const name of ['PrototypeNightDistant', 'PrototypeNightSea']) {
  assert(bootstrap.includes(`"${name}"`), `the game never asks for ${name}`)
  assert.equal(fogOf(name), fogOf('PrototypeNightGround'), `${name} fades into another colour than the ground`)
}
// A kick is force before harm: a stagger and a cell of throw at least, and more by the kick skill, 0 for players so far.
assert(r.bash.kick.impact >= 2 && r.bash.kick.impact > r.bash.kick.damage, 'a kick does more harm than it shoves')
assert.equal(r.bash.shield.foes, true, 'a shield bash passes people by')
assert.equal(r.skills.kick ?? 0, 0, 'players start with a kick skill')
// Falls: a jump on the level lands at 5.5 cells a second, well under what hurts, and the fastest anybody falls takes a player's whole health.
assert(5.5 < r.fall.safe && r.fall.safe < r.fall.full && r.fall.full === 20, 'a jump on the level hurts, or no fall can reach the worst')
assert.equal(r.fall.damage, 3, "the worst fall isn't a player's three health")
// A combat line and its goal evidence name the weapon the server swung.
const encounter = readFileSync(new URL('../Assets/Scripts/PrototypeNightEncounter.cs', import.meta.url), 'utf8')
const swung = encounter.slice(encounter.indexOf('void Swung('), encounter.indexOf('static void Forget('))
assert(swung.includes('var weapon = w.weapon;') && !swung.includes('Wielded'), 'a swing is reported under the drawn weapon, not the one that swung')
console.log('PASS playtest goals tick only on confirmed events, item looks match item data, per-weapon swing timing in weight order')
