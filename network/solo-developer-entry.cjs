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
const cancelled=Symbol('cancelled')
const unavailable=Symbol('unavailable')
async function launch(electron,{mode,runId}){
  if(process.type!=='browser' || !electron.app.isPackaged ||
    __dirname!==path.join(process.resourcesPath,'app'))throw Error('Private package only')
  const bytes=fs.readFileSync(path.join(__dirname,'solo-playtest.json'))
  if(createHash('sha256').update(bytes).digest('hex')!==
    'a7135f42593cad8cb636b6ee863bececc6717bb5d5fe16ca58e6bbd8540a6e5a')throw Error('Profile mismatch')
  const pins=Object.freeze(JSON.parse(bytes))
  const {openDeveloperWindow}=require('./playable/window.cjs')
  const {claimLinux}=require('./playable/linux-child.cjs')
  return openDeveloperWindow({enabled:true,electron,runId,pins,web:path.join(__dirname,'web'),
    claim:scope=>{
      // After app readiness and the instance lock, before any lease, slot
      // creation or Unity startup. The operator selected ONE permitted action.
      const {canOfferSlot}=require('./playable/private-profile.cjs')
      if(!canOfferSlot(scope.profile,mode))throw unavailable
      const resume=mode==='reopen'
      const choice=electron.dialog.showMessageBoxSync({
        type:'question',title:'Offline Solo',
        message:resume?'Resume your saved game?':'Start a new game?',
        detail:resume?'Open only the selected save. A missing or unreadable save will not start a new game.':
          'Start in the selected empty slot only. An existing save will not be replaced.',
        buttons:[resume?'Resume game':'New game','Cancel'],cancelId:1,defaultId:1
      })
      if(choice!==0)throw cancelled
      return claimLinux({...scope,mode,pins,electron})
    }})
}
async function start(electron,args){
  let selection
  try{
    selection=playtest(args)
    await launch(electron,selection)
  }catch(error){
    try{
      if(error===unavailable)electron.dialog.showErrorBox('Offline Solo',
        (selection.mode==='reopen'?'This save is missing, busy or incomplete. ':'This slot is not available for a new game. ')+
        'Check the selected profile and close any other session. Do not delete or reset the slot. If startup was interrupted, keep it for review.')
      else if(error!==cancelled)electron.dialog.showErrorBox('Offline Solo',!selection?
        'Choose one new game or resume request. Reset is not supported.':
        selection.mode==='reopen'?
          'Cannot open the selected profile. Check the original session and unlock its keyring. Do not recreate the save.':
          'Cannot open the new game profile. Check the private session and unlock its keyring.')
    }finally{electron.app.quit()}
  }
}
if(process.type==='browser')void start(require('electron'),process.argv.slice(1))
module.exports={playtest}
