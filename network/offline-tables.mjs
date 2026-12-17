// Offline: compile the unchanged reducer callbacks against a small table/clock double.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
const ts=createRequire(process.cwd()+'/test.cjs')('typescript')
const column={primaryKey(){return this},unique(){return this},autoInc(){return this},name(){return this}}
const db={}, moduleId={isEqual:other=>other===moduleId}
let id=0n,scheduled
const sdk={
  t:new Proxy({},{get:()=>()=>column}), SenderError:Error, ScheduleAt:{interval:us=>us},
  table:({name})=>({name,rowType:column}),
  schema(tables){
    const last=(...args)=>args.at(-1)
    return {init:last,view:last,clientDisconnected:last,reducer(...args){
      if(args[0].onSchedule) {assert.equal(args[0].onSchedule,tables.entityClock); scheduled=last(...args)}
      return last(...args)
    }}
  }
}
for(const [name,key] of Object.entries({room:'id',entity:'roomId',entityClock:'roomId',reaction:'roomId',player:'identity',owner:'identity',lastTile:'identity'})){
  const rows=new Map()
  db[name]={iter:()=>rows.values(),delete:r=>rows.delete(r[key]),
    insert(r){assert(!rows.has(r[key]));if(name==='entityClock')r.scheduledId=++id;rows.set(r[key],r)},
    [key]:{find:k=>rows.get(k),delete:k=>rows.delete(k),update:r=>rows.set(r[key],r)}}
}
const modules={'spacetimedb/server':sdk}
for(const file of ['layout','grid','rules','index']){
  const js=ts.transpileModule(readFileSync('src/'+file+'.ts','utf8'),
    {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
  const out=modules['./'+file]={}
  new Function('require','exports',js)(key=>modules[key],out)
}
export {db,moduleId,modules,scheduled}
