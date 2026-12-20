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

// Bow: straight line, in range, nothing solid between.
assert.deepEqual(r.primaryAction({x:0, z:5, equipment:'bow'}, creature(5, 5), ground), {health:2, cooldownMicros:1_000_000n})
assert.equal(r.primaryAction({x:0, z:0, equipment:'bow'}, creature(5, 0), ground), 3, 'the wall at (3,0) blocks the arrow')
assert.equal(r.primaryAction({x:0, z:5, equipment:'bow'}, creature(7, 5), ground), 3, 'out of range')
assert.equal(r.primaryAction({x:0, z:0, equipment:'bow'}, creature(2, 2), ground), 3, 'not in a straight line')
console.log('PASS sword reach, bow line of sight, walls block arrows')

// Placement and movement stay on open ground.
assert.deepEqual(r.initialEntity({x:0, z:0}, ground), creature(4, 0), 'skips the wall east of the start')
assert.equal(r.entityStep({x:4, z:0}, [{x:0, z:0}], ground), undefined, 'wall west and player level: it waits')
assert.deepEqual(r.entityStep({x:6, z:4}, [{x:0, z:0}, {x:6, z:1}], ground), {x:6, z:3}, 'heads for the nearest player')
assert.equal(r.entityStep({x:1, z:0}, [{x:0, z:0}], ground), undefined, 'already adjacent')
assert.equal(r.counterDamage({x:1, z:0}, {x:0, z:0}, ground), 1)
assert.equal(r.counterDamage({x:2, z:0}, {x:0, z:0}, ground), 0)
console.log('PASS creature placement, steps and counter hits')

// Choices.
assert(r.validLoadout(r.SWORD) && r.validLoadout(r.BOW) && !r.validLoadout(r.USE_BOW))
assert.equal(r.equipmentFor(r.BOW, {x:0, z:0}), 'bow')
assert.equal(r.selectEquipment(r.SWORD, r.USE_BOW), 'bow')
assert.equal(r.selectEquipment(0, r.USE_BOW), undefined)
assert.equal(r.encounterRequest(r.RECOVER), 'recover')
assert.equal(r.encounterRequest(r.NEXT), 'next')
assert.equal(r.encounterRequest(r.WORLD), 'world')
assert.equal(r.encounterRequest(r.SWORD), undefined)
// Placeholder boots: worn after the weapon, and the weapon still decides the attack.
assert.equal(r.selectEquipment(r.SWORD, r.USE_SWORD_BOOTS), 'sword boots_leather')
assert.equal(r.selectEquipment(r.SWORD, r.USE_BOW_BOOTS), 'bow boots_leather')
assert.equal(r.selectEquipment(r.BOW, r.USE_BOW), 'bow', 'the plain choice takes the boots off')
assert.equal(r.encounterRequest(r.USE_SWORD_BOOTS), undefined)
assert.deepEqual(r.primaryAction({x:0, z:0, equipment:'sword boots_leather'}, creature(1, 0), ground), {health:2, cooldownMicros:500_000n})
assert.deepEqual(r.primaryAction({x:0, z:5, equipment:'bow boots_leather'}, creature(5, 5), ground), {health:2, cooldownMicros:1_000_000n})
console.log('PASS loadouts, equipment and encounter choices')

// Items: every ground item is a known item on open ground, off the creature's
// row, and item data stays within what the engine accepts.
const placed = r.roomItems({x:0, z:0}, ground)
assert.equal(placed.length, 12)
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
