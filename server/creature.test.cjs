// node server/creature.test.cjs ENGINE_CHECKOUT
// The creature by the tower, in the room recorded on staging before it had a body (server/saved, read and never written):
//   1. It is where it was, as hurt as it was, and stays so until somebody is there for it to go after.
//   2. It gets its body on the spot it stood on. Saved again and opened again it is the same creature, body and all.
//   3. From then on it falls, and is landed on, as a player is by this game's rules.
// The engine's own creature-body.test.cjs has the rest: walls, throws, who is in whose way.
'use strict'
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), {gunzipSync} = require('node:zlib')
const {open, pack} = require('./saved-room.cjs')
const [, , engine] = process.argv, game = path.join(__dirname, '..'), dir = path.join(__dirname, 'saved'), KEY = 'creature:alpha'
assert(engine, 'usage: node server/creature.test.cjs ENGINE_CHECKOUT')
const notes = []
for (const file of fs.readdirSync(dir).filter(f => f.endsWith('.json.gz'))) {
  const saved = JSON.parse(gunzipSync(fs.readFileSync(path.join(dir, file)))), [was] = saved.tables.entity
  assert(was.health > 0 && !saved.tables.entityBody, 'a live creature from before it had a body')
  let w = open(engine, game, saved)
  const row = () => ({...w.db.entity.roomId.find('alpha')}), body = () => w.db.entityBody.roomId.find('alpha')
  const turn = () => { w.clock += 1_000_000n; w.api.entityTurn(w.timer(w.clock), {clock: w.db.entityClock.roomId.find('alpha')}) }
  const resume = spot => { const p = w.player(), last = () => w.db.lastTile.identity; p.timestamp.microsSinceUnixEpoch = w.clock; w.api.leave(p); if (spot) last().update({...last().find(p.sender), ...spot, feet: 0, feetSeed: 0n}); w.api.joinRoom(p, {roomId: 'alpha', intent: 'resume'}); return p }

  // ---- 1. As it was ----
  assert.deepEqual(row(), was)
  resume(); assert.deepEqual(row(), was, 'its player is back'); w.run(1); turn(); assert.deepEqual(row(), was, 'and its turn has come')

  // ---- 2. Its body, kept ----
  const here = {roomId: 'alpha', x: was.x, z: was.z, y: 0, vy: 0, crouch: false, grip: 0}
  assert.deepEqual({...body()}, here)
  const again = JSON.parse(JSON.stringify(pack(w))); w = open(engine, game, again); assert.deepEqual([row(), {...body()}], [was, here], 'saved and opened again')

  // ---- 3. Down it comes, as a player does ----
  const p = resume({x: was.x - 2, z: was.z}), who = p.sender, me = () => w.db.motion.identity.find(who), {BODY} = w.from('walk')
  // Its cell and its body, together: the body counts only on the cell the row has.
  const cell = at => ({x: at.x ?? was.x, z: was.z})
  const put = (at, health) => {
    w.db.player.identity.update({...w.db.player.identity.find(who), ...cell(at), health}); w.db.explorer.identity.update({...w.db.explorer.identity.find(who), ...cell(at), downUntil: 0n})
    w.db.motion.identity.update({...me(), x: was.x, z: was.z, vy: 0, crouch: false, grip: 0, ...at}); w.db.hitState.key.delete('player:' + who.toHexString())
  }
  const set = (at, health) => { w.db.entity.roomId.update({...row(), ...cell(at), health}); w.db.entityBody.roomId.update({...here, ...at}); for (const t of ['hitState', 'toppled']) w.db[t].key.delete(KEY) }
  const walk = () => { for (let i = 0; i < 200 && me().vy; i++) { w.clock += 50_000n; p.timestamp.microsSinceUnixEpoch = w.clock; w.api.stepIntent(p, {sequence: me().sequence + 1, mx: 0, mz: 0, act: 0}) } assert.equal(me().vy, 0, 'down') }
  const HEALTH = 20, SLIP = -1 / 4096, took = []
  for (const y of [1, 3, 4, 6, 9]) {
    set({x: was.x + 5}, HEALTH); put({y, vy: SLIP}, HEALTH); walk(); const mine = HEALTH - w.db.player.identity.find(who).health
    put({x: was.x + 5}, HEALTH); set({y, vy: SLIP}, HEALTH); w.db.toppled.insert({key: KEY, roomId: 'alpha', who: ''}); w.run(10, () => !body().vy)
    assert.deepEqual([body().vy, body().y, HEALTH - row().health], [0, 0, mine], 'from ' + y + ' as a player'); took.push(mine)
  }
  assert(took[0] === 0 && took.at(-1) > 0, 'a low one is free, a high one is not')
  // A player on its head: they are unhurt, it goes down.
  set({}, HEALTH); put({y: 6 + BODY, vy: SLIP}, HEALTH); walk()
  assert.equal(w.db.player.identity.find(who).health, HEALTH); assert(row().health < HEALTH); assert.equal(w.db.hitState.key.find(KEY).state, 'knockdown')
  notes.push(`${file}: at ${was.x},${was.z} with ${was.health} health as saved, its body on that spot, falls from 1 3 4 6 9 cubes take ${took.join(' ')} off it as off a player, and it goes down under one`)
}
assert(notes.length)
console.log('PASS creature: ' + notes.join('; '))
