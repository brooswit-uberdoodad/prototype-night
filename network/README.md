# Private knight encounter

Build against the exact Static Void commit in staging/static-void-package.lock.json.
Use the same server, bindings and Web overlay together. The room reducer now takes
both roomId and intent, and the browser overlay has two additional generated files.
Do not use the old browser receiver, live database or a previous Unity export.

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

Next Unity check: use a matching private Web build behind isolated HTTPS/WSS.
Host and Join should see the same orange slime beside the starting tile. Press
Space while cardinally adjacent. A strike sends only the displayed revision.
Both HUDs should show 3 → 2 → 1 → defeated and both models should disappear.
Replaying a revision cannot land another hit. Concurrent strikes on the same
revision intentionally commit at most one hit; attack again after the update.
A fresh Host after the room empties starts a new encounter. The second room
is exercised by the SDK fixture, not a new menu or room-code flow.
