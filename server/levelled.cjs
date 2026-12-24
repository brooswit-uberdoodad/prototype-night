// The world pack as rooms begun before natural land have it: without the seeds of towns.natural, so every town
// stands on ground levelled for it, inside its square wall. Rooms in use stay on that for good, and what towns
// cost there, how they raid and how long it takes is to stay as it is. server/natural.test.cjs plays the new land.
//   const world = require('./levelled.cjs')(path.join(game, lock.world))   the path of such a pack
'use strict'
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

module.exports = file => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pn-levelled-')), to = path.join(dir, 'world.json')
  process.on('exit', () => fs.rmSync(dir, {recursive: true, force: true}))
  fs.writeFileSync(to, JSON.stringify(levelled(JSON.parse(fs.readFileSync(file, 'utf8')))))
  return to
}
const levelled = module.exports.levelled = pack => {
  const natural = new Set(pack.towns.natural?.seeds), {profile} = pack.terrain
  pack.seeds = pack.seeds.filter(s => !natural.has(s)); profile.seeds = profile.seeds.filter(s => !natural.has(s))
  delete pack.towns.natural; delete pack.towns.ring.land
  return pack
}
