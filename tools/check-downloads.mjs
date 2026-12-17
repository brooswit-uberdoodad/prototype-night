// Offline comparison only. The release operator must supply an independent
// review digest, never a pin sourced from the matrix or the candidate files.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {createReadStream,readFileSync,realpathSync,lstatSync} from 'node:fs'
import {dirname,resolve} from 'node:path'
import {isDeepStrictEqual} from 'node:util'

const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const targets = ['win32-x64','linux-x64','darwin-arm64','darwin-x64']
const rowFields = ['bytes','filename','nativeAcceptance','notarization','sha256','signing','target','url']
const one = (rows,target) => {
  const found = Array.isArray(rows) ? rows.filter(row=>row?.target===target) : []
  return found.length===1 ? found[0] : null
}

async function present(path,row) {
  try {
    const stat = lstatSync(path)
    if (!stat.isFile() || stat.nlink!==1 || realpathSync(path)!==path || stat.size!==row.bytes) return false
    const hash = createHash('sha256')
    for await (const chunk of createReadStream(path)) hash.update(chunk)
    return hash.digest('hex')===row.sha256
  } catch { return false }
}

export async function checkDownloads(text,assembled,page,matrixFile,reviewFile,pin) {
  const evidence = readFileSync(reviewFile)
  assert.equal(sha(evidence),pin,'unexpected review receipt')
  const review = JSON.parse(evidence)
  const matrix = JSON.parse(readFileSync(matrixFile))
  const {product,sourceCommit,version} = JSON.parse(text)
  const webDigest = JSON.parse(readFileSync(resolve(assembled,'web.json'))).digest
  assert.equal(readFileSync(resolve(assembled,'index.html'),'utf8'),page,'wrong private landing')
  const identity = {product,sourceCommit,version,webDigest,identitySha256:sha(text)}
  // The separately measured Unity player version is not just productVersion in HTML.
  assert.deepEqual(review.browser,{...identity,unityVersion:version},'wrong browser receipt')
  const sameBuild = Object.entries(identity).every(([k,v])=>matrix?.[k]===v)
  const results = []
  for (const target of targets) {
    const row = one(matrix?.downloads,target)
    const proof = one(review.archives,target)
    const suffix = target==='linux-x64'?'.tar.gz':'.zip'
    // No caller-provided URLs or flags escape through the report. The exact
    // proposed row (including relative URL) must match the scanned archive.
    const ok = sameBuild && row && proof && isDeepStrictEqual(Object.keys(row).sort(),rowFields) &&
      isDeepStrictEqual(proof,{target,row,sourceCommit,identitySha256:identity.identitySha256,
        webDigest,unityVersion:version,packageVersion:version}) &&
      row.signing==='verified' && row.nativeAcceptance==='verified' &&
      row.notarization===(target.startsWith('darwin-')?'verified':'not-applicable') &&
      typeof row.filename==='string' && /^[A-Za-z0-9_-][A-Za-z0-9._-]*$/.test(row.filename) &&
      row.filename.endsWith('-'+version+'-'+target+suffix) &&
      typeof row.url==='string' && /^\/(?:[A-Za-z0-9_-]+\/)+[A-Za-z0-9._-]+$/.test(row.url) &&
      row.url.split('/').includes(sourceCommit) && row.url.endsWith('/'+row.filename) &&
      Number.isSafeInteger(row.bytes) && row.bytes>0 &&
      typeof row.sha256==='string' && /^[a-f0-9]{64}$/.test(row.sha256) &&
      await present(resolve(dirname(matrixFile),row.filename),row)
    results.push({target,status:ok?'matched':'unavailable'})
  }
  return {...identity,publishable:false,results}
}
