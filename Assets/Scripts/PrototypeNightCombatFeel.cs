using System;
using System.Collections.Generic;
using StaticVoid;
using UnityEngine;

namespace PrototypeNight
{
    // How a melee swing reads, from what the server confirmed and nothing else.
    // Display only: no input, no intents, no change to timing or rules.
    //
    // Each confirmed swing (StaticVoidCharacterDriver.SwingConfirmed) snaps
    // the first-person weapon to its finish and lowers it to recover. A
    // missing timing row falls back to a visual recovery, not a slow swing.
    //
    // The swing's crescent is a real projectile (Static Void sweep.ts: one per
    // committed swing, flown and resolved on the server). It is drawn from its
    // own projectile row through StaticVoidShots.CreateShotFor: the bright
    // upright ribbon on the swing's arc, at the distance the crescent has
    // actually flown, held at its reach or a wall, fading where it stopped.
    // That is the only swipe drawn; nothing is drawn from the swing row.
    //
    // Contacts come from the server's strike rows for that swing (Static Void
    // strikes_in_my_room), added as the crescent meets each target: who it
    // actually met, in order, and whether each was hit, killed or blocked.
    // Nothing is guessed from where characters appear to stand. A hit or a
    // kill gets a short wet impact when the displayed crescent reaches it,
    // whether or not it rolled a reaction; a blocked strike gets
    // sparks and a clank on the shield (the engine plays its recoil) and no
    // blood. A wall stop gets sparks, dust and a thud where the crescent
    // stopped. A miss gets nothing but its crescent.
    [DefaultExecutionOrder(100)]
    public sealed class PrototypeNightCombatFeel : MonoBehaviour
    {
        public StaticVoidRoomSession session;

        // The engine's melee (Static Void sweep.ts defaults; Prototype Night
        // keeps them): the crescent's reach and target radius, in world cells.
        const float Reach = 1.5f, TargetRadius = .4f;
        // Chest height over the feet (the server's BODY * CHEST).
        const float Chest = 1.8f * .55f;
        const float EyeHeight = 1.6f;
        const float TrailOuter = 1.45f;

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
            // The swing's crescent projectile draws as this game's swipe, and a
            // shot that mends or a wand's bolt as its own.
            StaticVoidShots.CreateShotFor = feel.CreateShot;
            StaticVoidShots.MinimumLaunchSeconds = .16f;
            if (session.GetComponent<PrototypeNightBowString>() == null)
                session.gameObject.AddComponent<PrototypeNightBowString>().session = session;
            // The scene’s camera has no listener; combat sounds need one.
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
            public Func<Vector3> feet;     // where the target stands now
            public bool fired;
            public Vector3 serverFeet;
        }

        sealed class Trail
        {
            public StaticVoidSwing swing;
            public Func<Vector3> feet;     // the swinger's feet, followed
            public Vector3 forward, right;
            public float started;
            public bool rightToLeft;
            public List<Contact> contacts = new List<Contact>();
            public readonly HashSet<uint> places = new HashSet<uint>();
            public Vector3 origin;         // the swinger's feet as it swung
            public float stopProgress;
            public bool resolved;          // its crescent stopped and its strike rows are read
            public bool wallFired;
            public bool crescentSeen, visualStopped;
            public float visualRadius;
            public Vector3 visualOrigin;
            public bool local;
            public bool launched;
            public float smearShownAt, viewRecovery;
            public float smearLength;
            public float? smearSwordTip;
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
            // The hand finishes the whole cut; the crescent, not the blade,
            // stops on a target or a wall.
            var arc = (float)w.arc;
            // Timing metadata tunes only the recovery, never whether the visual snap runs.
            bool timed = session.TryMeleeTiming(w.weapon, out var timing);
            var t = new Trail
            {
                swing = w, local = Id(w.identity) == Id(session.Identity), feet = feet, forward = f, right = new Vector3(f.z, 0, -f.x),
                started = Time.time, rightToLeft = w.side != "lr",
                viewRecovery = timed ? Mathf.Max(.10f, timing.RecoverySeconds) : .33f,
            };
            t.origin = feet();
            t.stopProgress = arc;
            trails.Add(t);
            Sound(Woosh, t.origin + Vector3.up * Chest + f * .35f, .70f);
        }

        // The angle right of facing at a progress along the arc (sweep.ts angleAt).
        static float AngleAt(bool rightToLeft, float arc, float p) => rightToLeft ? arc / 2 - p : p - arc / 2;

        static Vector3 Direction(Vector3 forward, Vector3 right, float degreesRight)
        {
            var r = degreesRight * Mathf.Deg2Rad;
            return forward * Mathf.Cos(r) + right * Mathf.Sin(r);
        }

        // The swing's strike rows: who the server says its crescent met, in
        // order, added as it meets them. The swing row says when the crescent
        // stopped (reason set) and how many it hit; until then, or until the
        // swing is long over, a trail keeps looking.
        void Resolve(Trail t, float age)
        {
            if (t.resolved) return;
            foreach (var w in session.Swings ?? Array.Empty<StaticVoidSwing>())
                if (Id(w.identity) == Id(t.swing.identity) && w.seq == t.swing.seq) { t.swing = w; break; }
            if (seenStrikes.TryGetValue(StrikeKey(t.swing.identity, t.swing.seq), out var seen))
            {
                var rows = new List<StaticVoidStrike>(seen.rows);
                rows.Sort((x, y) => x.place.CompareTo(y.place));
                foreach (var row in rows)
                {
                    if (!t.places.Add(row.place)) continue;
                    var c = ContactFor(row);
                    if (c != null) t.contacts.Add(c);
                }
            }
            t.resolved = (!string.IsNullOrEmpty(t.swing.reason) && t.places.Count >= t.swing.hits) || age > 1.5f;
        }

        Contact ContactFor(StaticVoidStrike r)
        {
            if (r.outcome != "hit" && r.outcome != "kill" && r.outcome != "blocked") return null;
            var target = r.target ?? "";
            // Where the server says it stood, feet height included: the
            // fallback when its model is gone (a finishing blow), on its floor.
            var at = new Vector3((float)r.x, (float)r.y, (float)r.z);
            var c = new Contact { identity = "", blocked = r.outcome == "blocked", serverFeet = at };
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
                float visualAge = t.launched ? now - t.smearShownAt : 0;
                // Kept while its crescent may still be drawing (it reads the
                // weapon's size from here), and for the view's recovery.
                float finish = Mathf.Max(t.local ? ViewRecovery(t) : 0, CrescentFadeSeconds + StaticVoidShots.MinimumLaunchSeconds);
                if (t.launched && visualAge > finish && AllFired(t))
                {
                    trails.RemoveAt(i);
                    continue;
                }
                if (t.local && !posedLocal && visualAge < ViewRecovery(t))
                {
                    posedLocal = true;
                    PoseViewRelease(viewRig, t, t.feet(), t.stopProgress, visualAge);
                }
                Resolve(t, age);
                foreach (var c in t.contacts)
                {
                    if (c.fired) continue;
                    // Damage is already authoritative. Wait only to show and
                    // hear the hit until the displayed wave reaches it.
                    if (age < .35f && !t.visualStopped)
                    {
                        var gap = c.serverFeet - t.visualOrigin;
                        float contact = Mathf.Max(0, new Vector2(gap.x, gap.z).magnitude - TargetRadius);
                        if (!t.crescentSeen || t.visualRadius + .015f < contact) continue;
                    }
                    c.fired = true;
                    Impact(t, c, t.origin);
                }
                if (!t.wallFired && t.swing.reason == "wall" && (t.visualStopped || age >= .35f))
                {
                    t.wallFired = true;
                    Wall(t, t.origin);
                }

                // The weapon's size, once, for the view's snap and the
                // crescent's thickness.
                if (!t.launched)
                {
                    t.launched = true;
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
            Sound(Squish, point, .78f);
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

        // Where the crescent met the wall: the nearest solid point across its
        // arc at chest height, within reach.
        void Wall(Trail t, Vector3 feet)
        {
            var from = feet + Vector3.up * Chest;
            float arc = (float)t.swing.arc, best = float.MaxValue;
            var dir = t.forward;
            var point = from + dir * (Reach - .1f);
            for (int i = 0; i <= 8; i++)
            {
                var d = Direction(t.forward, t.right, -arc / 2 + arc * i / 8);
                if (Physics.Raycast(from, d, out var hit, Reach + .2f, ~0, QueryTriggerInteraction.Ignore) && hit.distance < best)
                {
                    best = hit.distance;
                    dir = d;
                    point = hit.point - d * .03f;
                }
            }
            Burst(point, -dir, Spark, 10, .04f, 3.6f, .2f, .5f);
            Burst(point, -dir + Vector3.up * .5f, Dust, 7, .09f, .7f, .6f, -.6f);
            Sound(Thud, point, .8f);
        }

        // The crescent owns the horizontal path and its stop. The sword owns
        // vertical motion; the crescent's ribbon remembers that silhouette.
        const float ViewSwordScale = .82f;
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


        // The engine keeps the same cooldown. This is only the view: a snap
        // at release, a short recoil/downstroke, then a return from below.
        // The hand always finishes the cut, since the crescent leaves it.
        static float ViewRecovery(Trail t) => t.viewRecovery;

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
            const float pull = .17f;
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

        // ------------------------------------------------------------ crescent
        static readonly Color TrailHead = new Color(1f, .94f, .70f), TrailTail = new Color(.99f, .54f, .17f);
        static readonly Color TrailCore = new Color(1f, 1f, .94f);
        Material swipeMaterial;
        const int TrailSegments = 24;
        const float CrescentFadeSeconds = .065f;
        // A close smear sits this far under the eyes, so it shows in view.
        const float CloseSmearBelowEye = .12f;

        // StaticVoidShots.CreateShotFor: a shot that mends draws as a light of
        // its own and a wand's bolt as a shard, whoever sent them, and a melee
        // crescent as this game's swipe; anything else keeps the engine's look.
        public GameObject CreateShot(StaticVoidShotState row) =>
            row.kind == PrototypeNightMendShot.Kind ? PrototypeNightMendShot.Create() :
            row.kind == PrototypeNightArcaneShot.Kind ? PrototypeNightArcaneShot.Create() : CreateCrescent(row);

        public GameObject CreateCrescent(StaticVoidShotState row)
        {
            if (row.kind != StaticVoidCrescentView.Kind || this == null) return null;
            var made = new GameObject("Prototype Night Crescent");
            var shot = made.AddComponent<PrototypeNightCrescentShot>();
            shot.feel = this;
            return made;
        }

        // A player's swing by its seq, while it is still in hand.
        Trail TrailOf(string identity, uint seq)
        {
            var id = Id(identity);
            for (int i = trails.Count - 1; i >= 0; i--)
                if (Id(trails[i].swing.identity) == id && trails[i].swing.seq == seq) return trails[i];
            return null;
        }

        // One frame of a crescent: where the server's projectile is now
        // (StaticVoidShots), drawn as the swing's bright upright ribbon.
        internal void DrawCrescent(PrototypeNightCrescentShot shot, StaticVoidShotState row, Vector3 from, Vector3 at,
            Vector3 along, bool flying, double seconds)
        {
            if (!flying && shot.stoppedAt < 0) shot.stoppedAt = seconds;
            float fade = flying ? 1 : 1 - (float)((seconds - shot.stoppedAt) / CrescentFadeSeconds);
            if (shot.mesh == null)
            {
                if (swipeMaterial == null) swipeMaterial = Resources.Load<Material>("PrototypeNightSwipe");
                var material = swipeMaterial ?? StaticVoidCharacters.Library?.material;
                if (material == null) return;
                shot.mesh = new Mesh { name = "crescent" };
                shot.mesh.MarkDynamic();
                shot.gameObject.AddComponent<MeshFilter>().sharedMesh = shot.mesh;
                shot.shown = shot.gameObject.AddComponent<MeshRenderer>();
                shot.shown.sharedMaterial = material;
                shot.shown.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
                shot.shown.receiveShadows = false;
            }
            var offset = at - from;
            float radius = new Vector2(offset.x, offset.z).magnitude;
            // A short real contact (a point-blank hit) still draws, as a
            // close smear at the contact itself (PrototypeNightCrescentShape).
            float arc = 60;

            var forward = new Vector3(along.x, 0, along.z);
            if (forward.sqrMagnitude < 1e-8f) forward = Vector3.forward;
            forward.Normalize();
            var right = new Vector3(forward.z, 0, -forward.x);
            // Its swing is the owner's latest swing row, written as it left;
            // the swing's trail, once confirmed, has the weapon's size.
            bool rightToLeft = true;
            Trail t = null;
            foreach (var w in session?.Swings ?? Array.Empty<StaticVoidSwing>())
                if (Id(w.identity) == Id(row.owner) && w.arc > 0)
                {
                    arc = (float)w.arc;
                    rightToLeft = w.side != "lr";
                    t = TrailOf(w.identity, w.seq);
                    break;
                }
            if (t != null)
            {
                t.crescentSeen = true;
                t.visualOrigin = from;
                t.visualRadius = radius;
                t.visualStopped = !flying;
            }
            var shape = PrototypeNightCrescentShape.At(radius, arc);
            shot.shown.enabled = fade > 0 && shape.visible;
            if (!shot.shown.enabled) return;
            // The swinger's feet where it left: the crescent leaves at chest height.
            var feet = from - Vector3.up * Chest;
            float opacity = .57f * Mathf.Clamp01(fade);
            float thickness = (t != null && t.smearLength > 0
                ? Mathf.Lerp(.095f, .15f, Mathf.Clamp01(t.smearLength)) : .12f) * shape.thicknessScale;
            float swordTip = t?.smearSwordTip ?? .32f;

            var vertices = new List<Vector3>((TrailSegments + 1) * 3);
            var colors = new List<Color>(vertices.Capacity);
            var triangles = new List<int>(TrailSegments * 12);
            var space = shot.transform;
            for (int i = 0; i <= TrailSegments; i++)
            {
                // Face the player with a curved, upright ribbon rather than a
                // flat ring that reads edge-on.
                float u = i / (float)TrailSegments;
                float p = Mathf.Lerp(shape.firstAngle, shape.lastAngle, u), phase = p / arc;
                var dir = Direction(forward, right, AngleAt(rightToLeft, arc, p));
                float tipHeight = CutGripHeight(phase) + swordTip * Mathf.Sin(CutPitch(phase) * Mathf.Deg2Rad);
                tipHeight = Mathf.Lerp(tipHeight, EyeHeight - CloseSmearBelowEye, shape.lift);
                float taper = Mathf.Pow(Mathf.Max(0, Mathf.Sin(Mathf.PI * u)), .65f);
                float half = thickness * .5f * taper;
                var center = feet + dir * radius + Vector3.up * tipHeight;
                vertices.Add(space.InverseTransformPoint(center - Vector3.up * half - dir * (.04f * taper)));
                vertices.Add(space.InverseTransformPoint(center));
                vertices.Add(space.InverseTransformPoint(center + Vector3.up * half + dir * (.04f * taper)));
                var rim = Color.Lerp(TrailTail, TrailHead, u);
                rim.a = opacity * .23f * taper;
                var core = TrailCore;
                core.a = opacity * taper;
                colors.Add(rim);
                colors.Add(core);
                colors.Add(rim);
                if (i == 0) continue;
                int first = (i - 1) * 3;
                for (int j = 0; j < 2; j++)
                {
                    int x = first + j, y = x + 3;
                    triangles.AddRange(new[] { x, y, x + 1, x + 1, y, y + 1 });
                }
            }
            shot.mesh.Clear();
            shot.mesh.SetVertices(vertices);
            shot.mesh.SetColors(colors);
            shot.mesh.SetTriangles(triangles, 0);
            shot.mesh.RecalculateBounds();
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
        static AudioClip thud, clank, woosh, squish;
        // A soft attack and fast noise sweep reads as air, not a hit.
        static AudioClip Woosh => woosh != null ? woosh : woosh = Make("swing woosh", .19f, t =>
        {
            float env = Mathf.Clamp01(t / .028f) * Mathf.Exp(-Mathf.Max(0, t - .04f) * 24);
            float air = (Noise(t) + Noise(Mathf.Max(0, t - 1f / 22050))) * .5f;
            float sweep = Mathf.Sin(2 * Mathf.PI * (610 * t - 1050 * t * t));
            return env * (air * .58f + sweep * .19f);
        });
        // A low, pitched-down transient plus two wet noise bursts.
        static AudioClip Squish => squish != null ? squish : squish = Make("flesh squish", .17f, t =>
        {
            float body = Mathf.Sin(2 * Mathf.PI * (155 * t - 410 * t * t)) * Mathf.Exp(-t * 32);
            float wet = (Noise(t) * .35f + Noise(t * .41f) * .65f)
                * (Mathf.Exp(-t * 72) + .35f * Mathf.Exp(-Mathf.Abs(t - .038f) * 85));
            return Mathf.Clamp01(t / .002f) * (body * .66f + wet * .44f);
        });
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
            trails.Clear();
            if (StaticVoidShots.CreateShotFor == (Func<StaticVoidShotState, GameObject>)CreateShot) StaticVoidShots.CreateShotFor = null;
        }
    }
}
