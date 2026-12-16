import {readFileSync, readdirSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {hostSources} from './host-source.mjs'

// Paired build input, not a runtime resolver. Use only reviewed source roots.
// Render the same bridge for both roles; never put the host files in Join.
export async function prototypeNightLan(engine, privateRuntime, moduleFile, overlay) {
  const {bindLan} = await import(pathToFileURL(join(engine,'tools/bind-lan.mjs')))
  const bridge = 'Packages/com.brooswit.staticvoid/Runtime/Plugins/WebGL/StaticVoidLan.jslib'
  assert.deepEqual(readFileSync(join(engine, bridge)), readFileSync(new URL('../../'+bridge, import.meta.url)))
  const host = hostSources(privateRuntime, moduleFile)
  const bindings = {}
  for (const name of readdirSync(join(overlay,'network/client'))) {
    const path = 'network/client/' + name
    bindings[path] = readFileSync(join(overlay, path))
  }
  return bindLan('prototype-night', '260eaa413e53fd9474863f0bd300d65d16eaa6fb136b3ad8afd204b0a29e7c63',
    readFileSync(new URL('./session.json', import.meta.url)), {
      bindings, moduleBytes:host['private-dev/shared.js'],
      boot:Buffer.from(host['private-boot.cjs']), probe:Buffer.from(host['private-runtime.cjs']),
      destination:readFileSync(join(privateRuntime,'desktop/private-destination.cjs'))
    })
}
