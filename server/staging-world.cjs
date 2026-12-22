// The world pack of staging's own server module: server/world.json, plus the
// playtest room. The game's pack leaves the room out, so the module that
// production, the desktop apps and the stand-alone servers run refuses it.
// node server/staging-world.cjs OUT_FILE   writes the pack for one build (ci/build-server.sh)
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const game = path.join(__dirname, '..')
const pack = JSON.parse(fs.readFileSync(path.join(game, JSON.parse(fs.readFileSync(path.join(game, 'staging/static-void-package.lock.json'), 'utf8')).world), 'utf8'))
if ('playtest' in pack) throw Error("The game's own world pack must not mention playtest: production, the desktop apps and the stand-alone servers run it")
const {format, ...rest} = pack
module.exports.write = file => fs.writeFileSync(file, JSON.stringify({format, playtest:true, ...rest}, null, 1) + '\n')
if (require.main === module) {
  if (!process.argv[2]) throw Error('usage: node server/staging-world.cjs OUT_FILE')
  module.exports.write(process.argv[2])
}
