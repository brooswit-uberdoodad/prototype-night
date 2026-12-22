// node ci/staging-handshake.test.mjs: the handshake check against a local fake
// staging site, including the missing websocket-token route that hid the server.
import assert from 'node:assert/strict'
import http from 'node:http'
import {createHash} from 'node:crypto'
process.env.STAGING_HANDSHAKE_TEST = '1'
const {handshake, shipVerifier} = await import('./staging-handshake.mjs')

const commit = 'f'.repeat(40), other = 'e'.repeat(40)
const BEARER = 'bearer-secret-123', SHORT = 'short-secret-456'
function site({landing = commit, exchange = true, upgrade = true, protocol = 'v2.bsatn.spacetimedb'} = {}) {
  const server = http.createServer((req, res) => {
    const send = (code, body = '') => res.writeHead(code).end(body)
    if (req.method === 'GET' && req.url === '/') return send(200, `<a href="/versions/${landing}/game/index.html?online=host">Host</a>` +
      `<a href="/versions/${landing}/game/index.html?online=join">Join</a>`)
    if (req.method === 'GET' && req.url === `/versions/${landing}/game/online.route`) return send(200, '/v1/database/game-staging/subscribe')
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
async function run(options, newer) {
  const server = await site(options), lines = []
  try { await handshake(`http://127.0.0.1:${server.address().port}/`, commit, l => lines.push(l), {newer}); return {lines} }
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
assert.match(r.error, /names e{40}, not f{40}: no way to check it/)

// Two main deploys close together: B took the landing page before A's check.
// B passes only when verified as a later main build whose staging succeeded.
const asked = []
r = await run({landing: other}, async (a, b) => { asked.push([a, b]); return null }); secret(r)
assert.equal(r.error, undefined)
assert.deepEqual(asked, [[commit, other]])
assert.ok(r.lines.some(l => l.startsWith(`landing page names ${other}, a later main build`)))
assert.ok(r.lines.at(-1).includes(`passed for ${other}`))
r = await run({landing: other}, async () => `${other} is not a later commit than ${commit} (behind)`); secret(r)
assert.match(r.error, /names e{40}, not f{40}: e{40} is not a later commit/)
r = await run({landing: other, exchange: false}, async () => null); secret(r)
assert.match(r.error, /websocket-token answered 404/)
r = await run({upgrade: false}); secret(r)
assert.match(r.error, /upgrade answered 403, not 101/)
r = await run({protocol: 'v1.json.spacetimedb'}); secret(r)
assert.match(r.error, /chose protocol v1\.json\.spacetimedb/)
delete process.env.STAGING_HANDSHAKE_TEST
await assert.rejects(handshake('http://example.test/', commit, () => {}), /must be https/)
await assert.rejects(handshake('https://example.test/x', commit, () => {}), /bare/)

// The GitHub side of that verification, against canned API answers.
function github({order = 'ahead', onMain = 'ahead', staging = [['completed', 'success']]} = {}) {
  let polls = 0
  const answers = path => {
    if (path === `/compare/${commit}...${other}`) return {status: order}
    if (path === `/compare/${other}...main`) return {status: onMain}
    if (path.startsWith('/actions/workflows/ship.yml/runs?')) return {workflow_runs: [{id: 7, head_sha: other, head_branch: 'main', event: 'push'},
      {id: 8, head_sha: other, head_branch: 'feature', event: 'push'}]}
    if (path.startsWith('/actions/runs/7/jobs')) {
      const [status, conclusion] = staging[Math.min(polls++, staging.length - 1)]
      return {jobs: [{name: 'ship / web', status: 'completed', conclusion: 'success'}, {name: 'ship / staging', status, conclusion}]}
    }
    if (path.startsWith('/actions/runs/8/jobs')) return {jobs: [{name: 'ship / staging', status: 'completed', conclusion: 'success'}]}
    return null
  }
  const seen = []
  const get = async (url, {headers}) => {
    assert.equal(headers.Authorization, 'Bearer gh-token')
    const path = url.replace('https://api.github.com/repos/o/r', ''), body = answers(path)
    seen.push(path)
    return {ok: !!body, status: body ? 200 : 404, json: async () => body}
  }
  return {verify: shipVerifier({repo: 'o/r', token: 'gh-token', get, wait: 1000, every: 1}), seen}
}
assert.equal(await github().verify(commit, other), null)
assert.equal(await github({staging: [['in_progress', null], ['completed', 'success']]}).verify(commit, other), null)
assert.match(await github({order: 'behind'}).verify(commit, other), /not a later commit .*\(behind\)/)
assert.match(await github({order: 'diverged'}).verify(commit, other), /not a later commit/)
assert.match(await github({onMain: 'diverged'}).verify(commit, other), /not on main/)
assert.match(await github({staging: [['completed', 'failure']]}).verify(commit, other), /staging job did not succeed/)
assert.match(await github({staging: [['in_progress', null]]}).verify(commit, other), /staging job did not succeed/)
console.log('staging handshake check: all cases pass')
