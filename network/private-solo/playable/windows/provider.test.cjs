'use strict'
// Pass a cross-compiled helper path. Read it as data only. No real spawn,
// socket, Windows vault, profile, or OS impersonation.
const test=require('node:test')
const assert=require('node:assert/strict')
const {EventEmitter}=require('node:events')
const {compileFunction}=require('node:vm')
const {readFileSync}=require('node:fs')
const {createHash}=require('node:crypto')
const path=require('node:path').win32
const {createRequire}=require('node:module')
const binary=readFileSync(process.argv[2])
const listener='01db001000000001'
const stamp='72 '+listener
const socket=()=>({remoteAddress:'127.0.0.1',localAddress:'127.0.0.1',remotePort:3000,localPort:50001})
function fixture(){
  const f={available:true,held:false,drained:true,log:[],exit:0,ack:'STOPPED',image:binary}
  const child=Object.assign(new EventEmitter(),{stdin:new EventEmitter(),stdout:new EventEmitter(),exitCode:null,signalCode:null})
  const reply=s=>child.stdout.emit('data',Buffer.from(s))
  child.stdin.destroy=()=>{f.log.push('aborted')}
  child.stdin.write=line=>{
    f.log.push(line.trim())
    queueMicrotask(()=>{
      if(line==='STOP\n'){
        if(f.ack)reply(f.ack+'\n')
        child.exitCode=f.exit
        child.emit('close',f.exit,null)
      }else reply((f.answer??('OWN '+stamp+' '+line.trim()))+'\n')
    })
  }
  const proc={type:'browser',platform:'win32',arch:'x64',versions:{electron:'45.7.0'},resourcesPath:'C:\\package\\resources'}
  const helper=path.join(proc.resourcesPath,'private-solo','lease-win.exe')
  const runId='a'.repeat(32), temp='C:\\temp', profile=path.join(temp,'sv-playtest-'+runId)
  const root=path.join(profile,'private-gameplay-v1')
  const safeStorage={isEncryptionAvailable:()=>f.available,
    encryptString:s=>Buffer.from(f.plain?s:'ciphertext'),decryptString:()=>f.badDecrypt?'wrong':'private-solo-v1'}
  const electron={app:{isReady:()=>true,isPackaged:true,getPath:k=>k==='temp'?temp:profile},safeStorage}
  const profileStore={reserve(p,m,h){
    assert.deepEqual([p,m,h],[profile,'reopen',helper])
    f.log.push('reserve');f.held=true
    return {root,current:()=>f.held,unlock(){f.log.push('unlock');f.held=false},
      openSigner(){f.log.push('signer');return {clear(){f.log.push('clear');return true}}},
      stage(){throw Error('not fresh')},commit(){f.log.push('committed');return true}}
  }}
  const hooks={
    'node:path':path,
    'node:fs':{realpathSync:{native:x=>x},lstatSync:()=>({isFile:()=>true,nlink:1,size:f.image.length}),
      readFileSync:p=>{assert.equal(p,helper);return f.image}},
    'node:child_process':{spawn(file,args,opts){
      assert.equal(file,helper)
      assert.deepEqual(args,[])
      assert.deepEqual(opts,{cwd:root,stdio:['pipe','pipe','ignore'],shell:false,windowsHide:true,env:{}})
      f.log.push('spawn')
      queueMicrotask(()=>{reply('REA');reply('DY '+stamp+'\n')})
      return child
    }},
    '../owned-transport.cjs':{transport:({verify})=>{f.verify=verify;return {drained:()=>f.drained,cancel(){}}}}
  }
  function load(file){
    const mod={},local=createRequire(require.resolve(file))
    compileFunction(readFileSync(require.resolve(file),'utf8'),['require','process','module'])(
      name=>hooks[name]??local(name),proc,mod)
    return mod.exports
  }
  hooks['../portable-lease.cjs']=load('../portable-lease.cjs')
  const {claimWindows}=load('./provider.cjs')
  const moduleBytes=Buffer.from('fixture')
  const pins={database:'private',profile:'solo-gameplay-dev-v1',moduleSha256:createHash('sha256').update(moduleBytes).digest('hex')}
  return Object.assign(f,{proc,child,claim:(overrides={})=>claimWindows({enabled:true,profile,runId,mode:'reopen',
    moduleBytes,pins,electron,profileStore,...overrides})})
}

test('verified helper pin and real common lease; no credentials or address on control pipe',async()=>{
  const f=fixture(),lease=f.claim()
  lease.prepare()
  assert(await lease.startOwned())
  assert.deepEqual(f.log,['reserve','signer','spawn','clear','0'])
  assert.equal(await f.verify({...socket(),remoteAddress:'10.1.2.3'}),false)
  assert.equal(await f.verify({...socket(),localAddress:'0.0.0.0'}),false)
  f.answer='PENDING'
  assert.equal(await f.verify(socket()),false)
  f.answer=undefined
  assert.deepEqual(await Promise.all([f.verify(socket()),f.verify({...socket(),localPort:50002})]),[true,true])
  assert.deepEqual(f.log.slice(5),['50001','50001','50002'])
  await assert.rejects(lease.stopOwned())
  assert(await lease.commitEncrypted(Buffer.from('opaque')))
  f.drained=false
  await assert.rejects(lease.stopOwned())
  f.drained=true
  assert(await lease.stopOwned())
  assert.deepEqual(f.log.slice(-4),['committed','0','STOP','unlock'])
  assert.equal(f.held,false)
})
test('disabled/unsupported hosts, missing store, absent or bad vault cannot start',()=>{
  const f=fixture()
  assert.throws(()=>f.claim({enabled:false}))
  assert.throws(()=>f.claim({profileStore:null}))
  f.proc.arch='arm64';assert.throws(()=>f.claim())
  f.proc.arch='x64';f.proc.type='renderer';assert.throws(()=>f.claim())
  f.proc.type='browser';f.available=false;assert.throws(()=>f.claim())
  f.available=true;f.plain=true;assert.throws(()=>f.claim().prepare())
  f.plain=false;f.badDecrypt=true;assert.throws(()=>f.claim().prepare())
  assert.deepEqual(f.log,[])
})
test('vault loss or altered helper fails before signer and spawn',async()=>{
  for(const which of ['image','vault']){
    const f=fixture(),lease=f.claim()
    lease.prepare()
    if(which==='image')f.image=Buffer.from('other')
    else f.available=false
    await assert.rejects(lease.startOwned())
    assert(await lease.abortStart())
    assert.deepEqual(f.log,['reserve','unlock'])
  }
})
test('wrong child, listener, peer, malformed/duplicate response or late exit cannot attest a socket',async()=>{
  for(const line of ['OWN 73 '+listener+' 50001','OWN 72 01db001000000002 50001',
    'OWN '+stamp+' 50002','OWN '+stamp+' 0','OWN '+stamp+' 50001\nSTOPPED','X'.repeat(65)]){
    const f=fixture(),lease=f.claim()
    lease.prepare()
    assert(await lease.startOwned())
    f.answer=line
    await assert.rejects(f.verify(socket()))
    assert.equal(lease.current(),false)
    assert(f.held)
  }
  const f=fixture(),lease=f.claim()
  lease.prepare();assert(await lease.startOwned())
  const pending=f.verify(socket())
  f.child.emit('close',0,null)
  await assert.rejects(pending)
  assert(f.held)
})
test('EOF, wrong final acknowledgement or nonzero exit never releases the slot',async()=>{
  for(const [ack,exit] of [[null,0],['READY',0],['STOPPED',1]]){
    const f=fixture(),lease=f.claim()
    lease.prepare()
    assert(await lease.startOwned())
    assert(await lease.commitEncrypted(Buffer.from('opaque')))
    f.ack=ack;f.exit=exit
    await assert.rejects(lease.stopOwned())
    await assert.rejects(lease.stopOwned())
    assert(f.held)
    assert.equal(f.log.filter(s=>s==='STOP').length,1)
  }
})

test('bounded startup and exit: silence or STOPPED without process exit cannot succeed',async()=>{
  const mod={}, timers=new Map()
  compileFunction(readFileSync(require.resolve('./protocol.cjs'),'utf8'),
    ['module','setTimeout','clearTimeout'])(mod,
    (fn,ms)=>{timers.set(ms,fn);return ms},id=>timers.delete(id))
  for(const phase of ['ready','exit']){
    const child=Object.assign(new EventEmitter(),{stdin:new EventEmitter(),stdout:new EventEmitter(),
      exitCode:null,signalCode:null})
    let aborted=false
    child.stdin.destroy=()=>{aborted=true}
    child.stdin.write=line=>{
      assert.equal(line,'STOP\n')
      child.stdout.emit('data',Buffer.from('STOPPED\n'))
    }
    const watcher=mod.exports.supervise(child)
    if(phase==='ready'){
      timers.get(13500)()
      await assert.rejects(watcher.ready)
    }else{
      child.stdout.emit('data',Buffer.from('READY '+stamp+'\n'))
      await watcher.ready
      const pending=watcher.stop()
      await new Promise(r=>setImmediate(r))
      timers.get(5500)()
      assert.equal(await pending,false)
    }
    assert.equal(watcher.alive(),false)
    assert.equal(aborted,true)
    assert.equal(timers.size,0)
  }
})
