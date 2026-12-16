'use strict'
// Test the actual game entry + engine window source without executing any
// packaged dependency, Electron, native guard, or gameplay code.
const assert=require('node:assert/strict')
const {compileFunction}=require('node:vm')
const test=require('node:test')
const fs=require('node:fs')
const path=require('node:path')
const {createRequire}=require('node:module')
const {EventEmitter}=require('node:events')
const appRoot=path.resolve(process.argv[2])
const resourcesPath=path.dirname(appRoot)
const code=path.join(appRoot,'playable')
const id='b'.repeat(32), profile=path.join('/stub','sv-playtest-'+id)
const opt=mode=>'--private-solo='+mode+':'+id
function fixture(){
  const events=[]
  const proc={type:'browser',platform:'win32',arch:'x64',resourcesPath,versions:{electron:'45.7.0'}}
  const f={events,proc}
  const app=Object.assign(new EventEmitter(),{
    isPackaged:true,isReady:()=>!!f.ready,getPath:k=>k==='temp'?'/stub':profile,
    setPath:(k,p)=>{assert.equal(p,profile);events.push(k)},
    requestSingleInstanceLock:()=>true,whenReady(){f.ready=true;events.push('ready')}
  })
  const electron={app,protocol:{registerSchemesAsPrivileged([scheme]){
    assert.equal(scheme.scheme,'staticvoid')
    assert(scheme.privileges.secure && !scheme.privileges.corsEnabled)
  }},BrowserWindow:class{
    constructor({webPreferences:p}){
      assert(p.sandbox && p.contextIsolation && p.webSecurity && !p.nodeIntegration && !p.devTools)
      assert.equal(p.partition,'sv-playtest-'+id)
      this.webContents=Object.assign(new EventEmitter(),{
        setWindowOpenHandler(fn){assert.deepEqual(fn(),{action:'deny'})},
        session:{setPermissionRequestHandler(){},setPermissionCheckHandler(){},protocol:{handle(){}}}
      })
    }
    loadURL(url){assert.equal(url,'staticvoid://app/index.html?solo=1');events.push('load')}
    show(){events.push('visible')}
  }}
  const raw=readFile=>fs.readFileSync(readFile)
  const ws={}
  const hooks={
    'node:fs':{...fs,readFileSync:file=>path.basename(file)===f.corrupt?Buffer.from('other'):raw(file)},
    './main.cjs':{install(opts){assert.equal(opts.lease,'guarded');events.push('installed')}},
    './client/index.js':{},spacetimedb:{},ws,
    './windows/profile.cjs':{prepareProfile(o){
      assert(!f.ready && o.enabled && o.app===app && o.runId===id)
      events.push('prepare:'+o.mode)
      return f.deny?'other':profile
    }},
    './windows/provider.cjs':{claimProtectedWindows(o){
      assert(f.ready && o.enabled && o.runId===id && o.profile===profile && o.WS===ws)
      assert.equal(o.pins.moduleSha256,'50f2ad292d8512bd21c8f652f2e0bf58ca4b534d3cf0665dc05aa0dc143fc14c')
      assert(o.moduleBytes.equals(raw(path.join(resourcesPath,'private-solo/module.js'))))
      events.push('claim:'+o.mode)
      return 'guarded'
    }}
  }
  function load(file){
    const mod={},local=createRequire(file)
    const only=name=>Object.hasOwn(hooks,name)?hooks[name]:require('node:'+({ 'node:path':'path','node:crypto':'crypto' }[name]??'denied'))
    only.resolve=local.resolve
    compileFunction(raw(file).toString(),['process','require','module','__dirname'])(proc,only,mod,path.dirname(file))
    return mod.exports
  }
  hooks['./playable/window.cjs']=load(path.join(code,'window.cjs'))
  // Suppress automatic Electron startup; invoke its identical launch function.
  proc.type='test'
  const {launch}=load(path.join(appRoot,'solo-windows-entry.cjs'))
  proc.type='browser'
  f.call=args=>launch(electron,args)
  return f
}
test('explicit create/reopen prepare a protected profile before ready and claim after ready',async()=>{
  for(const mode of ['create','reopen']){
    const f=fixture()
    await f.call([opt(mode)])
    assert.deepEqual(f.events,['prepare:'+mode,'userData','sessionData','ready','claim:'+mode,'installed','load','visible'])
  }
})
test('plain launch, other targets, extra args, altered pins, missing ACL proof cannot create a window',async()=>{
  for(const args of [[],[opt('reset')],[opt('create'),'more'],['--private-solo=create:../']]){
    const f=fixture()
    await assert.rejects(f.call(args))
    assert.deepEqual(f.events,[])
  }
  for(const corrupt of ['solo-playtest.json','module.js','web.json','client.sha256']){
    const f=fixture()
    f.corrupt=corrupt
    await assert.rejects(f.call([opt('create')]))
    assert.deepEqual(f.events,[])
  }
  const denied=fixture()
  denied.deny=true
  await assert.rejects(denied.call([opt('reopen')]))
  assert.deepEqual(denied.events,['prepare:reopen'])
  const other=fixture()
  other.proc.platform='linux'
  await assert.rejects(other.call([opt('create')]))
  assert.deepEqual(other.events,[])
})
