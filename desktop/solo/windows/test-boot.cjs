'use strict'
const fs=require('node:fs'),path=require('node:path').win32,vm=require('node:vm')
const assert=require('node:assert/strict'),{EventEmitter}=require('node:events')
const bytes=Buffer.from('fixture')
const helperSha256=require('node:crypto').createHash('sha256').update(bytes).digest('hex')
const root='C:\\Private Games\\resources'
function fixture(valid=true){
  let called=0,stops=0
  const child=Object.assign(new EventEmitter(),{pid:11,stdin:new EventEmitter(),stdout:new EventEmitter()})
  child.stdin.end=()=>{stops++;queueMicrotask(()=>child.emit('exit',0))}
  const opts={'node:path':path,'node:fs':{lstatSync:()=>({isFile:()=>true}),realpathSync:{native:f=>f},readFileSync:()=>valid?bytes:Buffer.alloc(0)},
    './windows.json':{helperSha256},'node:child_process':{spawn:(exe,args,options)=>{
      assert.equal(exe,root+'\\app\\sidecar\\solo-host.exe')
      assert(!options.shell&&options.windowsHide&&args.length===0)
      assert.deepEqual(Object.keys(options.env),['SystemRoot'])
      called++;return child
    }}}
  const m={}
  vm.runInNewContext(fs.readFileSync(__dirname+'/boot.cjs','utf8'),{
    module:m,require:k=>opts[k]??require(k),__dirname:root+'\\app',setTimeout,clearTimeout,
    process:{platform:'win32',arch:'x64',env:{SystemRoot:'C:\\Windows'},resourcesPath:root}})
  assert.throws(()=>m.exports({isPackaged:false}))
  const runtime=m.exports({isPackaged:true})
  assert.throws(()=>runtime.start('127.0.0.1'))
  assert.equal(called,0)
  return {child,runtime,stops:()=>stops}
}
async function run(){
  assert.throws(()=>fixture(false).runtime.start())
  for(const mode of ['ready','cancel','bad','exit']){
    const {child,runtime,stops}=fixture()
    const op=runtime.start()
    if(mode==='ready'){
      child.stdout.emit('data',Buffer.from('RE'))
      child.stdout.emit('data',Buffer.from('ADY\n'))
      await op.ready
      await Promise.all([op.stop(),op.stop()])
      assert.equal(stops(),1)
    }else{
      if(mode==='bad')child.stdout.emit('data',Buffer.from('oops'))
      if(mode==='exit')child.emit('exit',1)
      if(mode==='cancel')await op.stop()
      await assert.rejects(op.ready)
      assert.equal(await op.exited,mode!=='exit')
    }
  }
  console.log('PASS mocked Windows IPC: packaged path, digest gate, no args/PATH, split READY, malformed/early exit, stop and cancellation')
}
run().catch(e=>{console.error(e);process.exitCode=1})
