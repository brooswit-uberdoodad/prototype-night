using System;
using System.Collections.Generic;
using StaticVoid;
using UnityEngine;

namespace PrototypeNight
{
    // How a melee swing reads, from what the server confirmed and nothing else.
    // Display only: no input, no intents, no change to timing or rules.
    //
    // Each confirmed swing (StaticVoidCharacterDriver.SwingConfirmed) draws a
    // short swipe on the server-confirmed arc. The release shows the whole
    // clipped swipe at once; it shrinks in place instead of growing with the
    // hand. The first-person weapon snaps to its finish and lowers to recover.
    // Older servers
    // that do not send melee timings keep the legacy growing ribbon.
    //
    // Contacts come from the server's strike rows for that swing (Static Void
    // strikes_in_my_room): who the blade actually met, in blade order, and
    // whether each was hit, killed or blocked. Nothing is guessed from where
    // characters appear to stand. A hit or a kill gets a brief burst of voxel
    // blood on that character when the blade reaches it, whether or not it
    // rolled a reaction; a blocked strike gets sparks and a clank on the
    // shield (the engine plays its recoil) and no blood. A wall stop gets
    // sparks, dust and a thud where the blade stopped. A miss gets nothing but
    // its trail. A world server from before strike rows shows no character
    // effects, only trails and walls.
    [DefaultExecutionOrder(100)]
    public sealed class PrototypeNightCombatFeel : MonoBehaviour
    {
        public StaticVoidRoomSession session;

        // The engine's sweep (Static Void sweep.ts defaults; Prototype Night
        // keeps them): blade reach and target radius, in world cells, and the
        // old whole-clip cut, for a server that sends no melee timings.
        const float Reach = 1.5f, TargetRadius = .4f, LegacySwingSeconds = .45f;
        // Chest height over the feet (the server's BODY * CHEST).
        const float Chest = 1.8f * .55f;
        const float EyeHeight = 1.6f;
        // The trail: the band near the blade's tip, and how long it lasts.
        const float TrailInner = 1.05f, TrailOuter = 1.45f, TrailDroop = .12f;
        const float FadeMiss = .2f, FadeStop = .09f; // legacy untimed swings

        public static void Install()
        {
            StaticVoidSessionMenu.SessionStarted -= Started;
            StaticVoidSessionMenu.SessionStarted += Started;
        }

        static void Started(StaticVoidRoomSession session, StreamedWorld world)
        {
            if (session == null) return;
            var feel = session.GetComponent<PrototypeNightCombatFeel>();
            if (feel == null) feel = session.gameObject.AddComponent<PrototypeNightCombatFeel>();
            feel.session = session;
            feel.Watch();
            if (session.GetComponent<PrototypeNightBowString>() == null)
                session.gameObject.AddComponent<PrototypeNightBowString>().session = session;
            // The scene's camera has no listener; the thud and clank need one.
            if (FindObjectOfType<AudioListener>() == null && Camera.main != null)
                Camera.main.gameObject.AddComponent<AudioListener>();
        }

        StaticVoidRoomSession watched;

        void OnEnable() { StaticVoidCharacterDriver.SwingConfirmed += Swung; Watch(); }
        void Start() => Watch();
        void OnDisable()
        {
            StaticVoidCharacterDriver.SwingConfirmed -= Swung;
            if (watched != null) watched.StrikesChanged -= Strikes;
            watched = null;
            foreach (var trail in trails)
            {
                if (trail.shown != null) Destroy(trail.shown);
                if (trail.mesh != null) Destroy(trail.mesh);
            }
            trails.Clear();
            RestoreSwordScale();
        }

        void Watch()
        {
            if (session == null || watched == session) return;
            if (watched != null) watched.StrikesChanged -= Strikes;
            watched = session;
            session.StrikesChanged += Strikes;
        }

        // ------------------------------------------------------------ strikes
        // Strike rows from live frames, kept a few seconds by swinger and swing
        // seq: a swing finds its rows whichever stream arrives first, and even
        // after a newer swing replaced them. Rows in a room's first snapshot
        // are strikes that already happened and never show.
        sealed class SeenStrikes { public readonly List<StaticVoidStrike> rows = new List<StaticVoidStrike>(); public float at; }
        readonly Dictionary<string, SeenStrikes> seenStrikes = new Dictionary<string, SeenStrikes>();
        readonly HashSet<string> oldStrikes = new HashSet<string>();
        static string StrikeKey(string by, uint swing) => Id(by) + ":" + swing;

        void Strikes(StaticVoidStrikeFrame frame)
        {
            if (frame?.rows == null) return;
            if (frame.initial)
            {
                foreach (var r in frame.rows) oldStrikes.Add(StrikeKey(r.by, r.swing));
                return;
            }
            float now = Time.time;
            foreach (var r in frame.rows)
            {
                var key = StrikeKey(r.by, r.swing);
                if (oldStrikes.Contains(key)) continue;
                if (!seenStrikes.TryGetValue(key, out var seen)) seenStrikes[key] = seen = new SeenStrikes { at = now };
                bool have = false;
                foreach (var s in seen.rows) if (s.place == r.place) { have = true; break; }
                if (!have) seen.rows.Add(r);
            }
        }

        readonly List<string> staleStrikes = new List<string>();
        void ForgetOldStrikes()
        {
            staleStrikes.Clear();
            foreach (var pair in seenStrikes) if (Time.time - pair.Value.at > 5) staleStrikes.Add(pair.Key);
            foreach (var key in staleStrikes) seenStrikes.Remove(key);
        }

        static string Id(string identity)
        {
            if (string.IsNullOrEmpty(identity)) return "";
            var id = identity.Trim().ToLowerInvariant();
            return id.StartsWith("0x") ? id.Substring(2) : id;
        }

        // ------------------------------------------------------------ swings
        sealed class Contact
        {
            public string identity;        // a player's, else ""
            public bool blocked;
            public float progress;         // degrees along the arc the blade meets it
            public Func<Vector3> feet;     // where the target stands now
            public bool fired;
        }

        sealed class Trail
        {
            public StaticVoidSwing swing;
            public Func<Vector3> feet;     // the swinger's feet, followed
            public Vector3 forward, right;
            public float started, stopAt, fadeFor;
            public float seconds;          // the active cut: the blade crosses the whole arc in this
            public bool stopped, rightToLeft;
            public List<Contact> contacts = new List<Contact>();
            public Vector3 origin;         // the swinger's feet as it swung
            public float stopProgress;
            public bool resolved;          // its strike rows are read
            public bool wallFired;
            public GameObject shown;
            public Mesh mesh;
            public bool local, smear;
            public int smearFrame = -1;
            public float smearShownAt, viewRecovery;
            public float smearLength;
            public float? smearSwordTip;
            // For the local sword only: measured tip height over the feet at
            // each visible blade angle. The tail keeps its earlier heights.
            public List<Vector2> swordHeights;
        }

        readonly List<Trail> trails = new List<Trail>();

        void Swung(StaticVoidSwing w)
        {
            if (session == null || string.IsNullOrEmpty(w.identity) || w.arc <= 0) return;
            if (!string.IsNullOrEmpty(session.RoomId) && !string.IsNullOrEmpty(w.roomId) && w.roomId != session.RoomId) return;
            var feet = FeetOf(w.identity);
            if (feet == null) return;
            var f = new Vector3((float)w.fx, 0, (float)w.fz);
            if (f.sqrMagnitude < 1e-6f) f = Vector3.forward;
            f.Normalize();
            var arc = (float)w.arc;
            var stop = w.reason == "end" ? arc : Mathf.Clamp((float)w.stop, 0, arc);
            // The weapon's own active cut (server/rules.ts items[].swing), the
            // same time the engine plays the swing clip's cut over.
            bool timed = session.TryMeleeTiming(w.weapon, out var timing) && timing.ActiveSeconds > 0;
            float seconds = timed ? timing.ActiveSeconds : LegacySwingSeconds;
            var t = new Trail
            {
                swing = w, local = Id(w.identity) == Id(session.Identity), feet = feet, forward = f, right = new Vector3(f.z, 0, -f.x),
                started = Time.time, rightToLeft = w.side != "lr",
                seconds = seconds, smear = timed, stopAt = seconds * stop / arc,
                viewRecovery = timed ? Mathf.Max(.10f, timing.RecoverySeconds) : SwordSettle,
                fadeFor = w.reason == "end" ? FadeMiss : FadeStop,
            };
            t.origin = feet();
            t.stopProgress = stop;
            t.resolved = w.hits == 0;
            trails.Add(t);
        }

        // The angle right of facing at a progress along the arc (sweep.ts angleAt).
        static float AngleAt(bool rightToLeft, float arc, float p) => rightToLeft ? arc / 2 - p : p - arc / 2;
        static float ProgressOf(bool rightToLeft, float arc, float a) => rightToLeft ? arc / 2 - a : a + arc / 2;

        static Vector3 Direction(Vector3 forward, Vector3 right, float degreesRight)
        {
            var r = degreesRight * Mathf.Deg2Rad;
            return forward * Mathf.Cos(r) + right * Mathf.Sin(r);
        }

        // The swing's strike rows: who the server says the blade met, in
        // order. They can land before or after the swing row, so a trail
        // looks until it has them all (or its swing is long over).
        void Resolve(Trail t, float age)
        {
            if (t.resolved) return;
            seenStrikes.TryGetValue(StrikeKey(t.swing.identity, t.swing.seq), out var seen);
            var rows = seen != null ? new List<StaticVoidStrike>(seen.rows) : new List<StaticVoidStrike>();
            if (rows.Count < t.swing.hits && age < t.seconds + 1f) return;
            t.resolved = true;
            rows.Sort((x, y) => x.place.CompareTo(y.place));
            float arc = (float)t.swing.arc, last = 0;
            foreach (var r in rows)
            {
                var c = ContactFor(r);
                if (c == null) continue;
                // Where along the arc the blade gets there, from where it stood.
                var d = new Vector3((float)r.x - t.origin.x, 0, (float)r.z - t.origin.z);
                float p = d.sqrMagnitude < 1e-6f ? 0
                    : ProgressOf(t.rightToLeft, arc, Mathf.Atan2(Vector3.Dot(d, t.right), Vector3.Dot(d, t.forward)) * Mathf.Rad2Deg);
                c.progress = Mathf.Clamp(Mathf.Max(p, last), 0, t.stopProgress);
                last = c.progress;
                t.contacts.Add(c);
            }
        }

        Contact ContactFor(StaticVoidStrike r)
        {
            if (r.outcome != "hit" && r.outcome != "kill" && r.outcome != "blocked") return null;
            var target = r.target ?? "";
            // Where the server says it stood, feet height included: the
            // fallback when its model is gone (a finishing blow), on its floor.
            var at = new Vector3((float)r.x, (float)r.y, (float)r.z);
            var c = new Contact { identity = "", blocked = r.outcome == "blocked" };
            if (target == "creature")
            {
                var room = session.RoomId;
                c.feet = () => Character(StaticVoidCharacters.Creature, room, at);
            }
            else if (target.StartsWith("npc:"))
            {
                var key = target.Substring(4);
                string kind = null;
                foreach (var n in session.Npcs) if (n.key == key) { kind = "npc:" + n.creature; break; }
                c.feet = kind == null ? (Func<Vector3>)(() => at) : () => Character(kind, key, at);
            }
            else if (target.StartsWith("player:"))
            {
                c.identity = Id(target.Substring(7));
                Func<Vector3> feet = null;
                foreach (var p in session.Players ?? Array.Empty<StaticVoidPlayerState>())
                    if (Id(p.identity) == c.identity) { feet = FeetOf(p.identity); break; }
                c.feet = feet ?? (() => at);
            }
            else return null;
            return c;
        }

        static Vector3 Character(string kind, string key, Vector3 fallback)
        {
            var c = StaticVoidCharacters.Find(kind, key);
            return c != null ? c.transform.position : fallback;
        }

        // A player's feet: the local player stands under the camera; everyone
        // else is their drawn character.
        Func<Vector3> FeetOf(string identity)
        {
            if (Id(identity) == Id(session.Identity))
                return () =>
                {
                    var cam = Camera.main;
                    return cam != null ? cam.transform.position - Vector3.up * EyeHeight : Vector3.zero;
                };
            var c = StaticVoidCharacters.Find(StaticVoidCharacters.Player, identity);
            if (c == null) return null;
            Vector3 last = c.transform.position;
            return () =>
            {
                if (c != null) last = c.transform.position;
                return last;
            };
        }

        void LateUpdate()
        {
            float now = Time.time;
            bool posedLocal = false;
            var viewRig = FindViewRig();
            FitViewSword(viewRig);
            for (int i = trails.Count - 1; i >= 0; i--)
            {
                var t = trails[i];
                float age = now - t.started;
                float finish = t.smear ? (t.local ? ViewRecovery(t) : 0) + SwipeFlashSeconds
                    : t.stopAt + Mathf.Max(t.fadeFor + .02f, t.local ? SwordSettle : 0);
                float visualAge = t.smear && t.smearFrame >= 0 ? now - t.smearShownAt : age;
                if (visualAge > finish && (!t.smear || t.smearFrame >= 0) && AllFired(t))
                {
                    if (t.shown != null) Destroy(t.shown);
                    if (t.mesh != null) Destroy(t.mesh);
                    trails.RemoveAt(i);
                    continue;
                }
                var arc = (float)t.swing.arc;
                var stopProgress = arc * Mathf.Clamp01(t.stopAt / t.seconds);
                // Present the confirmed cut as a release, not as a visible
                // traversal of the blade. It lands even on a slow render frame.
                var head = t.smear ? stopProgress : Mathf.Min(arc * age / t.seconds, stopProgress);
                var origin = t.feet();
                if (t.local && !posedLocal)
                {
                    posedLocal = true;
                    if (t.smear) PoseViewRelease(viewRig, t, origin, stopProgress,
                        t.smearFrame < 0 ? 0 : visualAge);
                    else PoseViewSword(viewRig, t, origin, head, age);
                }
                Resolve(t, age);
                foreach (var c in t.contacts)
                {
                    if (c.fired || head + 1e-3f < c.progress || (!t.smear && age < .05f)) continue;
                    c.fired = true;
                    Impact(t, c, t.smear ? t.origin : origin);
                }
                if (!t.wallFired && t.swing.reason == "wall" && (t.smear || age >= t.stopAt))
                {
                    t.wallFired = true;
                    Wall(t, t.smear ? t.origin : origin, AngleAt(t.rightToLeft, arc, stopProgress));
                }
                if (t.smear)
                {
                    // The swipe leaves the weapon at release and lives in
                    // world space. All angles appear together, then fade.
                    if (t.smearFrame < 0)
                    {
                        t.smearFrame = Time.frameCount;
                        t.smearShownAt = now;
                        var rig = t.local ? viewRig : StaticVoidCharacters.Find(StaticVoidCharacters.Player, t.swing.identity);
                        var held = rig != null && rig.ShownModel("grip.r") == t.swing.weapon ? rig.HeldIn("grip.r") : null;
                        var mesh = held != null ? held.GetComponent<MeshFilter>()?.sharedMesh : null;
                        if (mesh != null)
                        {
                            var size = Vector3.Scale(mesh.bounds.size, held.lossyScale);
                            t.smearLength = Mathf.Max(Mathf.Abs(size.x), Mathf.Abs(size.y), Mathf.Abs(size.z));
                            if (t.local) t.smearSwordTip = mesh.bounds.max.y * Mathf.Abs(held.lossyScale.y);
                        }
                        DrawTrail(t, t.origin, stopProgress, 1);
                    }
                    else if (t.shown != null && t.shown.activeSelf)
                    {
                        if (visualAge >= SwipeFlashSeconds) t.shown.SetActive(false);
                        else DrawTrail(t, t.origin, stopProgress, 1 - visualAge / SwipeFlashSeconds);
                    }
                }
                else
                {
                    float fade = age <= t.stopAt ? 1 : 1 - Mathf.Clamp01((age - t.stopAt) / t.fadeFor);
                    DrawTrail(t, origin, head, fade);
                }
            }
            StepParticles(Time.deltaTime);
            ForgetOldStrikes();
        }

        static bool AllFired(Trail t)
        {
            if (!t.resolved) return false;
            foreach (var c in t.contacts) if (!c.fired) return false;
            return t.swing.reason != "wall" || t.wallFired;
        }

        void Impact(Trail t, Contact c, Vector3 swingerFeet)
        {
            var feet = c.feet();
            var toward = swingerFeet - feet;
            toward.y = 0;
            if (toward.sqrMagnitude < 1e-6f) toward = -t.forward;
            toward.Normalize();
            bool local = c.identity != "" && c.identity == Id(session.Identity);
            var point = feet + Vector3.up * Chest + toward * (TargetRadius * .8f);
            if (local)
            {
                // Hit in first person: show it low in view, toward the attacker.
                var cam = Camera.main;
                if (cam != null) point = cam.transform.position + Vector3.down * .45f + toward * .45f;
            }
            if (c.blocked)
            {
                // The engine plays the shield's recoil; here only the clank.
                var shield = ShieldPoint(c.identity) ?? point;
                Burst(shield, toward, Spark, 9, .045f, 3.2f, .22f, .5f);
                Sound(Clank, shield, .55f);
                return;
            }
            var away = -toward;
            Burst(point, away + Vector3.up * .3f, Blood, 10, .07f, 2.0f, .5f, 9);
            Burst(point, away, BloodDark, 5, .09f, 1.2f, .55f, 9);
        }

        // The defender's raised shield, where the third-person rig holds it.
        Vector3? ShieldPoint(string identity)
        {
            if (identity == Id(session.Identity)) return null;
            foreach (var p in session.Players ?? Array.Empty<StaticVoidPlayerState>())
            {
                if (Id(p.identity) != identity) continue;
                var c = StaticVoidCharacters.Find(StaticVoidCharacters.Player, p.identity);
                var held = c != null ? c.HeldIn("shield.l") ?? c.HeldIn("shield.r") : null;
                return held != null ? held.position : (Vector3?)null;
            }
            return null;
        }

        void Wall(Trail t, Vector3 feet, float degreesRight)
        {
            var dir = Direction(t.forward, t.right, degreesRight);
            var from = feet + Vector3.up * Chest;
            var point = from + dir * (Reach - .1f);
            if (Physics.Raycast(from, dir, out var hit, Reach + .2f, ~0, QueryTriggerInteraction.Ignore))
                point = hit.point - dir * .03f;
            Burst(point, -dir, Spark, 10, .04f, 3.6f, .2f, .5f);
            Burst(point, -dir + Vector3.up * .5f, Dust, 7, .09f, .7f, .6f, -.6f);
            Sound(Thud, point, .8f);
        }

        // The sweep owns the horizontal blade path and its stop. The sword
        // owns vertical motion; the local ribbon remembers that silhouette.
        const float SwordSettle = .22f, ViewSwordScale = .82f;
        Camera viewOwner;
        VoxelCharacter viewRigCache;
        Transform fittedSword;
        Vector3 originalSwordScale;

        VoxelCharacter FindViewRig()
        {
            var cam = Camera.main;
            if (cam == viewOwner && viewRigCache != null) return viewRigCache;
            viewOwner = cam;
            viewRigCache = null;
            if (cam == null) return null;
            foreach (var rig in cam.GetComponentsInChildren<VoxelCharacter>())
                if (rig.Rig?.id == StaticVoidCharacters.ViewModel) return viewRigCache = rig;
            return null;
        }

        void RestoreSwordScale()
        {
            if (fittedSword != null) fittedSword.localScale = originalSwordScale;
            fittedSword = null;
        }

        void FitViewSword(VoxelCharacter rig)
        {
            var sword = rig != null && rig.ShownModel("grip.r") == "sword"
                ? rig.HeldIn("grip.r") : null;
            if (sword == fittedSword) return;
            RestoreSwordScale();
            if (sword == null) return;
            fittedSword = sword;
            originalSwordScale = sword.localScale;
            // Use the same lens fit at rest, on wind-up, and throughout the
            // cut. Never resize on impact or resize a world/other item mesh.
            sword.localScale = originalSwordScale * ViewSwordScale;
        }

        static float CutPitch(float phase) => Mathf.Lerp(15f, -9f, phase);
        static float CutGripHeight(float phase) => EyeHeight - .34f + .05f * Mathf.Sin(Mathf.PI * phase);

        const float SwipeFlashSeconds = .075f;

        // The engine keeps the same cooldown. This is only the view: a snap
        // at release, a short recoil/downstroke, then a return from below.
        static float ViewRecovery(Trail t) => t.swing.reason == "end"
            ? t.viewRecovery : Mathf.Max(t.viewRecovery, .27f);

        void PoseViewRelease(VoxelCharacter rig, Trail t, Vector3 feet, float stop, float age)
        {
            float duration = ViewRecovery(t);
            if (rig == null || age >= duration || rig.ShownModel("grip.r") != t.swing.weapon) return;
            var weapon = rig.HeldIn("grip.r");
            var hand = rig.Bone("hand.r");
            var forearm = rig.Bone("forearm.r");
            var mesh = weapon != null ? weapon.GetComponent<MeshFilter>()?.sharedMesh : null;
            if (mesh == null || hand == null || forearm == null) return;

            float arc = (float)t.swing.arc, phase = Mathf.Clamp01(stop / arc);
            float sign = t.rightToLeft ? 1 : -1;
            var finish = Direction(t.forward, t.right, AngleAt(t.rightToLeft, arc, stop));
            var guide = feet + t.right * (.60f * Mathf.SmoothStep(1, -1, phase) * sign)
                + t.forward * (.78f + .17f * Mathf.Sin(Mathf.PI * phase));
            var flatTip = feet + finish * TrailOuter;
            var yaw = (flatTip - guide).normalized;
            if (yaw.sqrMagnitude < .0001f) yaw = finish;

            // Keep the finish direction during withdrawal. Only blend back to
            // the ready pose after lowering, so recovery never reads as a
            // second, slow sweep across the player's face.
            float lower = Mathf.SmoothStep(0, 1, Mathf.Clamp01(age / Mathf.Min(.085f, duration * .45f)));
            float returnWeight = Mathf.SmoothStep(0, 1, Mathf.InverseLerp(duration * .60f, duration, age));
            float pitch = (CutPitch(phase) - 24f * lower) * Mathf.Deg2Rad;
            var along = yaw * Mathf.Cos(pitch) + Vector3.up * Mathf.Sin(pitch);
            var aim = Quaternion.AngleAxis(sign * Mathf.Lerp(-24, 42, phase), along)
                * Quaternion.LookRotation(Vector3.Cross(Vector3.up, yaw), along);
            var localTip = new Vector3(mesh.bounds.center.x, mesh.bounds.max.y, mesh.bounds.center.z);
            var offset = aim * Vector3.Scale(localTip, weapon.lossyScale);
            float pull = t.swing.reason == "end" ? .17f : .30f;
            var tip = flatTip - t.forward * (pull * lower)
                + Vector3.up * (CutGripHeight(phase) + offset.y - .60f * lower);
            var baseTip = weapon.TransformPoint(localTip);
            var baseRotation = weapon.rotation;
            var grip = tip - offset;
            var elbow = feet + Vector3.up * (EyeHeight - .79f) + t.right * .20f + t.forward * .10f;
            var forearmUp = (elbow - grip).normalized;
            var forearmForward = Vector3.ProjectOnPlane(t.forward, forearmUp).normalized;
            if (forearmForward.sqrMagnitude > .0001f)
                forearm.rotation = Quaternion.Slerp(Quaternion.LookRotation(forearmForward, forearmUp),
                    forearm.rotation, returnWeight);
            var goal = Quaternion.Slerp(aim, baseRotation, returnWeight);
            hand.rotation = goal * Quaternion.Inverse(weapon.rotation) * hand.rotation;
            forearm.position += Vector3.Lerp(tip, baseTip, returnWeight) - weapon.TransformPoint(localTip);
        }

        void PoseViewSword(VoxelCharacter rig, Trail t, Vector3 feet, float head, float age)
        {
            float after = Mathf.Max(0, age - t.stopAt);
            if (rig == null || fittedSword == null || after >= SwordSettle) return;
            var forearm = rig.Bone("forearm.r");
            var hand = rig.Bone("hand.r");
            var weapon = fittedSword;
            var mesh = weapon.GetComponent<MeshFilter>()?.sharedMesh;
            if (forearm == null || hand == null || mesh == null) return;

            float arc = (float)t.swing.arc;
            float recovery = Mathf.Clamp01(after / SwordSettle);
            bool contact = t.swing.reason != "end";
            float settleBeat = Mathf.Sin(Mathf.PI * Mathf.Pow(recovery, .65f));
            float angle = AngleAt(t.rightToLeft, arc, head);
            float sign = t.rightToLeft ? 1 : -1;
            float deflection = (contact ? Mathf.Min(13, head) : -8f) * settleBeat;
            var radial = Direction(t.forward, t.right, angle + sign * deflection);
            float reach = TrailOuter - settleBeat * (contact ? .23f : .03f);
            var flatTip = feet + radial * reach;

            // Lead with the cutting edge, not the forearm. The wrist begins
            // slightly raised, flattens across the middle, and rolls down
            // through the finish. The grip stays low and reaches out.
            float phase = Mathf.Clamp01(head / arc);
            float cross = Mathf.SmoothStep(1, -1, phase) * sign;
            float drive = Mathf.Sin(Mathf.PI * phase);
            var guide = feet + t.right * (.60f * cross - (contact ? 0 : .14f * sign * settleBeat))
                + t.forward * (.78f + .17f * drive - (contact ? .19f * settleBeat : 0));
            var bladeYaw = (flatTip - guide).normalized;
            if (bladeYaw.sqrMagnitude < .0001f) bladeYaw = radial;
            float pitch = (CutPitch(phase)
                + (contact ? 8f : -4f) * settleBeat) * Mathf.Deg2Rad;
            var along = bladeYaw * Mathf.Cos(pitch) + Vector3.up * Mathf.Sin(pitch);
            var normal = Vector3.Cross(Vector3.up, bladeYaw);
            var aimed = Quaternion.AngleAxis(sign * Mathf.Lerp(-24, 42, phase), along)
                * Quaternion.LookRotation(normal, along);
            var localTip = new Vector3(mesh.bounds.center.x, mesh.bounds.max.y, mesh.bounds.center.z);
            var tipOffset = aimed * Vector3.Scale(localTip, weapon.lossyScale);
            float gripHeight = CutGripHeight(phase) - (contact ? 0 : .05f * settleBeat);
            // Solve only X/Z against the arc. Height comes from the actual
            // wrist pitch and grip, not the old chest-height ribbon.
            var tip = flatTip + Vector3.up * (gripHeight + tipOffset.y);
            float weight = 1f - Mathf.SmoothStep(0, 1, recovery);
            if (t.stopAt > .06f) weight *= Mathf.SmoothStep(0, 1, Mathf.Clamp01(age / .035f));

            // Aim the forearm toward the hand from low on the right, then
            // rotate the wrist separately. Translating the connected arm
            // after that keeps the grip in the palm and the tip on the trail.
            var originalTip = weapon.TransformPoint(localTip);
            var originalWeapon = weapon.rotation;
            var goal = Quaternion.Slerp(originalWeapon, aimed, weight);
            var grip = tip - tipOffset;
            var elbow = feet + Vector3.up * (EyeHeight - .79f)
                + t.right * .20f + t.forward * .10f;
            var forearmUp = (elbow - grip).normalized;
            var forearmForward = Vector3.ProjectOnPlane(t.forward, forearmUp).normalized;
            if (forearmForward.sqrMagnitude > .0001f)
                forearm.rotation = Quaternion.Slerp(forearm.rotation,
                    Quaternion.LookRotation(forearmForward, forearmUp), weight);
            hand.rotation = goal * Quaternion.Inverse(weapon.rotation) * hand.rotation;
            forearm.position += Vector3.Lerp(originalTip, tip, weight) - weapon.TransformPoint(localTip);
            if (age <= t.stopAt)
                RememberSwordHeight(t, head, weapon.TransformPoint(localTip).y - feet.y);
            else if (t.swordHeights == null || t.swordHeights[t.swordHeights.Count - 1].x < head)
            {
                // The first rendered frame at the stop can already be in
                // recovery. Finish the trail at the contact pose, then leave
                // it there rather than letting recoil drag the mark up/down.
                float contactPitch = CutPitch(phase) * Mathf.Deg2Rad;
                float cuttingTipY = CutGripHeight(phase)
                    + localTip.y * weapon.lossyScale.y * Mathf.Sin(contactPitch);
                RememberSwordHeight(t, head, cuttingTipY);
            }
        }

        static void RememberSwordHeight(Trail t, float progress, float height)
        {
            if (t.swordHeights == null) t.swordHeights = new List<Vector2>(32);
            var points = t.swordHeights;
            if (points.Count > 0 && progress <= points[points.Count - 1].x + .001f) return;
            points.Add(new Vector2(progress, height));
        }

        static float SwordHeightOffset(Trail t, float progress)
        {
            var points = t.swordHeights;
            if (points == null) return 0;
            float height = points[0].y;
            for (int i = 1; i < points.Count; ++i)
            {
                var previous = points[i - 1];
                var next = points[i];
                height = Mathf.Lerp(previous.y, next.y, Mathf.InverseLerp(previous.x, next.x, progress));
                if (progress <= next.x) break;
            }
            return height - (Chest - TrailDroop);
        }

        // ------------------------------------------------------------ trail
        static readonly Color TrailHead = new Color(.96f, .97f, 1f), TrailTail = new Color(.55f, .62f, .72f);
        const int TrailSegments = 24;

        void DrawTrail(Trail t, Vector3 feet, float head, float fade)
        {
            if (t.shown == null)
            {
                var material = StaticVoidCharacters.Library?.material;
                if (material == null) return;
                t.shown = new GameObject("Prototype Night Swing Trail");
                t.mesh = new Mesh { name = "swing trail" };
                t.mesh.MarkDynamic();
                t.shown.AddComponent<MeshFilter>().sharedMesh = t.mesh;
                var r = t.shown.AddComponent<MeshRenderer>();
                r.sharedMaterial = material;
                r.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
                r.receiveShadows = false;
            }
            var arc = (float)t.swing.arc;
            // A short trail: it trails the head by part of the arc, thinning
            // toward its tail, and the whole of it thins out as it fades.
            float span = Mathf.Max(45, arc * .7f);
            float tail = t.smear ? 0 : Mathf.Max(0, head - span);
            var vertices = new List<Vector3>();
            var colors = new List<Color>();
            var triangles = new List<int>();
            var center = feet + Vector3.up * Chest;
            if (head - tail > .5f && fade > 0)
            {
                for (int i = 0; i <= TrailSegments; i++)
                {
                    float p = Mathf.Lerp(tail, head, i / (float)TrailSegments);
                    float u = (p - tail) / Mathf.Max(1e-3f, head - tail);     // 0 tail, 1 head
                    float width = Mathf.SmoothStep(0, 1, u) * fade;
                    var dir = Direction(t.forward, t.right, AngleAt(t.rightToLeft, arc, p));
                    float mid = (TrailInner + TrailOuter) / 2, half = (TrailOuter - TrailInner) / 2 * width;
                    float height = SwordHeightOffset(t, p);
                    if (t.smear)
                    {
                        // Taper the ends and let the equipped mesh set the
                        // streak's thickness, not the attack's reach.
                        float thickness = t.smearLength > 0
                            ? Mathf.Lerp(.13f, .36f, Mathf.Clamp01(t.smearLength)) : .22f;
                        half = thickness * .5f * Mathf.Sin(Mathf.PI * u) * fade;
                        float phase = Mathf.Clamp01(p / arc);
                        if (t.smearSwordTip.HasValue)
                            height = CutGripHeight(phase) + t.smearSwordTip.Value * Mathf.Sin(CutPitch(phase) * Mathf.Deg2Rad)
                                - (Chest - TrailDroop);
                    }
                    var bandCenter = center + Vector3.up * height;
                    var inner = bandCenter + dir * (mid - half) + Vector3.down * (TrailDroop * (mid - half - TrailInner) / (TrailOuter - TrailInner));
                    var outer = bandCenter + dir * (mid + half) + Vector3.down * (TrailDroop * (mid + half - TrailInner) / (TrailOuter - TrailInner));
                    vertices.Add(inner);
                    vertices.Add(outer);
                    var color = Color.Lerp(TrailTail, TrailHead, u);
                    colors.Add(color);
                    colors.Add(color);
                    if (i > 0)
                    {
                        int a = (i - 1) * 2, b = a + 1, c = a + 2, d = a + 3;
                        // Both faces: seen from above in first person, from the side by others.
                        triangles.AddRange(new[] { a, c, b, b, c, d, a, b, c, b, d, c });
                    }
                }
            }
            t.mesh.Clear();
            t.mesh.SetVertices(vertices);
            t.mesh.SetColors(colors);
            t.mesh.SetTriangles(triangles, 0);
            t.mesh.RecalculateBounds();
        }

        // ------------------------------------------------------------ particles
        static readonly Color Blood = new Color(.62f, .05f, .05f), BloodDark = new Color(.36f, .02f, .02f);
        static readonly Color Spark = new Color(1f, .86f, .45f), Dust = new Color(.55f, .5f, .43f);

        sealed class Bit
        {
            public Transform t;
            public Vector3 velocity;
            public float age, life, size, gravity;
        }

        readonly List<Bit> live = new List<Bit>();
        readonly Dictionary<Color, Stack<Transform>> idle = new Dictionary<Color, Stack<Transform>>();
        readonly Dictionary<Transform, Color> colorOf = new Dictionary<Transform, Color>();
        static readonly Dictionary<Color, Mesh> cubes = new Dictionary<Color, Mesh>();

        void Burst(Vector3 point, Vector3 direction, Color color, int count, float size, float speed, float life, float gravity)
        {
            direction = direction.sqrMagnitude > 1e-6f ? direction.normalized : Vector3.up;
            for (int i = 0; i < count; i++)
            {
                var t = Take(color);
                if (t == null) return;
                var spread = (direction + UnityEngine.Random.insideUnitSphere * .8f).normalized;
                t.position = point + UnityEngine.Random.insideUnitSphere * .04f;
                t.rotation = UnityEngine.Random.rotation;
                var s = size * UnityEngine.Random.Range(.6f, 1.2f);
                t.localScale = Vector3.one * s;
                live.Add(new Bit
                {
                    t = t, velocity = spread * speed * UnityEngine.Random.Range(.5f, 1.1f),
                    life = life * UnityEngine.Random.Range(.75f, 1.15f), size = s, gravity = gravity,
                });
            }
        }

        void StepParticles(float dt)
        {
            for (int i = live.Count - 1; i >= 0; i--)
            {
                var b = live[i];
                b.age += dt;
                if (b.age >= b.life || b.t == null)
                {
                    if (b.t != null) Give(b.t);
                    live.RemoveAt(i);
                    continue;
                }
                b.velocity += Vector3.down * b.gravity * dt;
                b.velocity *= 1 - Mathf.Min(1, 2.5f * dt);
                b.t.position += b.velocity * dt;
                // Shrink away over the last part of its life: voxels, not alpha.
                float k = Mathf.Clamp01((b.life - b.age) / (b.life * .45f));
                b.t.localScale = Vector3.one * b.size * k;
            }
        }

        Transform Take(Color color)
        {
            if (idle.TryGetValue(color, out var stack) && stack.Count > 0)
            {
                var t = stack.Pop();
                if (t != null) { t.gameObject.SetActive(true); return t; }
            }
            var material = StaticVoidCharacters.Library?.material;
            if (material == null) return null;
            var go = new GameObject("Prototype Night Hit Voxel");
            go.transform.SetParent(transform, false);
            go.AddComponent<MeshFilter>().sharedMesh = Cube(color);
            var r = go.AddComponent<MeshRenderer>();
            r.sharedMaterial = material;
            r.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            r.receiveShadows = false;
            colorOf[go.transform] = color;
            return go.transform;
        }

        void Give(Transform t)
        {
            t.gameObject.SetActive(false);
            if (!colorOf.TryGetValue(t, out var color)) { Destroy(t.gameObject); return; }
            if (!idle.TryGetValue(color, out var stack)) idle[color] = stack = new Stack<Transform>();
            stack.Push(t);
        }

        // A unit cube in one colour, its faces shaded like the voxel models.
        static Mesh Cube(Color color)
        {
            if (cubes.TryGetValue(color, out var mesh) && mesh != null) return mesh;
            mesh = new Mesh { name = "hit voxel" };
            var v = new List<Vector3>();
            var c = new List<Color>();
            var tri = new List<int>();
            var normals = new[] { Vector3.up, Vector3.down, Vector3.right, Vector3.left, Vector3.forward, Vector3.back };
            var shade = new[] { 1f, .55f, .8f, .8f, .9f, .7f };
            for (int f = 0; f < 6; f++)
            {
                var n = normals[f];
                var a = Vector3.Cross(n, Mathf.Abs(n.y) > .5f ? Vector3.forward : Vector3.up);
                var b = Vector3.Cross(n, a);
                int start = v.Count;
                v.Add((n - a - b) * .5f); v.Add((n + a - b) * .5f); v.Add((n + a + b) * .5f); v.Add((n - a + b) * .5f);
                var col = color * shade[f];
                col.a = 1;
                for (int k = 0; k < 4; k++) c.Add(col);
                tri.AddRange(new[] { start, start + 2, start + 1, start, start + 3, start + 2 });
            }
            mesh.SetVertices(v);
            mesh.SetColors(c);
            mesh.SetTriangles(tri, 0);
            // Winding is fixed up from the normals, whichever way the cross
            // products turned each face.
            FixWinding(mesh);
            mesh.RecalculateBounds();
            cubes[color] = mesh;
            return mesh;
        }

        static void FixWinding(Mesh mesh)
        {
            var v = mesh.vertices;
            var tri = mesh.triangles;
            for (int i = 0; i < tri.Length; i += 3)
            {
                var a = v[tri[i]]; var b = v[tri[i + 1]]; var c = v[tri[i + 2]];
                var centre = (a + b + c) / 3;
                // A front face's Cross(b - a, c - a) points out of the cube
                // (Unity winds front faces clockwise as seen from outside).
                if (Vector3.Dot(Vector3.Cross(b - a, c - a), centre) < 0) { var x = tri[i + 1]; tri[i + 1] = tri[i + 2]; tri[i + 2] = x; }
            }
            mesh.triangles = tri;
        }

        // ------------------------------------------------------------ sound
        static AudioClip thud, clank;
        static AudioClip Thud => thud != null ? thud : thud = Make("thud", .16f, t =>
            Mathf.Exp(-t * 32) * (Mathf.Sin(2 * Mathf.PI * 72 * t) * .8f + Mathf.Sin(2 * Mathf.PI * 118 * t) * .35f)
            + Mathf.Exp(-t * 90) * Noise(t) * .5f);
        static AudioClip Clank => clank != null ? clank : clank = Make("clank", .2f, t =>
            Mathf.Exp(-t * 26) * (Mathf.Sin(2 * Mathf.PI * 1480 * t) * .35f + Mathf.Sin(2 * Mathf.PI * 2290 * t) * .25f + Mathf.Sin(2 * Mathf.PI * 3170 * t) * .12f)
            + Mathf.Exp(-t * 120) * Noise(t) * .35f);

        static float Noise(float t)
        {
            var x = Mathf.Sin(t * 12.9898f * 4000) * 43758.5453f;
            return (x - Mathf.Floor(x)) * 2 - 1;
        }

        static AudioClip Make(string name, float seconds, Func<float, float> wave)
        {
            const int rate = 22050;
            int n = Mathf.CeilToInt(seconds * rate);
            var data = new float[n];
            for (int i = 0; i < n; i++) data[i] = Mathf.Clamp(wave(i / (float)rate), -1, 1);
            var clip = AudioClip.Create("Prototype Night " + name, n, 1, rate, false);
            clip.SetData(data, 0);
            return clip;
        }

        static void Sound(AudioClip clip, Vector3 at, float volume)
        {
            if (clip != null) AudioSource.PlayClipAtPoint(clip, at, volume);
        }

        void OnDestroy()
        {
            foreach (var t in trails) { if (t.shown != null) Destroy(t.shown); if (t.mesh != null) Destroy(t.mesh); }
            trails.Clear();
        }
    }
}
