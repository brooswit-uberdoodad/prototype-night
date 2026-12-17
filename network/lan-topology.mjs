// Optional private LAN compiler projection. No room IDs, SDK types, DB schema
// or Unity assets change. Only the two disposable TypeScript inputs are edited.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'

const hash = b => createHash('sha256').update(b).digest('hex')
export function fingerprint(layout,grid) {
  // Exact ExportGrid output covers seed, dimensions and every blocked tile.
  // Include step/spawn policy too. Even formatting changes require re-review.
  assert(Buffer.isBuffer(layout) && layout.length && Buffer.isBuffer(grid) && grid.length)
  return hash('static-void/lan-grid/v1\n'+hash(layout)+'\n'+hash(grid)+'\n')
}
function once(source,old,next) {
  assert.equal(source.split(old).length,2,'Unexpected LAN compiler input')
  return source.replace(old,()=>next)
}
export function bindHost(src) {
  const file=join(src,'index.ts')
  const pin=fingerprint(readFileSync(join(src,'layout.ts')),readFileSync(join(src,'grid.ts')))
  const original='(ctx, { roomId, intent }) => {'
  // Reject even an already-connected duplicate before the first DB access.
  // The original allowlist, ownership and session checks still run afterwards.
  writeFileSync(file,once(readFileSync(file,'utf8'),original,
    `(ctx, { roomId, intent: wireIntent }) => {
  const suffix = ':sv1:${pin}';
  if (!wireIntent.endsWith(suffix)) throw new SenderError('incompatible LAN layout');
  const intent = wireIntent.slice(0, -suffix.length);`))
  console.log('Host grid fingerprint',pin)
}
export function bindClient(src,pin) {
  // Independent build-receipt input. Never obtain this value from the server,
  // controls, local storage, a callback or the network.
  assert(typeof pin==='string' && pin.length===64 && /^[a-f0-9]+$/.test(pin),'Invalid client layout pin')
  const file=join(src,'unity-bridge-adapter.ts')
  let text=readFileSync(file,'utf8')
  text=once(text,'  resumed: boolean;', '  admitted?: () => boolean;\n  resumed: boolean;')
  text=once(text,'function emit(session: Session) {',
    'function emit(session: Session) {\n  if (!session.admitted?.()) return;')
  text=once(text,'      session.ready = ready;',
    '      session.ready = ready;\n      session.admitted = () => applied && joined && current();')
  text=once(text,'reducers.joinRoom({ roomId, intent })',
    `reducers.joinRoom({ roomId, intent: intent + ':sv1:${pin}' })`)
  text=once(text,'joined = true; session.joined();','joined = true; session.joined(); emit(session);')
  text=once(text,'          session.rejected(error);',`          if (error instanceof Error && error.message === 'incompatible LAN layout') {
            session.callbacks.onError('Different dungeon layout');
            return;
          }
          session.rejected(error);`)
  writeFileSync(file,text)
}
