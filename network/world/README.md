# World survey — opt-in module and Unity sample

This is a **separate disposable SpacetimeDB 2.8.3 game module**. Use no existing
database, profiles or saves. Neither the default hosted schema nor the existing
dungeon scene is changed. There is one module for local and networked roles,
not two algorithms. This sample does not install a sidecar or change a launcher.

## Ownership and protocol

* Server: `terrain.ts` samples a seeded gradient field in integer X/Z cells.
  Scale is cells per lattice interval; amplitude is a height multiplier.
  Samples round to millimetres. `structures.ts` tests one anchor per root rule
  per chunk against rarity, height and max cardinal rise. Higher seeded local
  priority wins inclusive square overlaps, independently of resident chunks.
  A losing candidate may still suppress another; gaps are intentional.
* `survey.ts` defines two fixture rooms and their seeds. A child inherits
  turns (one turn maps X,Z to -Z,X) and a slot-derived seed; its footprint must
  fit inside its parent. Declaration order breaks sibling conflicts. Cycles,
  depth and placement count are bounded. Towns produce building variants;
  wrecks are low-ground props, not water physics. Dungeons use three immutable
  15×15 blueprints exported by the existing generator at build time. The module
  selects, rotates and resolves their walkable cells, not a Unity client.
* Root anchors and final cells each have one half-open owner. Planning includes
  a halo, so a house from a neighbouring town appears in its own cell's chunk.
  Format 2: room and chunk address, catalog SHA-256, 33×33 row-major heights
  in metres (index z*33+x), and just `{id,x,z,turns}` per placed tile.
  X,Z are absolute world cells; each chunk owns 32×32 cells. No seed, object
  transforms, child relationships or rule data are needed by the receiver.
* Both sides consume the same `Samples~/WorldSurvey/Tiles.json` bytes.
  IDs 101–103 are houses, 20 tree, 21 shrub, 30 wreck, 40 floor. Boxes are
  centred horizontally on the tile; base is an offset from its height sample.
  Format or asset hash mismatch rejects the frame. Independent objects, doors
  and dropped items aren't part of the protocol.
* Only a bound connection can issue a step, one cardinal cell per 100 ms
  (dx,dy maps to X,Z). The server rejects occupied solid rectangles, swapping
  X/Z half extents on odd turns. Unity extrudes their inclusive cells into
  colliders and triangulates heights. This is **not shared 3D physics**:
  no server gravity, slope traversal or swept-volume solver, and no local
  prediction/reconciliation. Survey movement does not model player collisions.
* Private residency is the union of 3×3 windows, at most four identities per
  room, 72 rows total. Creation budget: nine per join, three per crossing.
  A step cannot request arbitrary coordinates. Eviction follows movement and
  disconnect. Finite precision guard: ±9,999,800 cells, not a pregenerated map.
  The two rooms are disposable Host/Join fixtures, not access-controlled lobbies.

## Build and inspect

On an offline build host with the pinned toolchain set UNITY_DATA to the Unity
6000.3.30f1 Editor/Data folder, UNITY_MONO to its MonoBleedingEdge folder,
SPACETIMEDB_283 to the CLI/standalone folder, STATIC_VOID_SDK_ROOT to locked
node_modules (SDK 2.8.3, TypeScript 5.6.3), TMPDIR to private build storage
and optionally COMPAT_GAME to the unchanged game checkout. Run
`bash tools/world/check.sh`. This compiles the real module and generated
client, runs offline fixtures and compiles the C# consumer. No server or
Unity editor is started. Open the output Survey project in Unity, use an
empty built-in renderer scene and choose **Tools > Static Void > Inspect
Survey (offline)**. In a fresh project this runs the receiver checks, bakes
terrain and landmarks, and opens Assets/SurveyPreview.unity. If already baked,
it opens the saved scene. Inspect that scene in Scene view; no Play Mode,
connection or sidecar is needed. The standalone demo only loads the raw frame
at runtime in a different, blank scene. The baked scene is deliberately static.

The input is an offline reducer snapshot, not a recording of a live session.
Use a fresh project to change inputs; the bake refuses to overwrite a scene
or mesh folder. For a headless import use Unity 6000.3.30f1 with
`-batchmode -quit -nographics -projectPath <fresh-project> -executeMethod InspectSurvey.Bake`.
Editor checks cover warm reuse, rejection and cleanup of malformed windows,
mesh heights, catalog geometry and solid counts, and scene save/reload.

For a real session, do not include the demo entry point. Place WorldSurvey
on a fresh GameObject; configure StreamedWorld with the exact Tiles TextAsset.
Compile observe.ts beside the generated bindings. Supply an already approved
connection to `observe(conn,(method,json)=>unity.SendMessage("Survey",method,json))`.
Use the matching object name. Join via joinRoom({roomId,intent}) then send
moveIntent({dx,dy}); dispose the returned observer on exit/disconnect. The SDK
transfers row changes; the adapter sends a complete bounded window locally to
Unity. Clear before changing sessions. No endpoint selection, auth, transport,
save lifecycle or input binding is supplied by this sample.
