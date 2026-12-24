'use strict'
const assert=require('node:assert/strict'), fs=require('node:fs'), os=require('node:os'), path=require('node:path');
const engine=path.resolve(process.argv[2],'network/world'), current=path.resolve(__dirname,'..'), ts=require(engine+'/node_modules/typescript');
const oldPack=JSON.parse(fs.readFileSync(current+'/server/world.json')); delete oldPack.towns.grades.floorCaps; const oldDir=fs.mkdtempSync(path.join(os.tmpdir(),'pn-cap-old-')); process.on('exit',()=>fs.rmSync(oldDir,{recursive:true,force:true})); const previous=oldDir+'/world.json'; fs.writeFileSync(previous,JSON.stringify(oldPack));
function build(game, worldFile){
 const lock=JSON.parse(fs.readFileSync(game+'/staging/static-void-package.lock.json','utf8')), out=fs.mkdtempSync(path.join(os.tmpdir(),'pn-cap-'));process.on('exit',()=>fs.rmSync(out,{recursive:true,force:true}));
 require(engine+'/stage.cjs').stage(out,{rules:game+'/'+lock.rules,world:worldFile??(game+'/'+lock.world),catalog:game+'/'+lock.tiles});
 const program=ts.createProgram(['survey','country','masonry','towns'].map(f=>out+'/src/'+f+'.ts'),{strict:true,skipLibCheck:true,target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS,outDir:out+'/check'});
 const errors=ts.getPreEmitDiagnostics(program);assert.equal(errors.length,0,ts.formatDiagnostics(errors,{getCanonicalFileName:f=>f,getCurrentDirectory:()=>out,getNewLine:()=> '\n'})); program.emit();
 const m=f=>require(out+'/check/'+f+'.js');return {s:m('survey'),c:m('country'),t:m('towns'),m:m('masonry'),data:JSON.parse(fs.readFileSync(worldFile??(game+'/'+lock.world),'utf8')).towns,tiles:JSON.parse(fs.readFileSync(game+'/'+lock.tiles,'utf8')).definitions};
}
const old=build(current,previous), patch=build(current), seed=old.s.seedAs(117,true);
const raw=old.s.townsOf(seed).find(t=>t.name==='ember'), after=patch.s.townsOf(seed).find(t=>t.name==='ember');
const row={n:64,post:63,name:'hall',x:103,z:110,minX:91,minZ:101,maxX:114,maxZ:118,base:8,doorX:106,doorZ:99,way:'106,99,'};
const a=old.c.raiseLot('alpha',seed,raw,row), b=patch.c.raiseLot('alpha',seed,after,row); assert(a?.cubes.length&&b?.cubes.length);
const key=c=>[c.id,c.x,c.y,c.z,c.turns].join(','), oldKeys=new Set(a.cubes.map(key)), newKeys=new Set(b.cubes.map(key));
const caps=b.cubes.filter(c=>c.id===880);assert(caps.length>0);
for(const c of caps){
 const foot={...c,id:700}, top={...c,id:702,y:c.y+1}; assert(oldKeys.has(key(foot))&&oldKeys.has(key(top)));
 assert(!newKeys.has(key(foot))&&!newKeys.has(key(top))); oldKeys.delete(key(foot));oldKeys.delete(key(top));newKeys.delete(key(c));
 assert.deepEqual(patch.s.spanOf(c),old.s.spanOf(foot));const span=old.s.spanOf(top);assert.equal(span.hi,patch.s.spanOf(c).hi);assert(span.lo>=patch.s.spanOf(c).lo);
}
assert.equal(a.cubes.length-b.cubes.length,caps.length);assert.deepEqual([...newKeys].sort(),[...oldKeys].sort());assert.deepEqual(a.spots,b.spots);assert.deepEqual(a.stations,b.stations);
const by=new Map(patch.tiles.map(d=>[d.id,d]));for(const [i,t] of patch.data.towns.entries()){
 const paint=t.paint??{}, foot=paint[700]??700, floor=paint[702]??702, cap=paint[880]??880, d=by.get(cap), price=patch.t.blockOf(patch.data,i,cap);
 assert.equal(d.shape,'block');assert.equal(d.height,1);assert.equal(d.rgb,by.get(foot).rgb);assert.equal(d.capRgb,by.get(floor).rgb);assert.equal(price.stone,1);assert.equal(price.wood,1);assert.equal(price.hits,8);
}
console.log('PASS actual hall seed 117: old',a.cubes.length,'new',b.cubes.length,'composite',caps.length,'; all other tiles, stations and spans unchanged; all four faction materials and combined price valid');
const oldColumn=patch.c.underPlan([{id:700,x:0,y:7,z:0,turns:0},{id:702,x:0,y:8,z:0,turns:0}]);
const capColumn=patch.c.underPlan([{id:880,x:0,y:7,z:0,turns:0}]);
assert.deepEqual(oldColumn,capColumn);assert.deepEqual(capColumn,[{x:0,z:0,y:7,top:8,stair:false,up:8}]);
console.log('PASS server planned column: same low, top and contiguous coordinates as old pair, including virtual top at 8');
const f=new patch.m.Fabric(b.cubes,Uint8Array.from(b.cubes,c=>patch.t.blockOf(patch.data,0,c.id).hits),patch.s.spanOf);f.state.set(f.full);const i=b.cubes.findIndex(c=>c.id===880), j=b.cubes.findIndex(c=>c.y>=row.base&&c.id===702);assert(j>=0);f.set(i,0);f.set(j,0);const shouldWait=f.needsFooting(700,row,new Set([880]));assert(!shouldWait(i));assert(shouldWait(j));f.set(i,f.full[i]);assert(!f.needsFooting(700,row,new Set([880]))(j));console.log('PASS composite does not bypass foundation-first gate');
