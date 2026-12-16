'use strict'
// Only for a separately assembled, unpacked private Linux playtest app.
const path=require('node:path')
const fs=require('node:fs')
const {createHash}=require('node:crypto')
function playtest(args){
  const match=args.length===1 && /^--private-solo=(create|reopen):([a-f0-9]{32})$/.exec(args[0])
  if(!match)throw Error('Private Solo not selected')
  return {mode:match[1],runId:match[2]}
}
async function launch(electron,args){
  const {mode,runId}=playtest(args)
  if(process.type!=='browser' || !electron.app.isPackaged ||
    __dirname!==path.join(process.resourcesPath,'app'))throw Error('Private package only')
  const bytes=fs.readFileSync(path.join(__dirname,'solo-playtest.json'))
  if(createHash('sha256').update(bytes).digest('hex')!==
    'a7135f42593cad8cb636b6ee863bececc6717bb5d5fe16ca58e6bbd8540a6e5a')throw Error('Profile mismatch')
  const pins=Object.freeze(JSON.parse(bytes))
  const {openDeveloperWindow}=require('./playable/window.cjs')
  const {claimLinux}=require('./playable/linux-child.cjs')
  return openDeveloperWindow({enabled:true,electron,runId,pins,web:path.join(__dirname,'web'),
    claim:scope=>claimLinux({...scope,mode,pins,electron})})
}
if(process.type==='browser'){
  const electron=require('electron')
  launch(electron,process.argv.slice(1)).catch(()=>{
    process.stderr.write('Private Solo unavailable\n')
    electron.app.quit()
  })
}
module.exports={playtest}
