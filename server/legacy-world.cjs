// The retired dungeon/ruin/camp are regression fixtures only. This creates a
// disposable pack for historical tests requiring their exact geometry.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path')
module.exports = file => {
  const pack = JSON.parse(fs.readFileSync(file, 'utf8'))
  if (!pack.structures.some(s => s.groundOnly)) return file
  const legacy = require('./fixtures/legacy-structures.json')
  const byId = new Map(legacy.structures.map(s => [s.id,s]))
  pack.structures = pack.structures.map(s => byId.get(s.id) ?? s)
  pack.tilesets = {...pack.tilesets,...legacy.tilesets}
  pack.spawnLists = {...pack.spawnLists,...legacy.spawnLists}
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'pn-legacy-fixture-'))
  process.on('exit', () => fs.rmSync(dir,{recursive:true,force:true}))
  const target = path.join(dir,'world.json')
  fs.writeFileSync(target,JSON.stringify(pack))
  return target
}
