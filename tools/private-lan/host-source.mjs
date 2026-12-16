// Source overlay for the existing private Linux pair builder, NOT a launcher.
// Only the host gets these files, outside the guest and game Web tree.
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'

const modulePin='82c2a5e79ba3c477572a6207279676da84034f81c057a01f5f8d76e5eca15877'
const oldPin='e18e4ec2bba3f3a25172583dca9f1547b5678b3d8955748e1f336c5f4c4a7ad4'
function pinned(file,pin){
  const data=readFileSync(file)
  assert.equal(createHash('sha256').update(data).digest('hex'),pin,'Wrong LAN input')
  return data
}
function once(text,old,value){
  assert.equal(text.split(old).length,2,'Unexpected LAN source')
  return text.replace(old,()=>value)
}

export function hostSources(privateRuntime,sharedModule){
  const source=(name,pin)=>pinned(join(privateRuntime,'desktop',name),pin).toString()
  let boot=source('private-boot.cjs','2053a81f512a86ff5567eac67e33fc9aa65d76ed652b78d4e160cd825928843f')
  let runtime=source('private-runtime.cjs','6bee05595fbd7f99c9e7b289a8a1fffe988daae66b31a206ba1dd099a5581304')
  const child=source('local-child.cjs','5c6f9c3ca291efd4c99fc9ef24e7cd2a040aa575056a36c260e0b2fc521fef44')
  // Preserve the wrapper's active.lock path, but never reuse a legacy database.
  boot=once(boot,oldPin,modulePin)
  boot=once(boot,"const db = root+'/instance'","check(shared)\n  const db = root+'/lan-'+sharedHash")
  boot=once(boot,'check(rt.allowed(host,port))',
    "check(host !== '127.0.0.1' && rt.allowed(host,port))\n    pin(js, sharedHash)")
  runtime=once(runtime,"['join_room','move_intent']","['join_room','move_intent','action_intent']")
  runtime=once(runtime,'exports.some(e => {',`['players_in_my_room','entity_in_my_room'].every(name => exports.some(e => {`)
  runtime=once(runtime,"v?.name === 'players_in_my_room'","v?.name === name")
  runtime=once(runtime,'    })\n}\n\nfunction schema','    }))\n}\n\nfunction schema')
  return {'private-boot.cjs':boot,'private-runtime.cjs':runtime,'local-child.cjs':child,
          'private-dev/shared.js':pinned(sharedModule,modulePin)}
}
