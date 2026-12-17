'use strict'
// node network/test-interrupted-solo.cjs ENGINE PRIVATE_SCRATCH
// All profiles are newly created children of a private test root. No desktop,
// vault, DB, signer generation or real save. A marker is just opaque test data.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const vm=require('node:vm')
const test=require('node:test')
const [engine,scratch]=process.argv.slice(2)
const storage=fs.readFileSync(path.resolve(engine,'network/private-solo/playable/private-profile.cjs'),'utf8')
const entry=fs.readFileSync(path.join(__dirname,'solo-developer-entry.cjs'),'utf8')
const config=fs.readFileSync(path.join(__dirname,'solo-playtest.json'))
const root=fs.mkdtempSync(path.join(fs.realpathSync(scratch),'slot-test-'))
const profile=id=>path.join(root,'sv-playtest-'+id)
const prepare=id=>fs.mkdirSync(profile(id),{mode:0o700})
const marker=Buffer.from('A:tile=7,6;HP=2;Hammer;seq=17')
const dummy=n=>Buffer.alloc(32,n)
const file=(p,data)=>fs.writeFileSync(p,data,{mode:0o600,flag:'wx'})

// Re-load the storage module and launcher on each attempt; the only shared
// state is the scratch tree. Only the explicit requested profile is passed.
function load(){
  const mod={exports:{}}
  vm.compileFunction(storage,['module','require'])(mod,require)
  return mod.exports
}
async function attempt(id,mode){
  const store=load(),offers=[],errors=[]
  let claims=0,slot
  const hooks={
    electron:{app:{isPackaged:true,quit(){}},dialog:{
      showMessageBoxSync(o){offers.push(o.buttons[0]);return 0},
      showErrorBox(title,body){errors.push(body)}
    }},
    'node:fs':{readFileSync:p=>{assert.equal(p,'/resources/app/solo-playtest.json');return config}},
    'node:path':path,'node:crypto':require('node:crypto'),
    './playable/private-profile.cjs':store,
    './playable/window.cjs':{async openDeveloperWindow({runId,claim}){
      assert.equal(runId,id)
      return claim({runId,profile:profile(runId)})
    }},
    './playable/linux-child.cjs':{claimLinux(scope){
      claims++
      assert.equal(scope.profile,profile(id))
      assert.equal(scope.mode,mode)
      slot=store.claimProfile(scope.profile,scope.mode)
    }}
  }
  vm.compileFunction(entry,['module','require','process','__dirname'])({exports:{}},key=>{
    assert(Object.hasOwn(hooks,key))
    return hooks[key]
  },{type:'browser',resourcesPath:'/resources',argv:['private','--private-solo='+mode+':'+id]},'/resources/app')
  await new Promise(resolve=>setImmediate(resolve))
  return {offers,errors,claims,slot}
}

const a='a'.repeat(32)
prepare(a)
{
  const first=load().claimProfile(profile(a),'create')
  file(first.root+'/signer.sealed',dummy(1))
  first.stage(dummy(2))
  file(first.data+'/marker',marker)
  first.commit(dummy(3))
  first.unlock()
}
async function refuse(id,mode){
  const result=await attempt(id,mode)
  assert.deepEqual(result.offers,[],mode+' must not be advertised')
  assert.equal(result.claims,0)
  assert.equal(result.slot,undefined)
  assert.equal(result.errors.length,1)
  assert.match(result.errors[0],/Do not delete/)
  assert(!result.errors[0].includes(id))
}
test('new slot offered only while empty; a late reservation still blocks the actual writer',async()=>{
  const b='b'.repeat(32)
  prepare(b)
  await refuse(b,'reopen')
  const menu=load()
  assert(menu.canOfferSlot(profile(b),'create'))
  assert(!menu.canOfferSlot(profile(b),'reset'))
  const fresh=await attempt(b,'create')
  assert.deepEqual(fresh.offers,['New game'])
  assert.equal(fresh.claims,1)
  assert.throws(()=>menu.claimProfile(profile(b),'create'))
  assert.throws(()=>menu.claimProfile(profile(b),'reopen'))
  await refuse(b,'create')
  assert(fresh.slot.current())
})
test('a pending write without a live lease is not a resumable record',async()=>{
  for(const [id,name] of [['c','enrolling.sealed'],['d','next.sealed']]){
    const label=id.repeat(32)
    prepare(label)
    const dir=profile(label)+'/private-gameplay-v1'
    fs.mkdirSync(dir,{mode:0o700})
    fs.mkdirSync(dir+'/data',{mode:0o700})
    for(const record of ['owner.sealed','signer.sealed',name])file(dir+'/'+record,dummy(7))
    await refuse(label,'reopen')
    await refuse(label,'create')
    assert(!fs.existsSync(dir+'/in-use'))
    assert.deepEqual(fs.readFileSync(dir+'/'+name),dummy(7))
  }
})
for(const [index,cut] of ['reservation','pending enrollment','committed but still locked'].entries()){
  test('abrupt exit after '+cut+' leaves A intact and B unavailable',async()=>{
    const b=String(index+1).repeat(32)
    prepare(b)
    {
      const abandoned=load().claimProfile(profile(b),'create')
      if(index>0){
        file(abandoned.root+'/signer.sealed',dummy(4))
        abandoned.stage(dummy(5))
      }
      if(index===2)abandoned.commit(dummy(6))
      // Drop every handle without unlock, abortStart or termination callbacks.
    }
    const dir=profile(b)+'/private-gameplay-v1'
    const lock=fs.statSync(dir+'/in-use').ino
    for(const mode of ['reopen','create','reopen']){
      assert.throws(()=>load().claimProfile(profile(b),mode))
      await refuse(b,mode)
      assert.equal(fs.statSync(dir+'/in-use').ino,lock)
      assert.equal(fs.existsSync(dir+'/owner.sealed'),index===2)
      if(index===1)assert.deepEqual(fs.readFileSync(dir+'/enrolling.sealed'),dummy(5))
      if(index===2)assert.deepEqual(fs.readFileSync(dir+'/owner.sealed'),dummy(6))
    }
    await refuse(a,'create')
    const good=await attempt(a,'reopen')
    assert.deepEqual(good.offers,['Resume game'])
    assert.equal(good.claims,1)
    assert.deepEqual(good.slot.blob,dummy(3))
    assert.deepEqual(fs.readFileSync(good.slot.data+'/marker'),marker)
    await refuse(a,'reopen')
    good.slot.unlock()
  })
}
