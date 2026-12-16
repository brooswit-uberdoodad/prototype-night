import assert from 'node:assert/strict'
import {allowed,path} from './gameplay.mjs'
const host='prototype-night-staging.brooswit.nexus'
const req={method:'GET',url:path+'?compression=Gzip',socket:{encrypted:true},headers:{
  host,origin:'https://'+host,connection:'Upgrade',upgrade:'websocket',
  'sec-websocket-key':'AAAAAAAAAAAAAAAAAAAAAA==','sec-websocket-version':'13',
  'sec-websocket-protocol':'v3.bsatn.spacetimedb, v2.bsatn.spacetimedb'}}
assert(allowed(req))
for(const url of ['/v1/identity/websocket-token','/v1/database','/admin',path+'/../sql',path+'%2f..',path+'/schema',path.replace('staging','production'),path+'?token=bad',req.url+'&compression=Gzip',req.url+'&token=bad',req.url+'#x'])
  assert(!allowed({...req,url}))
for(const change of [{origin:''},{origin:'https://other.invalid'},{host:'other.invalid'},{cookie:'x'},{authorization:'x'},{'sec-websocket-protocol':'other'},{'transfer-encoding':'chunked'}])
  assert(!allowed({...req,headers:{...req.headers,...change}}))
assert(!allowed({...req,socket:{encrypted:false}}))
assert(!allowed({...req,method:'POST'}))
console.log('PASS exact staging TLS origin, Host, method, subprotocol, path and query; no identity/admin/API upgrades')
import {identityExchange,identityPath} from './gameplay.mjs'
import {generateKeyPairSync,sign} from 'node:crypto'
import {EventEmitter} from 'node:events'
import http from 'node:http'
const pair=()=>generateKeyPairSync('ec',{namedCurve:'prime256v1'})
const key=pair()
const exchange=identityExchange(key.publicKey.export({type:'spki',format:'pem'}))
const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url')
function bearer(signer,exp){
  const body=b64({alg:'ES256'})+'.'+b64({sub:'fixture',exp})
  return 'Bearer '+body+'.'+sign('sha256',Buffer.from(body),{key:signer.privateKey,dsaEncoding:'ieee-p1363'}).toString('base64url')
}
const auth=bearer(key,null)
let calls=0,oversize=false
const original=http.request
http.request=opts=>{
  calls++
  assert(opts.host==='127.0.0.1'&&opts.port===3000&&opts.method==='POST'&&opts.path===identityPath)
  assert(opts.headers.Authorization===auth&&Object.keys(opts.headers).length===2)
  const upstream=new EventEmitter()
  upstream.destroy=()=>{}
  upstream.end=()=>{
    const r=Object.assign(new EventEmitter(),{statusCode:200,complete:true})
    upstream.emit('response',r)
    r.emit('data',oversize?Buffer.alloc(8193):Buffer.from('{"token":"fixture"}'))
    r.emit('end')
  }
  return upstream
}
function test(code,extra={},change={}){
  const headers={host,origin:'https://'+host,'content-length':'0',authorization:auth,'x-forwarded-for':'ignored',...extra}
  const request={method:'POST',url:identityPath,socket:{encrypted:true,remoteAddress:'ip'},headers,
    headersDistinct:Object.fromEntries(Object.entries(headers).map(([k,v])=>[k,[v]])),...change}
  const res=new EventEmitter()
  let result, marker
  res.setHeader=(name,value)=>{assert.equal(name,'X-StaticVoid-Identity');marker=value}
  res.writeHead=(status,reason,headers)=>{
    assert.equal(status,code)
    assert.equal(marker,status===401&&extra['x-staticvoid-check']==='room-v1'?'invalid-room-v1':undefined)
    const h=headers??reason
    assert.equal(h['Cache-Control'],'no-store');return res}
  res.end=b=>{result=b??''}
  exchange.post(request,res)
  assert(result!==undefined)
  return result
}
try{
  for(const h of [{origin:'https://other.invalid'},{host:'bad'},{'content-length':'1'},{cookie:'no'},{'transfer-encoding':'chunked'},{'proxy-authorization':'no'}])test(403,h)
  for(const change of [{method:'GET'},{url:identityPath+'?extra'},{url:'/admin'},{url:'/v1/database/prototype-night-staging/sql'},{headersDistinct:{authorization:['x','y']}}])test(403,{},change)
  test(401,{authorization:bearer(pair())})
  test(401,{authorization:bearer(key,1)})
  assert.equal(calls,0)
  const id=JSON.parse(test(200)).token
  assert(/^[0-9a-f]{48}$/.test(id))
  assert(!exchange.consume(id,'wrong'))
  assert(exchange.consume(id,'ip')==='fixture')
  assert(!exchange.consume(id,'ip'))
  oversize=true
  test(403)
  test(401,{authorization:'invalid'})
  test(401,{authorization:'invalid'})
  test(429)
  assert.equal(calls,2)
  const check={'x-staticvoid-check':'room-v1'}
  const peer={socket:{encrypted:true,remoteAddress:'second'}}
  test(204,check,peer)
  test(401,{...check,authorization:bearer(pair())},peer)
  test(401,{...check,authorization:bearer(key,1)},peer)
  test(403,{'x-staticvoid-check':'unknown'},peer)
  test(403,{...check,origin:'https://other.invalid'},peer)
  test(204,check,peer)
  test(204,check,peer)
  test(429,check,peer)
  assert.equal(calls,2)
  console.log('PASS scoped invalid marker only, no diagnostic ticket/upstream, same rate and origin checks')
  console.log('PASS signer isolation, body, origin, rate, bounded response, one-use same-peer resume')
}finally{http.request=original}
