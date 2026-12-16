# Private Solo developer bridge — not a launcher

No default entry imports this directory. Linux x64 only for the first private test.
The game provides trusted pins in network/solo-playtest.json. No renderer-supplied
profile, database, URL, grant or lifecycle action. No old profile or migration.

The dedicated packaged main must call openDeveloperWindow from window.cjs before
app readiness, with {enabled:true, electron, runId, web, pins, claim}. Use a new
owner-only temp/sv-playtest-<32 lowercase hex> directory, reusing it only for the
matching reopen. The web directory contains the unchanged web.json and game/
tree. The overlay is served in memory. The compiled Solo shim's host and join
signals attach to a confirmed player; the private server has no joinRoom.
The generated client/ and client.sha256 beside window.cjs are the exact private
2.8.3 bindings, NOT the public browser client. Package the pinned 2.8.3 SDK in
main only. Compile developer-main.ts and its imports as CommonJS one level up.

## Still required before running

A trusted main-only claim({profile,runId}) must hold an exclusive disposable
profile lease until confirmed exit. Never use the old anonymous CLI bootstrap.
The required lease ports in session.cjs are:

- profile, runId, moduleBytes, mode (explicit create or reopen), blob (only
  committed encrypted data on reopen), current() returning literal true while
  exclusive. Never infer create from missing or unreadable state.
- startOwned(): start only the pinned standalone on 127.0.0.1:3000. Verify the
  child and its listening socket. Verify the connected peer **before** emitting
  any HTTP or WebSocket headers, not merely before dialing. On reopen require
  the same instance and previously provisioned module; no replacement.
- issue(): local server-issued normalized identity/token; publish(path,headers,
  bytes): authenticated PUT, create only. headerSocket(url,protocols,headers):
  SDK WebSocket adapter (uncompressed frame handling as in the passed role
  proof). No redirects, proxy, ticket query, raw logging or renderer SDK.
- stageEncrypted(blob): exclusive create of an uncommitted encrypted record.
  commitEncrypted(blob): atomic durable compare-and-swap after confirmed suspend.
  Neither a staged record nor a partial write authorizes a retry or reset.
  stopOwned(): confirm child reaped and listener gone. All successful lifecycle
  operations return true. Hold unknown outcomes for operator review.

These ports are injected in tests. No child or filesystem adapter is shipped
here. No release, packaging or playable claim. Test on the isolated off-host
runner only after wiring those ports, with an actual OS keyring. Verify new
profile, movement and manual equipment, clean close at generation 2, reopen
without publishing at 3, one timer, same marker, close at 4, zero listeners.
A locked keyring, wrong module or wrong writer must never trigger a fresh slot.
