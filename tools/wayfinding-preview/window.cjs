// Writes the 3x3 chunk window a new host sees at spawn (cell 0,0 of room alpha),
// generated offline by the locked Static Void world server code with this
// game's world pack and tile catalog: the same chunks the server streams.
//   source ci/engine.sh DIR   # the locked engine and its node_modules
//   NODE_PATH="$STATIC_VOID_SDK_ROOT" node tools/wayfinding-preview/window.cjs DIR OUT.json [SEED_INDEX]
'use strict'
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const ts = require('typescript')
const [engine, out, index = '0'] = process.argv.slice(2)
if (!engine || !out) throw Error('usage: window.cjs ENGINE_DIR OUT.json [SEED_INDEX]')
const game = path.resolve(__dirname, '../..')
const lock = JSON.parse(fs.readFileSync(path.join(game, 'staging/static-void-package.lock.json'), 'utf8'))
const {stage} = require(path.resolve(engine, 'network/world/stage.cjs'))
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'wayfinding-'))
stage(work, {rules: path.join(game, lock.rules), world: path.join(game, lock.world), catalog: path.join(game, lock.tiles)})
const program = ts.createProgram([work + '/src/survey.ts'],
  {strict: true, skipLibCheck: true, target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, outDir: work + '/js'})
const errors = ts.getPreEmitDiagnostics(program)
if (errors.length) throw Error(ts.formatDiagnostics(errors, {getCanonicalFileName: f => f, getCurrentDirectory: () => work, getNewLine: () => '\n'}))
program.emit()
const survey = require(work + '/js/survey.js')
const room = 'alpha', seed = survey.seedFor(room, Number(index))
const chunks = survey.windowFor({roomId: room, x: 0, z: 0}).map(r => JSON.parse(survey.materialize(room, seed, r.cx, r.cz)))
fs.writeFileSync(out, JSON.stringify({roomId: room, x: 0, z: 0, seed, chunks}))
const keeps = chunks.flatMap(c => c.regions).filter(r => r.name === 'keep')
console.log(`seed ${seed}: ${chunks.length} chunks, keep at ${JSON.stringify(keeps[0] ?? null)}`)
