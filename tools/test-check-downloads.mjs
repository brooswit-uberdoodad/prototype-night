// Real versioned Web input; synthetic local archive bytes, never executable.
import {createHash} from 'node:crypto'
import {mkdtempSync,readFileSync,writeFileSync,unlinkSync,symlinkSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {checkDownloads} from './check-downloads.mjs'

const [engine,fixture,...previous] = process.argv.slice(2).map(p=>resolve(p))
const root = mkdtempSync(join(tmpdir(),'match-'))
const sha = data=>createHash('sha256').update(data).digest('hex')
const entry = fileURLToPath(new URL('./private-version.mjs',import.meta.url))
const source=join(fixture,'fixture-only.json'), identity=join(fixture,'identity.json')
const assembled=join(fixture,'pair/browser'), text=readFileSync(identity,'utf8')
const cli=(action,...args)=>execFileSync(process.execPath,[entry,engine,source,action,identity,assembled,...args],{encoding:'utf8'})
const page=cli('browser')
const {product,version,sourceCommit}=JSON.parse(text)
const receipt=readFileSync(join(fixture,'version-receipt.json'))
assert.equal(sha(receipt),'a4e60571e28266d0783af9312d4d524e6ca109b7100c9fcdaca0699191f1eca2')
const {webDigest,identitySha256,landingSha256}=JSON.parse(receipt)
assert.equal(sha(page),landingSha256)
assert.equal(sha(text),identitySha256)
const common={product,sourceCommit,version,webDigest,identitySha256}
const targets=['win32-x64','linux-x64','darwin-arm64','darwin-x64']
const matrixFile=join(root,'matrix.json'), reviewFile=join(root,'review.json')
const put=(p,v)=>{const s=JSON.stringify(v);writeFileSync(p,s);return sha(s)}
const file=row=>join(root,row.filename)
const bytes=target=>Buffer.from('inert test: '+target)
const downloads=targets.map(target=>{
  const filename='fixture-'+version+'-'+target+(target==='linux-x64'?'.tar.gz':'.zip')
  const row={target,filename,url:'/fixture/'+sourceCommit+'/'+filename,
    bytes:bytes(target).length,sha256:sha(bytes(target)),nativeAcceptance:'verified',
    signing:'verified',notarization:target.startsWith('darwin-')?'verified':'not-applicable'}
  writeFileSync(file(row),bytes(target))
  return row
})
const matrix={...common,downloads}
const review={browser:{...common,unityVersion:version},
  archives:downloads.map(row=>{
    const {version:packageVersion,staticVoid}=JSON.parse(cli(row.target))
    const {target,sourceCommit,identitySha256,webDigest}=staticVoid
    return {target,row,identitySha256,sourceCommit,webDigest,unityVersion:version,packageVersion}
  })}
const pin=put(reviewFile,review)
put(matrixFile,matrix)
const result=JSON.parse(cli('check-downloads',matrixFile,reviewFile,pin))
const matched=r=>r.results.filter(i=>i.status==='matched').map(i=>i.target)
assert.deepEqual(matched(result),targets)
assert.equal(result.publishable,false)
assert(!JSON.stringify(result).includes('/fixture/'))
for(const old of previous){
  const unavailable=JSON.parse(cli('check-downloads',old,reviewFile,pin))
  assert.deepEqual(matched(unavailable),[])
  console.log('PASS prior manifest unavailable:',old)
}
let checks=0
async function expect(m,r,want){
  put(matrixFile,m)
  const answer=await checkDownloads(text,assembled,page,matrixFile,reviewFile,put(reviewFile,r))
  assert.deepEqual(matched(answer),want)
  checks++
}
for(const key of ['product','webDigest','identitySha256','version','sourceCommit'])
  await expect({...matrix,[key]:'old'},review,[])
for (let i=0;i<4;i++){
  const target=targets[i],want=targets.filter(t=>t!==target),row=downloads[i]
  const mutate=(list,p)=>list.map((v,k)=>i===k?{...v,...p}:v)
  for(const p of [{sha256:'a'.repeat(64)},{bytes:12},{url:'/stale/'+row.filename},{target:'other'}])
    await expect({...matrix,downloads:mutate(downloads,p)},review,want)
  for(const p of [{sourceCommit:'b'.repeat(40)},{unityVersion:'1.0'},{packageVersion:'0.1.0'},{identitySha256:'old'},{webDigest:'old'}])
    await expect(matrix,{...review,archives:mutate(review.archives,p)},want)
  for(const p of [{signing:'not-verified'},{nativeAcceptance:'not-verified'},{url:'//elsewhere/'+row.filename},
    {sourceCommit:'b'.repeat(40)},{version:'0.1.0-preview.1'},
    ...(target.startsWith('darwin-')?[{notarization:'not-verified'}]:[])]){
    await expect({...matrix,downloads:mutate(downloads,p)},
       {...review,archives:mutate(review.archives,{row:{...row,...p}})},want)
  }
  await expect({...matrix,downloads:[...downloads,row]},review,want)
  await expect(matrix,{...review,archives:[...review.archives,review.archives[i]]},want)
  await expect({...matrix,downloads:downloads.filter(d=>d!==row)},review,want)
  const data=bytes(target);data[0]^=1
  writeFileSync(file(row),data)
  await expect(matrix,review,want)
  unlinkSync(file(row))
  await expect(matrix,review,want)
  symlinkSync(file(downloads[(i+1)%4]),file(row))
  await expect(matrix,review,want)
  unlinkSync(file(row))
  writeFileSync(file(row),bytes(target))
}
await assert.rejects(checkDownloads(text,assembled,page,matrixFile,reviewFile,'wrong'),/unexpected review/)
await assert.rejects(checkDownloads(text,assembled,page,matrixFile,reviewFile,
  put(reviewFile,{...review,browser:{...review.browser,unityVersion:'1.0'}})),/wrong browser/)
console.log('PASS',version,targets,'synthetic matches;',checks+2,'refusal checks; no links')
