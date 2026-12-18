'use strict'
// Private Windows acceptance only. No default profile, fallback mode or launcher.
const path=require('node:path')
const fs=require('node:fs')
const {createHash}=require('node:crypto')

async function launch(electron,args){
  const match=args.length===1 && /^--private-solo=(create|reopen):([a-f0-9]{32})$/.exec(args[0])
  if(!match || process.type!=='browser' || process.platform!=='win32' ||
    process.arch!=='x64' || process.versions.electron!=='45.7.0' ||
    !electron.app.isPackaged || electron.app.isReady() ||
    __dirname!==path.join(process.resourcesPath,'app'))throw Error('Private Windows package only')
  const bytes=fs.readFileSync(path.join(__dirname,'solo-playtest.json'))
  if(createHash('sha256').update(bytes).digest('hex')!==
    'a7135f42593cad8cb636b6ee863bececc6717bb5d5fe16ca58e6bbd8540a6e5a')throw Error('Profile mismatch')
  const pins=Object.freeze(JSON.parse(bytes))
  return require('./playable/window.cjs').openDeveloperWindow({enabled:true,electron,pins,
    runId:match[2],windowsMode:match[1],web:path.join(__dirname,'web')})
}
if(process.type==='browser'){
  const electron=require('electron')
  launch(electron,process.argv.slice(1)).catch(()=>{
    process.stderr.write('Private Solo unavailable\n')
    electron.app.quit()
  })
}
module.exports={launch}
