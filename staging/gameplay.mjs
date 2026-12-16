// Attach only to the dedicated staging TLS server. Only the SDK identity exchange may use HTTP.
// The upstream is in staging's isolated network namespace, never a user URL.
import http from 'node:http'
import {createHash,createPublicKey,randomBytes,verify} from 'node:crypto'
const host='prototype-night-staging.brooswit.nexus'
export const path='/v1/database/prototype-night-staging/subscribe'
const protocols=new Set(['v2.bsatn.spacetimedb','v3.bsatn.spacetimedb'])
export function allowed(req){
  const h=req.headers
  if(!req.socket.encrypted||req.method!=='GET'||h.host!==host||h.origin!=='https://'+host||
     h.upgrade?.toLowerCase()!=='websocket'||!/^upgrade$/i.test(h.connection)||
     h['sec-websocket-version']!=='13'||!(/^[A-Za-z0-9+/]{22}==$/.test(h['sec-websocket-key']??''))||
     ['authorization','proxy-authorization','cookie','content-length','transfer-encoding'].some(k=>k in h))
    return false
  const offers=(h['sec-websocket-protocol']??'').split(/, */)
  if(offers.length>2||new Set(offers).size!==offers.length||!offers.every(p=>protocols.has(p)))return false
  const [endpoint,...params]=req.url.split('?')
  return endpoint===path && params.length===1 &&
    /^compression=(Gzip|None|Brotli)(&light=true)?(&confirmed=(true|false))?$/.test(params[0])
}
export const identityPath='/v1/identity/websocket-token'
// One dedicated staging DB signer. Never trust a public key from a request.
export function identityExchange(pem){
  const key=createPublicKey(pem)
  if(key.asymmetricKeyType!=='ec'||key.asymmetricKeyDetails.namedCurve!=='prime256v1')throw Error('Expected staging P-256')
  const tickets=new Map(), rates=new Map()
  let pending=0
  function valid(auth,now){
    if(typeof auth!=='string'||auth.length>4103||!/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(auth))return false
    const [header,payload,sig]=auth.slice(7).split('.')
    try{
      if(!verify('sha256',Buffer.from(header+'.'+payload),{key,dsaEncoding:'ieee-p1363'},Buffer.from(sig,'base64url')))return false
      const data=JSON.parse(Buffer.from(payload,'base64url'))
      return JSON.parse(Buffer.from(header,'base64url')).alg==='ES256' &&
        typeof data.sub==='string' && !!data.sub && (data.exp===null||data.exp===undefined||Number.isFinite(data.exp)&&data.exp*1000>now)
    }catch{return false}
  }
  function post(req,res){
    const h=req.headers, ip=req.socket.remoteAddress, now=Date.now()
    const reply=(code,body='')=>res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store',Connection:'close'}).end(body)
    if(!ip||!req.socket.encrypted||req.method!=='POST'||req.url!==identityPath||
       h.host!==host||h.origin!=='https://'+host||h['content-length']!=='0'||
       ['cookie','proxy-authorization','transfer-encoding','expect','upgrade'].some(k=>k in h)||
       ['authorization','origin','host','content-length'].some(k=>req.headersDistinct[k]?.length!==1))return reply(403)
    for(const [id,t] of tickets)if(t.expires<=now)tickets.delete(id)
    for(const [addr,r] of rates)if(r.until<=now)rates.delete(addr)
    const rate=rates.get(ip)??{count:0,until:now+60000}
    if(rate.count>=6||(!rates.has(ip)&&rates.size>=64)||pending>=8||tickets.size+pending>=32)return reply(429)
    rate.count++
    rates.set(ip,rate)
    // Same guarded POST and rate budget. A diagnostic never mints a ticket.
    const check='x-staticvoid-check' in h
    if(check && (h['x-staticvoid-check']!=='room-v1' ||
       req.headersDistinct['x-staticvoid-check']?.length!==1))return reply(403)
    if(!valid(h.authorization,now)){
      if(check)res.setHeader('X-StaticVoid-Identity','invalid-room-v1')
      return reply(401)
    }
    if(check)return reply(204)
    pending++
    let done=false
    const upstream=http.request({host:'127.0.0.1',port:3000,path:identityPath,method:'POST',agent:false,
      maxHeaderSize:8192,headers:{Authorization:h.authorization,'Content-Length':'0'}})
    const timer=setTimeout(fail,4000)
    function finish(code,body){
      if(done)return
      done=true;pending--;clearTimeout(timer);upstream.destroy()
      if(!res.destroyed)reply(code,body)
    }
    function fail(){finish(403)}
    res.once('close',fail)
    upstream.on('error',fail).on('response',r=>{
      if(r.statusCode!==200)return fail()
      const parts=[]
      let size=0
      r.on('error',fail).on('data',b=>{
        size+=b.length
        if(size>8192)return fail()
        parts.push(b)
      }).on('end',()=>{
        if(done||!r.complete)return fail()
        try{
          const {token}=JSON.parse(Buffer.concat(parts))
          if(typeof token!=='string'||!token.length||token.length>4096)return fail()
          // The SDK sends this opaque handle, never the bearer, in the browser URL.
          const id=randomBytes(24).toString('hex')
          tickets.set(id,{ip,token,expires:Date.now()+10000})
          finish(200,JSON.stringify({token:id}))
        }catch{fail()}
      })
    }).end()
  }
  function consume(id,ip){
    const t=tickets.get(id)
    if(!t||t.ip!==ip||t.expires<=Date.now())return
    tickets.delete(id)
    return t.token
  }
  return {post,consume}
}
export function gameplay(exchange){
  const clients=new Map()
  let active=0
  return (req,client,head)=>{
    const ip=client.remoteAddress
    const end=()=>client.destroy()
    client.on('error',end)
    if(!ip||active>=32||(clients.get(ip)||0)>=4||head.length)return end()
    const match=req.url.match(/^([^?]+)\?token=([0-9a-f]{48})&(.+)$/)
    const clean=match?match[1]+'?'+match[3]:req.url
    if(!allowed({headers:req.headers,socket:req.socket,method:req.method,url:clean}))return end()
    let url=clean
    if(match){
      const token=exchange?.consume(match[2],ip)
      if(!token)return end()
      url=path+'?token='+encodeURIComponent(token)+'&'+match[3]
    }
    clients.set(ip,(clients.get(ip)||0)+1)
    active++
    let backend
    const headers={Host:'127.0.0.1:3000',Connection:'Upgrade',Upgrade:'websocket',Origin:req.headers.origin}
    for(const k of ['sec-websocket-key','sec-websocket-version','sec-websocket-protocol'])headers[k]=req.headers[k]
    const pending=http.request({host:'127.0.0.1',port:3000,path:url,method:'GET',headers,agent:false})
    const deadline=setTimeout(end,5000), lifetime=setTimeout(end,3600000)
    client.once('close',()=>{
      clearTimeout(deadline);clearTimeout(lifetime)
      pending.destroy();backend?.destroy()
      active--
      const count=clients.get(ip)-1
      if(count)clients.set(ip,count);else clients.delete(ip)
    })
    pending.on('error',end)
    pending.on('response',r=>{r.destroy();end()})
    pending.on('upgrade',(r,s,initial)=>{
      clearTimeout(deadline)
      backend=s
      s.on('error',end).once('close',end)
      const accept=createHash('sha1').update(headers['sec-websocket-key']+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')
      const protocol=r.headers['sec-websocket-protocol']
      if(client.destroyed||r.statusCode!==101||r.headers['sec-websocket-accept']!==accept||
         !headers['sec-websocket-protocol'].split(/, */).includes(protocol)){
        s.destroy();return end()
      }
      client.setTimeout(120000,end)
      client.write(['HTTP/1.1 101 Switching Protocols','Connection: Upgrade','Upgrade: websocket',
        'Sec-WebSocket-Accept: '+accept,'Sec-WebSocket-Protocol: '+protocol,'',''].join('\r\n'))
      if(initial.length)client.write(initial)
      s.pipe(client).pipe(s)
    })
    pending.end()
  }
}
