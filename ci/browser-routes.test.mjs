// node ci/browser-routes.test.mjs: the build and deploy contracts of ci/browser-routes.mjs.
import assert from 'node:assert/strict'
import http from 'node:http'
import {readFileSync} from 'node:fs'
process.env.BROWSER_ROUTES_TEST = '1'
const {build, deployed} = await import('./browser-routes.mjs')
const read = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const routes = read('Assets/Resources/PrototypeNightRoutes.json'), ship = read('.github/workflows/ship.yml')
const bootstrap = read('Assets/Scripts/PrototypeNightBootstrap.cs')
const edit = f => { const t = JSON.parse(routes); f(t.routes); return JSON.stringify(t) }

// The repository's own files pass, with staging on the CI receiver's database.
const list = build()
assert.equal(list.find(r => r.host === 'prototype-night-staging.brooswit.nexus').database, 'prototype-night-ci-staging')
assert.equal(list.find(r => r.host === 'prototype-night.brooswit.nexus').database, 'prototype-night')
assert.equal(list.find(r => r.host === 'prototype-night-smoke.test').database, 'prototype-night-smoke')

assert.throws(() => build({routes: edit(r => r.pop())}), /but Ship deploys to/)
assert.throws(() => build({routes: edit(r => r.reverse())}), /first route .* staging's/)
assert.throws(() => build({routes: edit(r => { r[1].database = 'prototype-night-ci' })}), /production .* must use database prototype-night$/)
assert.throws(() => build({routes: edit(r => { r[2].database = 'smoke' })}), /smoke .* must use database prototype-night-smoke/)
assert.throws(() => build({routes: edit(r => { r.push({...r[0]}) })}), /repeated host/)
assert.throws(() => build({routes: edit(r => { r[0].database = 'Bad_Name' })}), /bad database/)
assert.throws(() => build({ship: ship.replace('prototype-night-smoke.test', 'other-smoke.test')}), /but Ship deploys to/)
// The playtest room is for staging's pages alone.
assert.deepEqual(list.filter(r => r.playtest).map(r => r.host), ['prototype-night-staging.brooswit.nexus'])
for (const i of [1, 2]) assert.throws(() => build({routes: edit(r => { r[i].playtest = true })}), /only staging, .* may open the playtest room/)
assert.throws(() => build({routes: edit(r => { delete r[0].playtest })}), /only staging, .* not nobody/)
assert.throws(() => build({routes: edit(r => { r[1].playtest = 'false' })}), /playtest must be true or false/)
assert.throws(() => build({bootstrap: bootstrap.replace('route.playtest', 'true')}), /must pass on the route's playtest/)
// The bug John hit: the database derived from the host's first label.
assert.throws(() => build({bootstrap: bootstrap.replace('Routes();', 'Routes(); var x = page.Host.Split(\'.\')[0];')}), /not the host name/)
assert.throws(() => build({bootstrap: bootstrap.replace('Resources.Load<TextAsset>("PrototypeNightRoutes")', 'null')}), /not the host name/)

// Deploy contract against a fake staging site serving the receiver's online.route.
const commit = 'a'.repeat(40)
async function site(route, status = 200) {
  const server = http.createServer((req, res) =>
    req.url === `/versions/${commit}/game/online.route` ? res.writeHead(status).end(route) : res.writeHead(404).end())
  await new Promise(r => server.listen(0, '127.0.0.1', r))
  return server
}
async function check(route, {status, host = 'prototype-night-staging.brooswit.nexus', table = routes} = {}) {
  const server = await site(route, status)
  process.env.BROWSER_ROUTES_HOST = host
  try { return await deployed(`http://127.0.0.1:${server.address().port}/`, commit, table) } finally { server.close() }
}
assert.match(await check('/v1/database/prototype-night-ci-staging/subscribe'), /both name prototype-night-ci-staging/)
// The bridge compares the exact body, so any surrounding whitespace is the same user-facing 'Invalid route'.
for (const bad of ['/v1/database/prototype-night-ci-staging/subscribe\n', ' /v1/database/prototype-night-ci-staging/subscribe',
  '/v1/database/prototype-night-ci-staging/subscribe\r\n'])
  await assert.rejects(check(bad), /serves online\.route .* but the build compiles in/)
// fef989c's case: the receiver publishes to prototype-night-ci-staging, the build compiled prototype-night-staging.
await assert.rejects(check('/v1/database/prototype-night-ci-staging/subscribe',
  {table: edit(r => { r[0].database = 'prototype-night-staging' })}), /compiles in \/v1\/database\/prototype-night-staging\/subscribe/)
await assert.rejects(check('/v1/database/prototype-night-staging/subscribe'), /compiles in \/v1\/database\/prototype-night-ci-staging/)
await assert.rejects(check('', {status: 404}), /answered 404/)
await assert.rejects(check('x', {host: 'unknown.example'}), /no compiled route for unknown\.example/)
delete process.env.BROWSER_ROUTES_TEST
await assert.rejects(deployed('http://example.test/', commit), /must be https/)
console.log('browser routes: all cases pass')
