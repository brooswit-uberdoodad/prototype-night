// Private, offline entry. Trusted inputs are provided by the build operator.
// No approval, release action, platform binary or download URLs are produced.
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

const [engine, observation, action, manifest, assembled, ...extra] = process.argv.slice(2)
const game = {project:'prototype-night', product:'Prototype Night', base:'0.1.0'}
const source = JSON.parse(readFileSync(observation,'utf8'))
const {buildIdentity,readBuild,buildMetadata} = await import(
  pathToFileURL(resolve(engine,'tools/build-identity.mjs')))
if (!action || (action === 'check-downloads' ? extra.length !== 3 : extra.length))
  throw Error('expected ENGINE OBSERVATION ACTION [MANIFEST [ASSEMBLED]] [MATRIX REVIEW REVIEW_SHA256]')
if (action === 'manifest' && !manifest) {
  process.stdout.write(buildIdentity(game, source))
} else {
  const text = readFileSync(manifest,'utf8')
  if (action === 'unity' && !assembled) {
    process.stdout.write(readBuild(game,source,text).version)
  } else if (action === 'check-downloads') {
    const {checkDownloads} = await import('./check-downloads.mjs')
    const page = buildMetadata(game,source,text,assembled,'browser')
    const result = await checkDownloads(text,assembled,page,...extra)
    process.stdout.write(JSON.stringify(result,null,2)+'\n')
  } else {
    process.stdout.write(buildMetadata(game,source,text,assembled,action))
  }
}
