// Pass the private C# test executable and a fresh compiled gallery rules directory.
import {execFileSync} from 'node:child_process'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const require=createRequire(import.meta.url)
const [exe,dir]=process.argv.slice(2)
const {primaryAction}=require(resolve(dir,'rules.js'))
const {seed,safe}=require(resolve(dir,'grid.js'))
assert.equal(seed,20262426)
const actual=execFileSync(process.env.UNITY_MONO+'/bin/mono',[exe],
  {encoding:'utf8',maxBuffer:2**21}).trim().split(/\r?\n/)
const floor=[]
for(let y=0;y<24;y++)for(let x=0;x<24;x++)if(safe(x,y))floor.push({x,y,id:x+y*24})
assert.equal(floor.length,145)
let i=0, corners=0
const counts={clear:0,wall:0,far:0,close:0}
for(const role of [2,3])for(const a of floor)for(const b of floor){
  if(a.id===b.id)continue
  const equipment=role===2?'Bow':'Spark'
  const result=primaryAction({...a,equipment},{...b,health:4})
  const eligible=(result.health??result)<4
  const dx=Math.abs(a.x-b.x),dy=Math.abs(a.y-b.y)
  const reason=eligible?'clear':dx+dy>5?'far':dx+dy===1?'close':'wall'
  assert.equal(actual[i++],[role,a.id,b.id,reason].join(','))
  counts[reason]++
  if(reason==='wall'&&dx===1&&dy===1)corners++
}
assert.equal(i,actual.length)
assert(corners>0&&Object.values(counts).every(n=>n>0))
console.log('PASS gallery sight vs authoritative primaryAction',i,counts,{corners})
