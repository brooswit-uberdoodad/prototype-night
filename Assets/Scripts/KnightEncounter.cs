#if PROTOTYPE_NIGHT_ENCOUNTER_LOOP && (STATIC_VOID_DESKTOP_LAN || STATIC_VOID_BROWSER) && !STATIC_VOID_DESKTOP_SOLO
#define ENCOUNTER_LOOP
#endif
using StaticVoid;
using UnityEngine;

namespace PrototypeNight
{
    // No local damage or spawn prediction: even the defeated state is replicated.
    public sealed class KnightEncounter : MonoBehaviour
    {
        // Request specific equipment; only a server snapshot changes the HUD.
        private const uint SelectBow = 4, SelectKnife = 5, SelectSpark = 6, SelectBurst = 7;
        private const uint SelectSword = 8, SelectHammer = 9;
#if ENCOUNTER_LOOP
        private const uint Recover = 10, NextEncounter = 11;
        private const uint FreshReplayHP = 4;
        private int standing, participants;
        private string clearSummary;
        private bool hitAtContact;
        private string arrival;
        private float arrivalUntil;
        private DungeonTrail trail;
        private Transform view;
        private bool showTrail;
        private string discovery;
        private float discoveryUntil;
        private bool sentinel, canWake, occupied;
        private string EnemyName => sentinel ? "Sentinel" : "Slime";

        // The server reserves this one landmark. No HP/revision heuristic or
        // remembered spawn event: a late snapshot identifies the same foe.
#if PROTOTYPE_NIGHT_SPLIT_GALLERY
        private static bool Plinth(int x, int y) => x == 19 && y == 8;
        private const string MoveHint = "WASD or arrows: Move    Mouse: Look";
        private bool awaitingFirstStep;
#else
        private static bool Plinth(int x, int y) => x == 18 && y == 5;
#endif

        internal void Track(DungeonLayout layout, Transform cameraView)
        {
            trail = new DungeonTrail(layout);
            view = cameraView;
        }
#else
        private const string EnemyName = "Slime";
#endif
        private StaticVoidRoomSession room;
        private StaticVoidEntityState slime;
        private GameObject model;
        private float tileSize;
        private StaticVoidPlayerState actor;
        private float hitUntil;
        private float damageUntil;
        private uint damage;

        public void Bind(StaticVoidRoomSession session, float spacing)
        {
            if (room != null) room.StateChanged -= Apply;
            ClearEncounter();
            room = session;
#if ENCOUNTER_LOOP && PROTOTYPE_NIGHT_SPLIT_GALLERY
            room.MovementPaused = true;
#endif
            tileSize = spacing;
            room.StateChanged += Apply;
        }

        private void OnDestroy()
        {
            if (room != null) room.StateChanged -= Apply;
        }

        private void ClearEncounter(bool keepDiscoveries = false)
        {
            slime = null;
            actor = default(StaticVoidPlayerState);
            damage = 0;
            hitUntil = damageUntil = 0f;
#if ENCOUNTER_LOOP
            standing = participants = 0;
            clearSummary = null;
            hitAtContact = false;
            arrival = null;
            arrivalUntil = 0f;
            if (!keepDiscoveries) trail?.Clear();
            showTrail = false;
            discovery = null;
            sentinel = canWake = occupied = false;
#if PROTOTYPE_NIGHT_SPLIT_GALLERY
            awaitingFirstStep = false;
            if (room != null) room.MovementPaused = true;
#endif
#endif
            if (model != null) model.SetActive(false);
        }

        private void Apply(StaticVoidRoomSnapshot snapshot)
        {
            if (!room.IsConnected || snapshot.entities == null || snapshot.entities.Length != 1 ||
                snapshot.entities[0] == null || snapshot.entities[0].roomId != room.roomId ||
                snapshot.players == null || string.IsNullOrEmpty(room.Identity))
            {
                ClearEncounter();
                return;
            }
            var entity = snapshot.entities[0];
            foreach (var player in snapshot.players)
            {
                if (player.roomId != entity.roomId || player.identity != room.Identity) continue;
                var sameActor = actor.identity == player.identity && actor.roomId == player.roomId;
#if ENCOUNTER_LOOP
                // A late defeat must not hide a fresh slime or reopen the N prompt.
                // Same-revision rows still carry player movement, counters and recovery.
                if (sameActor && slime != null &&
                    (entity.revision < slime.revision || player.actionSeq < actor.actionSeq)) return;
#if PROTOTYPE_NIGHT_SPLIT_GALLERY
                // Party checkpoints don't count as combat revisions. A replay
                // does, so reject only backwards progress within one revision.
                if (sameActor && slime != null && entity.revision == slime.revision &&
                    entity.objective < slime.objective) return;
#endif
                var cleared = sameActor && slime != null && slime.health > 0 &&
                    entity.revision > slime.revision && entity.health == 0;
                var priorSummary = clearSummary;
#endif
                var recovered = sameActor && actor.health == 0 && player.health > 0;
                var replay = sameActor && slime != null && slime.health == 0 && entity.health > 0;
                if (!sameActor || recovered || replay) ClearEncounter(sameActor);
#if ENCOUNTER_LOOP
#if PROTOTYPE_NIGHT_SPLIT_GALLERY
                sentinel = snapshot.seed == 20262426 && Plinth(entity.x, entity.y);
                // R requests recovery; only a confirmed local row restores movement.
                room.MovementPaused = player.health == 0;
                canWake = snapshot.seed == 20262426 && entity.objective == 3;
                // A class pick can precede movement. Only this player's
                // accepted tile change counts, not input, a peer or a turn.
                if (!sameActor)
                    awaitingFirstStep = snapshot.seed == 20262426 && player.loadout == 0;
                if (sentinel || entity.health == 0 || player.health == 0 ||
                    (sameActor && (player.x != actor.x || player.y != actor.y)))
                    awaitingFirstStep = false;
#else
                sentinel = snapshot.seed == 20261214 && Plinth(entity.x, entity.y);
                canWake = snapshot.seed == 20261214 && player.x >= 15 && player.x <= 22 && player.y >= 2 && player.y <= 8;
#endif
                occupied = false;
                showTrail = trail != null && player.health > 0 &&
                    trail.Observe(snapshot.seed, player.x, player.y, recovered);
                if (showTrail && trail.NewChamber)
                {
                    discovery = trail.Place;
                    discoveryUntil = Time.unscaledTime + 2.5f;
                }
                else if (!showTrail || discovery != trail.Place) discovery = null;
                if (recovered || replay)
                {
                    arrival = recovered ? "Recovered" : "Next encounter";
                    arrivalUntil = Time.unscaledTime + 1.5f;
                }
                standing = participants = 0;
                ulong partyHealth = 0;
                foreach (var member in snapshot.players)
                {
                    if (member.roomId != entity.roomId || string.IsNullOrEmpty(member.identity)) continue;
                    if (Plinth(member.x, member.y)) occupied = true;
                    participants++;
                    if (cleared) partyHealth += member.health;
                    if (member.health > 0) standing++;
                }
                // Freeze only an observed finish. Later joins, departures or R must
                // not rewrite it. A first snapshot of a dead slime has no history.
                if (cleared)
                {
                    var gear = player.loadout == 0 ? "No class selected" : player.equipment;
                    clearSummary = $"Party HP at victory: {partyHealth}   |   Your gear: {gear}";
                }
                else if (recovered && entity.health == 0)
                    clearSummary = priorSummary;
#endif
                // Shared HP delta, not a claim about who landed the hit. A switch,
                // a rejected attack or a duplicate snapshot cannot refresh it.
                if (slime != null && entity.revision > slime.revision && entity.health < slime.health)
                {
                    damage = slime.health - entity.health;
                    damageUntil = Time.unscaledTime + 1.5f;
#if ENCOUNTER_LOOP
                    hitAtContact = Steps(player, entity) == 1;
#endif
                }
                slime = entity;
                if (actor.identity == player.identity && player.health < actor.health)
                {
                    hitUntil = Time.unscaledTime + 1.5f;
#if ENCOUNTER_LOOP
                    hitAtContact = false;
#endif
                }
                actor = player;
                if (slime.health == 0)
                {
                    if (model != null) model.SetActive(false);
                    return;
                }
#if ENCOUNTER_LOOP
                if (model != null && modelIsSentinel != sentinel)
                {
                    model.SetActive(false);
                    Destroy(model);
                    model = null;
                }
#endif
                if (model == null) model = CreateEnemy();
                model.transform.position = new Vector3(slime.x * tileSize, model.transform.localScale.y / 2, slime.y * tileSize);
                model.SetActive(true);
                return;
            }
            ClearEncounter();
        }

#if ENCOUNTER_LOOP
        private bool modelIsSentinel;
#endif
        private GameObject CreateEnemy()
        {
            var shape = PrimitiveType.Sphere;
            var size = new Vector3(1.35f, 1.1f, 1.35f);
            var color = new Color(.85f, .22f, .12f, 1f);
#if ENCOUNTER_LOOP
            modelIsSentinel = sentinel;
            if (sentinel)
            {
                shape = PrimitiveType.Cube;
                size = new Vector3(1.2f, 1.9f, 1.2f);
                color = new Color(.18f, .76f, .9f, 1f);
            }
#endif
            var body = GameObject.CreatePrimitive(shape);
            body.name = "Dungeon " + EnemyName.ToLowerInvariant();
            body.transform.SetParent(transform, true);
            body.transform.localScale = size;
            body.GetComponent<Collider>().enabled = false;
            var renderer = body.GetComponent<MeshRenderer>();
            renderer.sharedMaterial = Resources.Load<Material>("StaticVoidFloor");
            var tint = new MaterialPropertyBlock();
            tint.SetColor("_Color", color);
            renderer.SetPropertyBlock(tint);
            return body;
        }

        private void Update()
        {
            if (slime == null) return;
            var next = actor.actionSeq + 1;
            if (actor.health == 0 || slime.health == 0)
            {
#if ENCOUNTER_LOOP
                // No optimistic revive or reset: wait for the next room snapshot.
                if (actor.health == 0)
                {
                    if (Input.GetKeyDown(KeyCode.R)) room.SendActionIntent(next, Recover);
                }
                else if (Input.GetKeyDown(KeyCode.N)) room.SendActionIntent(next, NextEncounter);
#endif
                return;
            }
            if (actor.loadout == 0)
            {
                if (Input.GetKeyDown(KeyCode.Alpha1)) room.SendActionIntent(next, 1);
                else if (Input.GetKeyDown(KeyCode.Alpha2)) room.SendActionIntent(next, 2);
                else if (Input.GetKeyDown(KeyCode.Alpha3)) room.SendActionIntent(next, 3);
            }
            else if (actor.loadout == 1 && Input.GetKeyDown(KeyCode.Q))
            {
                if (actor.equipment == "Sword") room.SendActionIntent(next, SelectHammer);
                else if (actor.equipment == "Hammer") room.SendActionIntent(next, SelectSword);
            }
            else if (actor.loadout == 2 && Input.GetKeyDown(KeyCode.Q))
            {
                if (actor.equipment == "Bow") room.SendActionIntent(next, SelectKnife);
                else if (actor.equipment == "Knife") room.SendActionIntent(next, SelectBow);
            }
            else if (actor.loadout == 3 && Input.GetKeyDown(KeyCode.Q))
            {
                if (actor.equipment == "Spark") room.SendActionIntent(next, SelectBurst);
                else if (actor.equipment == "Burst") room.SendActionIntent(next, SelectSpark);
            }
            else if (Input.GetKeyDown(KeyCode.Space)) room.SendActionIntent(next);
        }

        private static int Steps(StaticVoidPlayerState player, StaticVoidEntityState target)
        {
            return Mathf.Abs(player.x - target.x) + Mathf.Abs(player.y - target.y);
        }

#if ENCOUNTER_LOOP
        // The pending target and server clock are private. Teach spacing from
        // confirmed tiles, not a predicted wind-up, countdown or successful dodge.
        private string Tactic(int steps)
        {
            if (actor.health == 0 || slime.health == 0 || actor.loadout == 0) return null;
            if (sentinel)
            {
                if (steps <= 5 && (actor.x == slime.x || actor.y == slime.y))
                    return "In line! After a hit, step off its row or column before the next turn.";
                return "Fixed Sentinel: counters along clear rows and columns up to 5 steps.";
            }
#if PROTOTYPE_NIGHT_SPLIT_GALLERY
            // Don't mask an urgent counter warning with the range hint.
            if (showTrail && !(steps == 1 && actor.health == 1) &&
                !(hitAtContact && Time.unscaledTime < damageUntil))
            {
                var warning = trail.RangedWarning(actor, slime);
                if (warning != null) return warning;
            }
#endif
            if (steps == 1)
            {
                if (actor.health == 1) return "Last HP! Break contact. One counter will drop you.";
                if (hitAtContact && Time.unscaledTime < damageUntil)
                    return "Counter risk! If you struck up close, step away now.";
                return "Counter range: hit and move away before the next turn.";
            }
            if (hitAtContact && Time.unscaledTime < damageUntil)
                return "Out of reach for now. Keep your distance.";
            if (slime.health == FreshReplayHP && (actor.loadout == 2 || actor.loadout == 3))
            {
                var option = actor.loadout == 2 ? "Bow" : "Spark";
                return $"Opening: {option} deals 2 damage from 4-5 steps with a clear path.";
            }
            return null;
        }
#endif

        private void OnGUI()
        {
            if (slime == null) return;
            var steps = Steps(actor, slime);
            string status;
            var statusHeight = 36;
#if ENCOUNTER_LOOP
            const int top = 88;
            const string prefix = "";
            var phase = actor.health == 0 ? "You fell" :
                slime.health == 0 ? "Victory" :
                Time.unscaledTime < arrivalUntil ? arrival :
                actor.loadout == 0 ? "Choose a class" :
#if PROTOTYPE_NIGHT_SPLIT_GALLERY
                standing < participants ? "Ally down - keep fighting" :
#endif
                "In combat";
#if PROTOTYPE_NIGHT_SPLIT_GALLERY
            // The room keeps the defeated Sentinel on its reserved plinth.
            // A late join sees the same result without witnessing the kill.
            var runComplete = sentinel && slime.health == 0;
            if (runComplete) phase = actor.health == 0 ? "Split Gallery cleared - You fell" : "Split Gallery cleared";
            else if (actor.health == 0 && participants > 1 && standing == 0) phase = "Party down";
            else if (awaitingFirstStep && actor.loadout != 0) phase = MoveHint;
#endif
            var target = slime.health == 0 ? EnemyName + " defeated" : $"{EnemyName}: {slime.health} HP";
            GUI.Box(new Rect(12, 54, 600, 30), $"{phase}   |   {target}   |   Standing: {standing}/{participants}");
#if PROTOTYPE_NIGHT_SPLIT_GALLERY
            if (runComplete)
            {
                // The party can cross the loop again before requesting replay.
                var action = actor.health == 0 ? "[R] Recover to replay" :
                    !canWake ? "[N] Replay slime" :
                    occupied ? "Clear the plinth to replay the Sentinel" : "[N] Replay Sentinel";
                status = action + "   |   [Esc] Leave Game";
            }
            else
#endif
            if (actor.health == 0)
#if PROTOTYPE_NIGHT_SPLIT_GALLERY
                status = "[R] Recover near spawn with full HP   |   Keep class and gear   |   [Esc] Leave Game";
#else
                status = "[R] Recover at spawn with full HP   |   Keep your class and gear";
#endif
            else if (slime.health == 0)
            {
#if PROTOTYPE_NIGHT_SPLIT_GALLERY
                status = !canWake ? "Complete the north loop for the Sentinel   |   [N] Replay slime instead" :
                    occupied ? "Clear the plinth 3 steps south of the junction, then press N." :
                    "[N] Wake the Sentinel south of the junction   |   HP and gear carry over";
#else
                var next = canWake ? (occupied ? "Slime (plinth occupied)" : "Wake the Sentinel") : "Face a tougher slime";
                status = $"[N] {next}   |   Your HP and gear carry over";
#endif
            }
            else if (actor.loadout == 0)
            {
                statusHeight = 110;
                var goal = sentinel ? "Sentinel: step off its firing line after a hit." : "Defeat the slime. Watch for a counter at close range.";
                status = $"Dungeon {room.WorldSeed}   |   {goal}\n" +
                    "[1] Knight: Sword for quick hits or Hammer for heavy hits\n" +
                    "[2] Archer: Bow at range, Knife up close. Q switches to manual.\n" +
                    "[3] Wizard: Spark at range or Burst up close\n" +
#if PROTOTYPE_NIGHT_SPLIT_GALLERY
                    (awaitingFirstStep ? MoveHint + "    " : "") + "Space: Attack or cast    Q: Switch";
#else
                    "WASD: Move    Mouse: Look    Space: Attack or cast    Q: Switch";
#endif
            }
#else
            const int top = 54;
            var prefix = $"Slime: {slime.health} HP | ";
            if (slime.health == 0) status = "Slime defeated";
            else if (actor.loadout == 0)
                status = "[1] Knight: Sword / Hammer   [2] Archer: Bow / Knife   [3] Wizard: Spark / Burst";
#endif
            else if (actor.loadout == 3)
            {
                var burst = actor.equipment == "Burst";
                var other = burst ? "Spark" : "Burst";
                var hint = burst ? "Adjacent, 2 dmg, 3s" : "Clear 1-5, 1 dmg, 2s";
#if ENCOUNTER_LOOP
                if (!sentinel && !burst && slime.health == FreshReplayHP) hint = "Clear 1-5, 2s";
#endif
                status = $"{prefix}Wizard: {actor.equipment} | Q: {other} | Space: Cast | {hint}";
            }
            else if (actor.loadout == 2)
            {
                var bow = actor.equipment == "Bow";
                var mode = actor.manualEquipment ? "Manual" : "Auto";
                var other = bow ? "Knife" : "Bow";
                var hint = bow ? "Clear path, 2-5 steps" : "Adjacent tile";
                status = $"{prefix}Archer: {actor.equipment} ({mode}) | Q: {other} | Space: Attack | {hint}";
            }
            else
            {
                var hammer = actor.equipment == "Hammer";
                var other = hammer ? "Sword" : "Hammer";
                var hint = hammer ? "2 dmg, 2s" : "1 dmg, 0s";
                status = $"{prefix}Knight: {actor.equipment} | Q: {other} | Space: Attack | Adjacent, {hint}";
            }
#if ENCOUNTER_LOOP
            if (slime.health == 0 && clearSummary != null)
            {
                status = clearSummary + "\n" + status;
                statusHeight = 50;
            }
            var tactic = Tactic(steps);
            if (tactic != null)
            {
                status += "\n" + tactic;
                statusHeight = 50;
            }
#endif
            GUI.Box(new Rect(12, top, 600, statusHeight), status);
            var feedbackTop = top + statusHeight + 4;
            var hit = Time.unscaledTime < hitUntil ? $"  |  {EnemyName} countered!" : "";
            GUI.Box(new Rect(12, feedbackTop, 260, 30), $"Your HP: {actor.health}{hit}");
            if (Time.unscaledTime < damageUntil)
                GUI.Box(new Rect(276, feedbackTop, 200, 30), $"{EnemyName} lost {damage} HP");
            else if (slime.health > 0 && actor.health > 0 && actor.loadout != 0)
                GUI.Box(new Rect(276, feedbackTop, 200, 30), steps == 1 ? "Adjacent" : $"Distance: {steps} steps");
#if ENCOUNTER_LOOP
            if (showTrail && view != null)
            {
                var mark = discovery != null && Time.unscaledTime < discoveryUntil ? "New: " : "";
                var bearing = trail.ReturnHint(view.localEulerAngles.y, slime);
#if PROTOTYPE_NIGHT_SPLIT_GALLERY
                var objective = runComplete ? "Explore freely" : sentinel ? "Sentinel: south of junction" :
                    trail.GalleryHint(view.localEulerAngles.y, slime);
#else
                var objective = sentinel && slime.health > 0 ? "Break the Sentinel" : trail.Objective(slime);
#endif
                GUI.Box(new Rect(12, feedbackTop + 34, 600, 30),
                    $"{mark}{trail.Place}  |  Visited: {trail.Discovered}  |  {objective}  |  {bearing}");
            }
#endif
        }
    }
}
