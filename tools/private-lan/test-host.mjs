// Source and schema checks only. Never load the runtime or the server module.
import {hostSources} from './host-source.mjs'
import {Script,runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
const [source,modulePath]=process.argv.slice(2)
const files=hostSources(source,modulePath)
assert.throws(()=>hostSources(source,new URL(import.meta.url)),/Wrong LAN input/)
for(const [name,text] of Object.entries(files)) if(name.endsWith('.cjs'))new Script(text)
const runtime=files['private-runtime.cjs']
const matches=runInNewContext(runtime.slice(runtime.indexOf('function matchesSchema('),
  runtime.indexOf('function schema('))+'\nmatchesSchema')
const schema={
  tables:[{name:'room'},{name:'player',table_access:{Private:[]}}],
  reducers:['join_room','move_intent','action_intent'].map(name=>({name})),
  misc_exports:['players_in_my_room','entity_in_my_room'].map(name=>({
    View:{name,is_public:true,is_anonymous:false}}))
}
assert(matches({V9:schema}))
assert(!matches({...schema,reducers:schema.reducers.slice(0,2)}))
assert(!matches({...schema,misc_exports:schema.misc_exports.slice(0,1)}))
for(const item of schema.misc_exports){
  item.View.is_anonymous=true
  assert(!matches(schema))
  item.View.is_anonymous=false
}
schema.tables[1].table_access={Public:[]}
assert(!matches(schema))
console.log('PASS exact current module only; legacy schema, missing/anonymous views and public player rejected')
