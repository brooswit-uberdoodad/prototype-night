'use strict'
// Dedicated packaged main only. No system executables, CLI or legacy boot.
const fs=require('node:fs')
const path=require('node:path')
const os=require('node:os')
const crypto=require('node:crypto')
const {spawn}=require('node:child_process')
const {vault}=require('../developer-main.js')
const {loop,owned,vacant,transport}=require('./owned-transport.cjs')
const {claimProfile,signer,secure}=require('./private-profile.cjs')
const {claimLease,targets}=require('./portable-lease.cjs')
const runtimeHash=targets['linux-x64']
const helperHash='5c6f9c3ca291efd4c99fc9ef24e7cd2a040aa575056a36c260e0b2fc521fef44'
const check=ok=>{if(!ok)throw Error('Private child unavailable')}
function pinned(file,expected,executable=false){
  check(fs.realpathSync(file)===file)
  const fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW)
  try{
    const st=fs.fstatSync(fd)
    check(st.isFile() && st.size>0 && !(st.mode&0o022))
    if(!executable){
      check(st.size<8388608)
      const bytes=fs.readFileSync(fd)
      check(crypto.createHash('sha256').update(bytes).digest('hex')===expected)
      return bytes
    }
    check((st.mode&0o111) && !(st.mode&0o6000))
    const hash=crypto.createHash('sha256'), buf=Buffer.alloc(1048576)
    let n
    while((n=fs.readSync(fd,buf,0,buf.length,null)))hash.update(buf.subarray(0,n))
    check(hash.digest('hex')===expected)
    return st
  }finally{fs.closeSync(fd)}
}
function claimLinux({profile,runId,mode,pins,electron}){
  const {app,safeStorage}=electron
  const store=()=>vault({platform:process.platform,safeStorage})
  check(process.type==='browser' && app.isReady() && app.isPackaged &&
    process.platform==='linux' && process.arch==='x64' && process.getuid()!==0 &&
    /^[a-f0-9]{32}$/.test(runId) && (mode==='create'||mode==='reopen') &&
    profile===app.getPath('userData') && profile===path.join(app.getPath('temp'),'sv-playtest-'+runId))
  store()
  secure(profile,true)
  check(fs.statfsSync(profile).type===0x01021994 && Object.keys(os.networkInterfaces()).join()==='lo')
  const root=path.join(__dirname,'sidecar')
  const executable=path.join(root,'spacetimedb-standalone')
  const moduleBytes=pinned(path.join(root,'module.js'),pins.moduleSha256)
  const pin=pinned(executable,runtimeHash,true)
  pinned(path.join(__dirname,'local-child.cjs'),helperHash)
  const make=require('./local-child.cjs')
  const WS=require('ws')
  let server,child,inode
  function observe(port){
    if(!inode || owned(child,pin,inode,port)!==inode)return null
    const stamp={pid:child.pid,listener:inode}
    return port===undefined?stamp:{...stamp,acceptedPid:child.pid,peerPort:port}
  }
  const driver={
    target:'linux-x64',runtimeHash,
    reserve(){
      check(vacant())
      return claimProfile(profile,mode)
    },
    alive:()=>!!child && !child.killed && child.exitCode===null && child.signalCode===null,
    listener:()=>observe(),
    accepted:port=>observe(port),
    async start(slot){
      check(vacant())
      const now=fs.statSync(executable)
      check(now.ino===pin.ino && now.dev===pin.dev && now.ctimeMs===pin.ctimeMs)
      const keys=signer(slot,mode,store,JSON.stringify([runId,pins.profile,pins.database,pins.moduleSha256]))
      try{
        server=make({executable,dataDir:slot.data,
          allowed:(host,port)=>host===loop.host && port===loop.port && vacant(),
          probe:c=>owned(c,pin),
          spawn:(file,args,opts)=>{
            child=spawn(file,[...args,'--jwt-priv-key-path',keys.key,'--jwt-pub-key-path',keys.pub],
              {...opts,cwd:slot.root})
            return child
          }}).start(loop)
        await server.ready
        inode=owned(child,pin)
        check(inode)
        return observe()
      }finally{keys.clear()}
    },
    async stopAndConfirm(){
      if(server){
        await server.stop()
        check(child && (child.exitCode===0 || child.signalCode==='SIGTERM') && vacant())
      }
      return true
    }
  }
  return claimLease({profile,runId,mode,pins,electron,moduleBytes,driver,transport,WS})
}
module.exports={claimLinux,pinned,runtimeHash,helperHash}
