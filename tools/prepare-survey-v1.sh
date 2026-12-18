#!/usr/bin/env bash
# Source-only companion to build-survey-v1.sh. No network, player or database.
set -euo pipefail
umask 077
[[ $# == 5 && -d $4 && $5 == /* ]] || { echo "usage: bash tools/prepare-survey-v1.sh GAME_GIT ENGINE_GIT MODULE_DIR SDK_NODE_MODULES FRESH_ABS_OUT" >&2; exit 64; }
tools=$(cd "$(dirname "$0")" && pwd)
game=8b14346925adf66e1fc0491a2197ddfae82922fa
engine=c0dd2a076ce88c8518cff43114664ca1b404cf8e
pkg=Packages/com.brooswit.staticvoid
check() { printf '%s  %s\n' "$1" "$2" | sha256sum --strict --status -c -; }
check b5d5897e9c751a312a0fb4a2d882a5c2905ce9297f0e02d4f246ddb2d91b553e "$3/dist/bundle.js"
check 4e6c07572eda9b296b7da687ddbe24a61e6c2663f6f62c45bbc039608bf27063 "$3/js/observeV1.js"
check 5743627f157c677da1980781850483fe8a8c4ebc6934b0bf101bdc9339bada35 "$3/package-lock.json"
mkdir -- "$5"
p=$5/Project
s=$5/selected
mkdir "$p" "$s" "$5/web"
git --no-replace-objects -C "$1" archive "$game" Assets Packages ProjectSettings | tar -xf - -C "$p"
git --no-replace-objects -C "$2" archive "$engine" \
  "$pkg"/Runtime/{GridReplay,StreamedWorld}.cs{,.meta} "$pkg/Samples~/WorldSurvey" \
  tools/world/live/{SurveyController.cs,SurveyV1.jslib,index.html,bridge.mjs} | tar -xf - -C "$s"
cp "$s/$pkg"/Runtime/* "$p/$pkg/Runtime/"
cp -R "$s/$pkg/Samples~/WorldSurvey" "$p/Assets/"
mkdir -p "$p/Assets/Plugins/WebGL" "$p/Assets/WebGLTemplates/SurveyV1"
for name in Tiles.json Survey.shader; do
  mv "$p/Assets/WorldSurvey/$name"{,.meta} "$p/Assets/Resources/"
done
check f65a4b9f718edd04c5921717a5632ac65dbd0ff7cc75577b929830c9e078a10e "$p/Assets/Resources/Tiles.json"
live=$s/tools/world/live
cp "$live/SurveyController.cs" "$p/Assets/"
cp "$live/SurveyV1.jslib" "$p/Assets/Plugins/WebGL/"
cp "$live/index.html" "$p/Assets/WebGLTemplates/SurveyV1/"
cp "$live/bridge.mjs" "$5/web/"
(cd "$p" && git apply --whitespace=error "$tools/survey-v1.patch")
# Use only the generated Survey API, its observers and the server build's
# locked npm inputs. Read as data, never import or execute vendor code.
node - "$3" "$4" "$5/web/overlay" <<'NODE'
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto')
const [mod, sdk, out] = process.argv.slice(2)
const hash = b => crypto.createHash('sha256').update(b).digest('hex')
function verify(files, pin) {
  const listing = Object.keys(files).sort().map(n => hash(files[n])+'  '+n+'\n').join('')
  if (hash(listing) !== pin) throw Error('Survey overlay inventory mismatch')
}
const clients = ['index','join_room_reducer','join_room_v_1_reducer','move_intent_reducer',
  'move_intent_v_1_reducer','my_chunks_table','my_position_table','my_position_v_1_table','observe','observeV1']
const base = 'base64-js/index.js', stable = 'safe-stable-stringify/index.js', browser = 'spacetimedb/dist/index.browser.mjs'
const src = {}, files = {}, vendor = 'vendor/spacetimedb-2.8.3/'
for (const name of [...clients.map(n => 'js/'+n+'.js'),base,stable,browser]) {
  const file = path.join(name.startsWith('js/') ? mod : sdk, name)
  if (!fs.lstatSync(file).isFile()) throw Error('Expected regular file: '+name)
  src[name] = fs.readFileSync(file)
}
verify(src, '65b4c18a0a983fdf07cb005ae1f387a5b8e63c7dec6a341fb965fbe71dd802ae')
// Same browser import rewrites as Static Void fcd8aa9 tools/build-network-overlay.mjs.
for (const n of clients) {
  files['network/client/'+n+'.js'] = src['js/'+n+'.js'].toString()
    .replaceAll('from "spacetimedb"', 'from "../../'+vendor+'index.browser.mjs"')
    .replace(/from "(\.\/[a-z0-9_]+)"/g,'from "$1.js"')
}
files[vendor+'index.browser.mjs'] = src[browser].toString()
  .replaceAll("from 'base64-js'", "from './base64-js.mjs'")
  .replaceAll("from 'safe-stable-stringify'", "from './safe-stable-stringify.mjs'")
files[vendor+'base64-js.mjs'] = src[base].toString().replace(/^'use strict'\n\n/, '')
  .replace(/^exports\.(byteLength|toByteArray|fromByteArray) = .*\n/gm, '') + '\nexport { byteLength, toByteArray, fromByteArray };\n'
files[vendor+'safe-stable-stringify.mjs'] = src[stable].toString().replace(/^'use strict'\n\n/, '')
  .replace(/\/\/ @ts-expect-error[^\n]*\nexports\.(stringify|configure) = .*\n/g, '')
  .replace(/module\.exports = stringify\n/, '') + '\nexport { stringify, configure };\nexport default stringify;\n'
verify(files, 'e2bac4c7ee53dff4b508de7cc5990f3adb6ef5e85822c45943076cff3d9c14f4')
for (const [name, bytes] of Object.entries(files)) {
  const file = path.join(out, name)
  fs.mkdirSync(path.dirname(file), {recursive:true})
  fs.writeFileSync(file, bytes, {flag:'wx'})
}
NODE
echo "Private source only: Project (-prototypeNightChannel survey-v1), web/ beside future index.html."
echo "Use only a fresh isolated survey-fixture DB, never a dungeon DB or the general gateway."
