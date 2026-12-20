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
assert.equal(r.primaryAction({x:0, z:0, equipment:'bow'}, creature(1, 0), ground), 3)
const bow = r.projectile({x:0, z:0, equipment:'bow'})
assert(bow && bow.speed > 0 && bow.range > 0 && bow.damage === 1 && bow.cooldownMicros > 0n)
assert.equal(bow.pierce ?? 0, 0, 'the plain bow stops at its first target')
assert.equal(r.projectile({x:0, z:0, equipment:'longbow'}).pierce, 1, 'the longbow passes through one')
assert.equal(r.projectile({x:0, z:0, equipment:'bow boots_leather'}), bow, 'boots don\'t change the bow')
assert.equal(r.projectile({x:0, z:0, equipment:'sword'}), undefined, 'swords don\'t shoot')
assert.equal(r.projectile({x:0, z:0, equipment:''}), undefined)
// Within what the engine flies (arrow.ts MAX_SPEED, MAX_RANGE, MAX_PIERCE, MAX_GRAVITY).
for (const equipment of ['bow', 'longbow']) {
  const s = r.projectile({x:0, z:0, equipment})
  assert(s.speed <= 120 && s.range <= 64 && (s.pierce ?? 0) <= 15 && s.gravity <= 100, equipment)
  assert.equal(r.items[equipment].equipment, equipment, `the ${equipment} item shoots as ${equipment}`)
  assert.equal(r.items[equipment].pierce ?? 0, s.pierce ?? 0, `item data and the shot agree on ${equipment} Pierce`)
}
console.log('PASS sword reach, bows shoot, the longbow pierces one')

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
assert.equal(placed.length, 13)
for (const p of placed) {
  assert(r.items[p.item], `unknown item ${p.item}`)
  assert(ground.walkable(p.x, p.z) && p.z > 0 && p.x >= 0, `${p.item} on open ground north-east of the start`)
}
assert.equal(new Set(placed.map(p => p.x + ',' + p.z)).size, placed.length, 'one item per cell')
assert.equal(placed.filter(p => p.item === 'sword').length, 2, 'a sword for each of two players')
const blocked = {walkable: (x, z) => x === 5 && z === 7}
assert.deepEqual(r.roomItems({x:0, z:0}, blocked), [{item:'sword', x:5, z:7}], 'only open cells are used')
for (const [id, def] of Object.entries(r.items)) {
  for (const s of def.slots ?? []) assert(r.equipmentSlots.includes(s), `${id} names slot ${s}`)
  for (const stat of ['pierce', 'cleave'])
    assert(def[stat] === undefined || (Number.isInteger(def[stat]) && def[stat] >= 0 && def[stat] <= 16), `${id} ${stat}`)
  if (def.dual) assert(def.hand === 'one' || def.hand === 'versatile', `${id} dual`)
}
assert.equal(r.items.quiver_basic.hand, undefined, 'the quiver is worn, never held')
assert.equal(r.items.bow.hand, 'two')
console.log('PASS ground items, slots, Pierce and Cleave data')

// Items playtest goals (their own list; the default list stays the tower's):
// event goals use only events the engine raises from what the server
// confirmed. There is no confirmed swing yet, so weapon use is an observation:
// no selection or refused attack can tick it.
const goals = JSON.parse(readFileSync(new URL('../Assets/Resources/PlaytestGoalsItems.json', import.meta.url)))
assert.equal(goals.milestone, 'items-and-kits')
assert.equal(JSON.parse(readFileSync(new URL('../Assets/Resources/PlaytestGoals.json', import.meta.url))).milestone, 'climbable-tower')
const confirmed = ['items.pickedUp', 'items.equipped', 'items.drawn', 'items.dropped', 'items.takenByOther']
for (const goal of goals.goals)
  if (goal.kind === 'event') assert(confirmed.includes(goal.event), `${goal.id} waits on ${goal.event}, which nothing confirms`)
assert.equal(goals.goals.find(goal => goal.id === 'use')?.kind, 'observation')
// Every item has a look, and every look is an item.
const looks = JSON.parse(readFileSync(new URL('../Assets/Resources/PrototypeNightItems.json', import.meta.url)))
assert.deepEqual(looks.items.map(item => item.id).sort(), Object.keys(r.items).sort())
console.log('PASS playtest goals tick only on confirmed events, item looks match item data')
