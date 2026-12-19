// Post-deploy check of staging's public browser handshake, the same steps the
// game's SpacetimeDB client takes before Host or Join works:
//   landing page names this build -> its online.route names the database ->
//   POST /v1/identity 200 -> POST /v1/identity/websocket-token 200 ->
//   WebSocket upgrade on the database's subscribe route with v2.bsatn: 101.
// It closes the socket right after the upgrade, so it joins no room and writes
// no game data (the server makes one new anonymous identity, as a visitor does).
// It prints only statuses, never a token or a response body.
// usage: node ci/staging-handshake.mjs ORIGIN COMMIT
//   ORIGIN: https://prototype-night-staging.brooswit.nexus (http:// only for the test)
//   COMMIT: the 40-character build the landing page must name
import http from 'node:http'
import https from 'node:https'
import {createHash, randomBytes} from 'node:crypto'

const PROTOCOL = 'v2.bsatn.spacetimedb'
const LIMIT = 1 << 20

export async function handshake(origin, commit, log = console.log) {
  const base = new URL(origin)
  if (base.protocol !== 'https:' && !(base.protocol === 'http:' && process.env.STAGING_HANDSHAKE_TEST === '1'))
    throw Error('origin must be https')
  if (base.pathname !== '/' || base.search || base.hash) throw Error('origin must be a bare https://host/')
  if (!/^[0-9a-f]{40}$/.test(commit)) throw Error('commit must be a full hash')
  const client = base.protocol === 'https:' ? https : http
  const headers = {Origin: base.origin, 'Cache-Control': 'no-cache'}

  // One request with no redirects; the body is kept only in memory.
  const request = (method, path, extra = {}) => new Promise((resolve, reject) => {
    const req = client.request(new URL(path, base), {method, agent: false, timeout: 15000,
      headers: {...headers, ...extra, ...(method === 'POST' ? {'Content-Length': '0'} : {})}}, res => {
      const parts = []; let size = 0
      res.on('data', b => { size += b.length; if (size > LIMIT) { req.destroy(); reject(Error(`${method} ${path}: body over 1 MiB`)) } else parts.push(b) })
      res.on('end', () => resolve({status: res.statusCode, type: res.headers['content-type'] ?? '', body: Buffer.concat(parts).toString('utf8')}))
      res.on('error', reject)
    })
    req.on('timeout', () => req.destroy(Error(`${method} ${path}: timed out`)))
    req.on('error', e => reject(Error(`${method} ${path}: ${e.message}`)))
    req.end()
  })
  const expect = (what, res, status = 200) => {
    log(`${what}: ${res.status}`)
    if (res.status !== status) throw Error(`${what} answered ${res.status}, not ${status}`)
    return res
  }
  // Reads a token field without ever showing it.
  const token = (what, body, field) => {
    let value
    try { value = JSON.parse(body)?.[field] } catch { throw Error(`${what}: the answer is not JSON`) }
    if (typeof value !== 'string' || !value.length || value.length > 8192) throw Error(`${what}: no ${field} in the answer`)
    return value
  }

  const landing = expect('GET /', await request('GET', '/'))
  const named = [...new Set([...landing.body.matchAll(/\/versions\/([0-9a-f]{40})\/game\//g)].map(m => m[1]))]
  if (named.length !== 1 || named[0] !== commit)
    throw Error(`the landing page names ${named.length ? named.join(', ') : 'no build'}, not ${commit}`)
  log(`landing page names ${commit}`)

  const route = expect('GET online.route', await request('GET', `/versions/${commit}/game/online.route`)).body.trim()
  const db = /^\/v1\/database\/([a-z0-9-]{1,64})\/subscribe$/.exec(route)?.[1]
  if (!db) throw Error('online.route is not /v1/database/<name>/subscribe')
  log(`online.route names database ${db}`)

  const identity = expect('POST /v1/identity', await request('POST', '/v1/identity'))
  const bearer = token('POST /v1/identity', identity.body, 'token')
  const exchange = expect('POST /v1/identity/websocket-token',
    await request('POST', '/v1/identity/websocket-token', {Authorization: `Bearer ${bearer}`}))
  const short = token('POST /v1/identity/websocket-token', exchange.body, 'token')

  // The browser's upgrade: token in the URL (a short-lived handle, as the SDK
  // sends), no Authorization header, the game's own protocol offered.
  const key = randomBytes(16).toString('base64')
  const accept = createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')
  const path = `/v1/database/${db}/subscribe?token=${encodeURIComponent(short)}&compression=None`
  const upgrade = await new Promise((resolve, reject) => {
    const req = client.request(new URL(path, base), {method: 'GET', agent: false, timeout: 15000, headers: {...headers,
      Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Version': '13', 'Sec-WebSocket-Key': key,
      'Sec-WebSocket-Protocol': PROTOCOL}})
    req.on('upgrade', (res, socket) => { socket.destroy(); resolve({status: res.statusCode, headers: res.headers}) })
    req.on('response', res => { res.resume(); resolve({status: res.statusCode, headers: res.headers}) })
    req.on('timeout', () => req.destroy(Error('WebSocket upgrade timed out')))
    req.on('error', e => reject(Error(`WebSocket upgrade: ${e.message}`)))
    req.end()
  })
  log(`WebSocket ${PROTOCOL} upgrade: ${upgrade.status}`)
  if (upgrade.status !== 101) throw Error(`the WebSocket upgrade answered ${upgrade.status}, not 101`)
  if (upgrade.headers['sec-websocket-accept'] !== accept) throw Error('the WebSocket upgrade has the wrong Sec-WebSocket-Accept')
  if (upgrade.headers['sec-websocket-protocol'] !== PROTOCOL)
    throw Error(`the WebSocket upgrade chose protocol ${upgrade.headers['sec-websocket-protocol'] ?? 'none'}, not ${PROTOCOL}`)
  log(`Staging handshake passed for ${commit} on ${base.host}.`)
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [origin, commit] = process.argv.slice(2)
  handshake(origin ?? '', commit ?? '').catch(e => { console.error(`::error::staging handshake: ${e.message}`); process.exit(1) })
}
