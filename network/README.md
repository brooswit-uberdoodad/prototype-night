# Private Knight, Archer and Wizard encounter

In a connected room press **1** for Knight, **2** for Archer or **3** for Wizard, then **Space**
to attack the shared slime. The Knight starts with Sword (1 damage, no
recovery). **Q** switches between Sword (choice 8) and Hammer (choice 9).
Both require cardinal adjacency. A Hammer hit deals 2 damage and starts
2 seconds of recovery, even if the Knight switches back to Sword or reconnects.

The Archer starts in Auto: knife adjacent, bow farther away. **Q** requests
the opposite weapon (choice 4 = Bow, 5 = Knife). The first accepted request
locks Manual mode for that encounter, including same-identity resume. Only
the server changes equipment. Q takes priority over Space, deals no damage
and does not change attack recovery. A manual weapon misses outside its
normal range; it never silently swaps. Bow range is 2-5 Manhattan steps.

The Wizard starts with Spark (1 damage, 1-5 steps, 2s recovery). **Q** switches
between Spark (choice 6) and Burst (choice 7). Burst hits the same slime for
2 damage only on a cardinally adjacent tile and takes 3s to recover. A wall
or blocked corner stops a shot. Archer hits normally deal 1 damage.
Both spells share one server cooldown per Wizard. Switching does not cast,
start or reset recovery. Early casts are consumed, not queued; misses do
not start recovery. Same-identity resume retains the spell and cooldown.
No offline prediction or additional target selection.

Class is locked for the session and restored on resume. The server accepts
only the next sequence per player, including misses. Selecting a class never
deals damage. Two players can act on the same entity revision independently.
The server owns the class, equipment and damage; the HUD reflects snapshots.

While the room is occupied and the slime alive, one server timer per room
allows one cardinal step per second. It follows a shortest walkable path
to a player, breaking ties by -Y, +X, +Y, -X. In Auto the Archer's equipment
follows distance even when standing still.

An adjacent nonlethal hit provokes one counter on the next server turn.
The first qualifying attacker in reducer order is the only target. If still
connected and cardinally adjacent at that turn, they lose 1 HP instead of
the slime moving. Dodge by being out of reach at resolution. Disconnect
or a killing blow cancels the pending counter. No idle or ranged retaliation.
Each player starts at 3 HP, restored on resume at the saved value.
The HUD reads the player's replicated HP and briefly indicates a decrease.
The tactical line uses observed tiles and health changes, not the private
target or deadline. A nearby hit may be a teammate's. Breaking contact is
advice, not confirmation of a dodge; the slime can close again.

### Private shared encounter loop

Use the matching hosted engine source, game rules and new client adapter together.
The Unity controls require the extra scripting define `PROTOTYPE_NIGHT_ENCOUNTER_LOOP`
in a private browser or LAN test build only. Existing profiles do not set it.
No old deployment or save is upgraded. The private gallery package pin includes
an optional field guarded by STATIC_VOID_LAN_OBJECTIVE; other builds omit it.

**Split Gallery (private LAN build only):** in an isolated build directory, set
`PROTOTYPE_NIGHT_CHANNEL=private-lan` and `PROTOTYPE_NIGHT_PRIVATE_LAYOUT=split-gallery`
for **both** `tools/build-web.sh` and `node tools/build-hosted.mjs ENGINE NEW_OUTPUT`.
This opts into the encounter loop and seed 20262426 on the same 24×24 grid.
The east passage from (9,11) has a second path around the north. The original
East Court trigger is not used here. Pair with a new, disposable database
only; never update an existing world. No runtime layout selector, save conversion,
launcher pin change or hosting authorization is included. Omit the layout variable
for the unchanged scene. The existing LAN menu rejects a different snapshot seed.

The new gallery uses the separate objective profile, not the old topology pair.
Build the matching overlay with `--private-lan-objective` and the independently
reviewed grid pin `e5795b5a6e661a5a7f520d8a06d045bc1b04362c9b846f54b092e20775e568b9`.
The extra byte in the room-filtered encounter is party progress, not a personal
trail or combat revision. After victory cross north from (9,15), east from
(18,17), then south from (19,12). Any standing teammate can advance the
next gate. The objective remains complete away from the junction, including
for new arrivals. N is optional throughout and resets progress on success.
With this private pair, **N before completion** still starts a 4 HP slime.
**N after completion** wakes the 5 HP Sentinel at (19,8), three tiles south
of the junction. Any standing teammate can request it. If the plinth is
occupied, move clear and retry: the room keeps its credit. The stationary
blue pillar counters along clear rows and columns within five tiles on the
next turn; step off the line after striking. It never grants a slime opening.
After victory, N replays the slime or the party can earn another crossing.
Use matching module and HUD revisions: the topology handshake authenticates
neither encounter rules nor client text.
Offline from the fresh module directory, set NODE_PATH to STATIC_VOID_SDK_ROOT
and run `node /path/to/game/network/test-gallery-objective.mjs`.

- Once the initial 3 HP slime falls, a standing player can press **N**
  (choice 11). Ordinary replays use one 4 HP slime, not an escalating difficulty
  or a persistent round number. The server prefers a clear three-step lane
  from the requester, then two, then the usual free-spawn search. Everyone
  keeps HP, class, manual selection, position and recovery deadline. An Auto
  Archer tracks the new distance. Players can reposition between fights.
- **Long opening:** while the replay slime still has all 4 HP, a clear
  Bow or Spark hit from 4–5 grid steps deals 2 damage instead of 1.
  Any damaging hit closes that opportunity for the room. Moving into range
  or missing does not spend it. Existing line of sight and cooldowns apply.
- HP can reach zero across fights. A downed player stays subscribed but
  cannot move, attack, switch or advance. **R** (choice 10) restores just
  that player at an available spawn with full HP. Reconnecting never revives.
  If both are down, recover before requesting the next encounter.
- Both actions use the existing per-player sequence. The HUD waits for
  replicated state. Standing counts include you and connected players in
  this room, not saved identities. Recovery and replay cues only appear on
  transitions, not on a first snapshot. No new tables, reducers or migration.

### East Court Sentinel (private replay-sentinel pair only)

Use this branch's hosted rules only with its matching private encounter-loop
client and a fresh disposable room. Not a Solo mode, migration or replacement
module for earlier clients. The existing single entity slot is reused.

After victory, follow the long passage east. On seed 20261214, **N** in the
east court (walkable x15–22, y2–8) wakes the Sentinel at (18,5) if clear.
The prompt changes with your position; a teammate requesting N elsewhere,
or anyone occupying the plinth (even downed), gives an ordinary slime instead.
The first accepted request decides. Slimes may approach players on this tile
but cannot occupy it. The fixed position identifies the Sentinel even on a
late join at 4 HP. Do not infer its type from HP or revision.

The blue pillar has 5 HP and never pursues. Striking it on a clear row or
column within five tiles risks one counter on the next server turn. Step off
both axes to dodge. The first qualifying attacker holds that turn's reaction;
off-axis attacks deal normal damage without drawing a counter. No 4 HP slime
opening bonus. Existing weapons, cooldowns, R and N still apply.

### Private Solo saves

Restarting Solo starts a new encounter, not a continuation. The desktop
client requests a fresh host session; the server clears the room's resume
records and resets the slime. Reopening the same local database does not
restore your class, equipment, HP or progress.

Linux and macOS scope the database under Electron userData by module SHA-256.
Windows uses a per-user local directory keyed by the same digest. Changing
the module selects a separate database; it does not migrate the old one.
The frozen desktop previews still pin the earlier module, not this combat
revision. Keep private profiles separate from any future release saves.

Offline regression: set ENGINE and STATIC_VOID_SDK_ROOT as below, set
TMPDIR to private scratch, and run
`bash tools/test-entity-turn.sh /absolute/path/to/module/src/layout.ts`
with the pinned Wizard dungeon grid. This type-checks both configurations
and exercises the real reducer callbacks against fake tables and a manual
clock. A fresh private database is required to verify actual timer delivery
and the new private entity_clock table. The older SDK walkthrough assumes
a stationary target when the Knight steps away; do not treat its timed
position assertions as proof of this behavior.

Build against the exact Static Void commit in staging/static-void-package.lock.json.
Use a fresh disposable database, matching generated bindings and Web overlay.
Any passive binary test decoder must read health after actionSeq and then
the manualEquipment bool. The reaction table remains private. No migration
is included. Frozen desktop profiles still pin the previous module; do not
mix these changes with the old receiver, live database or earlier exports.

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
