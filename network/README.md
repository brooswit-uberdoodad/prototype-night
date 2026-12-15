# Private Knight, Archer and Wizard encounter

In a connected room press **1** for Knight, **2** for Archer or **3** for Wizard, then **Space**
to attack the shared slime. The Knight uses a sword on a cardinally adjacent
tile. The Archer automatically equips a knife there, or a bow farther away.
Bow range is 2-5 Manhattan steps. The Wizard casts Spark at 1-5 steps,
including adjacent tiles. A hit starts a two-second server cooldown for that
Wizard only. Early inputs are consumed, not queued; misses do not start the
cooldown. Disconnecting and resuming does not reset it.
A wall on the line, including a blocked
corner, stops the shot. Each successful action removes one HP. No offline
prediction or additional target selection.

Choice is locked for the session and restored on resume. The server accepts
only the next sequence per player, including misses. Selecting a class never
deals damage. Two players can act on the same entity revision independently.
The server owns the class, equipment and damage; the HUD reflects snapshots.

Build against the exact Static Void commit in staging/static-void-package.lock.json.
Use the same server, bindings and Web overlay together. The Archer client
protocol is unchanged; the private owner and last_tile tables now store a
server timestamp. No existing database migration is included.
Use a fresh disposable database, matching bindings and overlay. Do not use
the old receiver, live database or any earlier Unity export.

On Linux with Node 20.20.2, bubblewrap, UNITY_MONO (Unity 6000.3.30f1
MonoBleedingEdge), SPACETIMEDB_283 (pinned Linux CLI/standalone directory) and
STATIC_VOID_SDK_ROOT (offline node_modules with spacetimedb 2.8.3 and TypeScript
5.6.3), set ENGINE to the absolute engine checkout and WORK to fresh scratch.
From the game root:

```sh
bash tools/validate-local-package.sh
node tools/build-hosted.mjs "$ENGINE" "$WORK/module"
node "$ENGINE/tools/build-network-overlay.mjs" "$WORK/overlay"
bash tools/test-encounter.sh "$WORK/module/dist/bundle.js" "$WORK/overlay"
```

The test runs the real generated browser SDK adapter in Node against an ephemeral
loopback database. Alpha and beta share a server, not health. No desktop launch,
Unity runtime or public route is involved. No offline combat path exists.

Next private Unity check: with two isolated HTTPS profiles, Host chooses
Knight and Join chooses Wizard. At the diagonal spawn press Space twice
quickly; both HUDs should show 2 HP. Reconnect and verify Wizard and Spark,
then cast after cooldown. The Knight can finish from (7,5). In a fresh room
check the Archer HUD renders the ASCII range separator in 2-5.
The SDK test covers the blocked shot, boundary range, duplicate sequences,
separate room and retained selection without a browser.
