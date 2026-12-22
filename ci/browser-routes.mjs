// The browser build's compiled routes (Assets/Resources/PrototypeNightRoutes.json:
// page host -> database) must agree with where each deploy really publishes.
//   node ci/browser-routes.mjs
//     Build contract, run by ci/build-server.sh: the table lists exactly Ship's
//     staging, production and smoke hosts, staging first (the fallback);
//     production and smoke use their host's first DNS label, as the engine's
//     production check and smoke do; and the bootstrap reads this table rather
//     than deriving the database from the host. Only staging's pages open the
//     playtest room.
//   node ci/browser-routes.mjs --deployed ORIGIN COMMIT
//     Deploy contract, run after Ship deploys staging: that build's public
//     online.route (written by the deploy receiver from the database it really
//     published to) must be exactly, byte for byte, the route for the database the table compiles in for ORIGIN's host.
import {readFileSync} from 'node:fs'
import http from 'node:http'
import https from 'node:https'

const root = new URL('..', import.meta.url)
const read = path => readFileSync(new URL(path, root), 'utf8')
const label = host => host.split('.')[0]
const DATABASE = /^[a-z0-9-]{1,64}$/

export function table(text = read('Assets/Resources/PrototypeNightRoutes.json')) {
  const t = JSON.parse(text)
  if (t.format !== 1 || !Array.isArray(t.routes) || !t.routes.length) throw Error('routes: expected format 1 with routes')
  const hosts = new Set()
  for (const r of t.routes) {
    if (typeof r.host !== 'string' || !/^[a-z0-9.-]+$/.test(r.host) || hosts.has(r.host)) throw Error(`routes: bad or repeated host ${r.host}`)
    if (typeof r.database !== 'string' || !DATABASE.test(r.database)) throw Error(`routes: bad database for ${r.host}`)
    if (r.playtest !== undefined && typeof r.playtest !== 'boolean') throw Error(`routes: playtest must be true or false for ${r.host}`)
    hosts.add(r.host)
  }
  return t.routes
}

export function build({routes = read('Assets/Resources/PrototypeNightRoutes.json'), ship = read('.github/workflows/ship.yml'),
  bootstrap = read('Assets/Scripts/PrototypeNightBootstrap.cs')} = {}) {
  const list = table(routes)
  const input = name => {
    const m = ship.match(new RegExp(`^\\s+${name}:\\s*(\\S+)\\s*$`, 'm'))
    if (!m) throw Error(`ship.yml has no ${name}`)
    return m[1]
  }
  const staging = input('staging-host'), production = input('production-host'), smoke = input('smoke-host')
  const want = [staging, production, smoke].sort().join(' '), have = list.map(r => r.host).sort().join(' ')
  if (want !== have) throw Error(`routes list ${have}, but Ship deploys to ${want}`)
  if (list[0].host !== staging) throw Error(`the first route (the fallback) must be staging's, ${staging}`)
  const db = host => list.find(r => r.host === host).database
  if (db(production) !== label(production)) throw Error(`production ${production} must use database ${label(production)}`)
  if (db(smoke) !== label(smoke)) throw Error(`smoke ${smoke} must use database ${label(smoke)}`)
  const open = list.filter(r => r.playtest).map(r => r.host).join(' ')
  if (open !== staging) throw Error(`only staging, ${staging}, may open the playtest room, not ${open || 'nobody'}`)
  if (!/new StaticVoidSessionMenu\.BrowserRoute\([^;]*, route\.playtest\);/.test(bootstrap)) throw Error("PrototypeNightBootstrap must pass on the route's playtest")
  if (!bootstrap.includes('Resources.Load<TextAsset>("PrototypeNightRoutes")') || /Host\.Split\(|host\.Split\(/.test(bootstrap))
    throw Error('PrototypeNightBootstrap must take the database from PrototypeNightRoutes.json, not the host name')
  return list
}

export async function deployed(origin, commit, routes = read('Assets/Resources/PrototypeNightRoutes.json')) {
  const base = new URL(origin)
  if (base.protocol !== 'https:' && !(base.protocol === 'http:' && process.env.BROWSER_ROUTES_TEST === '1')) throw Error('origin must be https')
  if (!/^[0-9a-f]{40}$/.test(commit)) throw Error('commit must be a full hash')
  const host = process.env.BROWSER_ROUTES_TEST === '1' ? process.env.BROWSER_ROUTES_HOST : base.hostname
  const route = table(routes).find(r => r.host === host)
  if (!route) throw Error(`no compiled route for ${host}`)
  const client = base.protocol === 'https:' ? https : http
  const path = `/versions/${commit}/game/online.route`
  const {status, body} = await new Promise((resolve, reject) => {
    const req = client.get(new URL(path, base), {agent: false, timeout: 15000}, res => {
      const parts = []; let size = 0
      res.on('data', b => { size += b.length; if (size <= 4096) parts.push(b) })
      res.on('end', () => resolve({status: res.statusCode, body: Buffer.concat(parts).toString('utf8')}))
    })
    req.on('timeout', () => req.destroy(Error('timed out')))
    req.on('error', e => reject(Error(`GET ${path}: ${e.message}`)))
  })
  if (status !== 200) throw Error(`GET ${path} answered ${status}`)
  const expected = `/v1/database/${route.database}/subscribe`
  // The WebGL bridge compares the body byte for byte, so no trimming here either.
  if (body !== expected) throw Error(`${host} serves online.route ${JSON.stringify(body.slice(0, 120))} for ${commit}, but the build compiles in ${expected}`)
  return `${host} ${commit}: online.route and the compiled route both name ${route.database}`
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [flag, origin, commit] = process.argv.slice(2)
  const run = flag === '--deployed' ? deployed(origin ?? '', commit ?? '')
    : Promise.resolve(build()).then(list => `browser routes agree with Ship: ${list.map(r => `${r.host} -> ${r.database}`).join(', ')}`)
  run.then(m => console.log(m), e => { console.error(`::error::browser routes: ${e.message}`); process.exit(1) })
}
