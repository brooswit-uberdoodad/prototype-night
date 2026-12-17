'use strict'
// Only the entry script and checked-in public build configuration are read.
const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const vm=require('node:vm')
const path=require('node:path')
const entry=fs.readFileSync(path.join(__dirname,'solo-developer-entry.cjs'),'utf8')
const config=fs.readFileSync(path.join(__dirname,'solo-playtest.json'))
const label='a'.repeat(32)
const request=mode=>'--private-solo='+mode+':'+label
async function exercise(args,choice,missing=false){
  const events=[],errors=[],dialogs=[]
  const electron={app:{isPackaged:true,quit:()=>events.push('quit')},dialog:{
    showMessageBoxSync(o){events.push('menu');dialogs.push(o);return choice},
    showErrorBox(title,body){errors.push({title,body})}
  }}
  const mocks={
    electron,'node:path':path,'node:crypto':require('node:crypto'),
    'node:fs':{readFileSync(file){
      assert.equal(file,'/resources/app/solo-playtest.json')
      events.push('config')
      return config
    }},
    './playable/window.cjs':{async openDeveloperWindow({runId,claim}){
      if(missing)throw Error('private details')
      return claim({runId})
    }},
    './playable/private-profile.cjs':{canOfferSlot:()=>true},
    './playable/linux-child.cjs':{claimLinux({runId,mode}){
      assert.equal(runId,label)
      events.push(mode)
    }}
  }
  vm.compileFunction(entry,['module','require','process','__dirname'])({exports:{}},key=>{
    assert(Object.hasOwn(mocks,key))
    return mocks[key]
  },{type:'browser',resourcesPath:'/resources',argv:['private',...args]},'/resources/app')
  await new Promise(done=>setImmediate(done))
  assert(!JSON.stringify([dialogs,errors]).includes(label))
  assert(!JSON.stringify(errors).includes('private details'))
  return {events,errors,dialogs}
}

test('only the selected action or Cancel is available before claim',async()=>{
  for(const mode of ['create','reopen']){
    const {events,errors,dialogs}=await exercise([request(mode)],0)
    assert.deepEqual(events,['config','menu',mode])
    assert.deepEqual(errors,[])
    assert.deepEqual(dialogs[0].buttons,[mode==='create'?'New game':'Resume game','Cancel'])
    assert.equal(dialogs[0].cancelId,1)
    assert.equal(dialogs[0].defaultId,1)
    for(const answer of [1,-1,undefined]){
      const cancel=await exercise([request(mode)],answer)
      assert.deepEqual(cancel.events,['config','menu','quit'])
      assert.deepEqual(cancel.errors,[])
    }
  }
})
test('reset, mixed or missing selection cannot open a slot; unavailable profile is actionable',async()=>{
  for(const args of [[],[request('reset')],[request('create'),request('reopen')]]){
    const result=await exercise(args,0)
    assert.deepEqual(result.events,['quit'])
    assert.match(result.errors[0].body,/Reset is not supported/)
  }
  const failed=await exercise([request('reopen')],0,true)
  assert.deepEqual(failed.events,['config','quit'])
  assert.match(failed.errors[0].body,/original session.*keyring.*Do not recreate/)
})
