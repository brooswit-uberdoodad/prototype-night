// node ci/staging-handshake.test.mjs: the handshake check against a local fake
// staging site, including the missing websocket-token route that hid the server.
import assert from 'node:assert/strict'
import http from 'node:http'
import {createHash} from 'node:crypto'
process.env.STAGING_HANDSHAKE_TEST = '1'
const {handshake} = await import('./staging-handshake.mjs')

const commit = 'f'.repeat(40), other = 'e'.repeat(40)
const BEARER = 'bearer-secret-123', SHORT = 'short-secret-456'
function site({landing = commit, exchange = true, upgrade = true, protocol = 'v2.bsatn.spacetimedb'} = {}) {
  const server = http.createServer((req, res) => {
    const send = (code, body = '') => res.writeHead(code).end(body)
    if (req.method === 'GET' && req.url === '/') return send(200, `<a href="/versions/${landing}/game/index.html?online=host">Host</a>` +
      `<a href="/versions/${landing}/game/index.html?online=join">Join</a>`)
    if (req.method === 'GET' && req.url === `/versions/${commit}/game/online.route`) return send(200, '/v1/database/game-staging/subscribe')
    if (req.method === 'POST' && req.url === '/v1/identity') return send(200, JSON.stringify({identity: 'c200', token: BEARER}))
    if (req.method === 'POST' && req.url === '/v1/identity/websocket-token' && exchange)
      return req.headers.authorization === `Bearer ${BEARER}` ? send(200, JSON.stringify({token: SHORT})) : send(401)
    send(404)
  })
  server.on('upgrade', (req, socket) => {
    const ok = upgrade && req.url === `/v1/database/game-staging/subscribe?token=${SHORT}&compression=None` &&
      !req.headers.authorization && req.headers['sec-websocket-protocol'] === 'v2.bsatn.spacetimedb'
    if (!ok) return socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
    const accept = createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')
    socket.write(['HTTP/1.1 101 Switching Protocols', 'Connection: Upgrade', 'Upgrade: websocket',
      `Sec-WebSocket-Accept: ${accept}`, `Sec-WebSocket-Protocol: ${protocol}`, '', ''].join('\r\n'))
  })
  return new Promise(r => server.listen(0, '127.0.0.1', () => r(server)))
}
async function run(options) {
  const server = await site(options), lines = []
  try { await handshake(`http://127.0.0.1:${server.address().port}/`, commit, l => lines.push(l)); return {lines} }
  catch (e) { return {lines, error: e.message} }
  finally { server.close() }
}
const secret = r => assert.ok(![...r.lines, r.error ?? ''].some(l => l.includes(BEARER) || l.includes(SHORT)), 'a token was printed')

let r = await run()
assert.equal(r.error, undefined); secret(r)
assert.deepEqual(r.lines.filter(l => /: \d+$/.test(l)), ['GET /: 200', 'GET online.route: 200', 'POST /v1/identity: 200',
  'POST /v1/identity/websocket-token: 200', 'WebSocket v2.bsatn.spacetimedb upgrade: 101'])
r = await run({exchange: false}); secret(r)
assert.match(r.error, /websocket-token answered 404/)
r = await run({landing: other}); secret(r)
assert.match(r.error, /names e{40}, not f{40}/)
r = await run({upgrade: false}); secret(r)
assert.match(r.error, /upgrade answered 403, not 101/)
r = await run({protocol: 'v1.json.spacetimedb'}); secret(r)
assert.match(r.error, /chose protocol v1\.json\.spacetimedb/)
delete process.env.STAGING_HANDSHAKE_TEST
await assert.rejects(handshake('http://example.test/', commit, () => {}), /must be https/)
await assert.rejects(handshake('https://example.test/x', commit, () => {}), /bare/)
console.log('staging handshake check: all cases pass')
