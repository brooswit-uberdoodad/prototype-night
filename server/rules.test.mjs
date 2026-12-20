// node --experimental-strip-types server/rules.test.mjs
import assert from 'node:assert/strict'
import * as r from './rules.ts'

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
