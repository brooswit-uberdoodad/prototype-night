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
    // short trail at the blade's tip, around the swinger at chest height, that
    // grows across the arc in the swing's direction while the character turns
    // through it (linear over the 0.45 s swing clip, as VoxelCharacter turns
    // it). A miss ("end") follows through the whole arc and fades. A swing the
    // server stopped ("wall", or "pierce" on its last target) cuts off where it
    // stopped and fades at once; the character's own recoil plays there.
    //
    // In first person, the held model supplies the ribbon's actual endpoints
    // after posing. The world-space sweep remains for other observers.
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
        // swing clip's length the turn plays over.
        const float Reach = 1.5f, TargetRadius = .4f, SwingSeconds = .45f;
        // Chest height over the feet (the server's BODY * CHEST).
        const float Chest = 1.8f * .55f;
        const float EyeHeight = 1.6f;
        // The trail: the band near the blade's tip, and how long it lasts.
        const float TrailInner = 1.05f, TrailOuter = 1.45f, TrailDroop = .12f;
        const float FadeMiss = .2f, FadeStop = .09f;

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

        struct BladeSample
        {
            public Vector3 edge, inner;
            public float time;
        }

        sealed class Trail
        {
            public StaticVoidSwing swing;
            public Func<Vector3> feet;     // the swinger's feet, followed
            public Vector3 forward, right;
            public float started, stopAt, fadeFor;
            public bool stopped, rightToLeft;
            public List<Contact> contacts = new List<Contact>();
            public Vector3 origin;         // the swinger's feet as it swung
            public float stopProgress;
            public bool resolved;          // its strike rows are read
            public bool wallFired;
            public GameObject shown;
            public Mesh mesh;
            public Transform eye, weapon;
            public string weaponModel;
            public bool local, chosenRibbon, bladeRibbon;
            public readonly List<BladeSample> blade = new List<BladeSample>(16);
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
            var t = new Trail
            {
                swing = w, local = Id(w.identity) == Id(session.Identity), feet = feet, forward = f, right = new Vector3(f.z, 0, -f.x),
                started = Time.time, rightToLeft = w.side != "lr",
                stopAt = SwingSeconds * stop / arc,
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
            if (rows.Count < t.swing.hits && age < SwingSeconds + 1f) return;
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
            for (int i = trails.Count - 1; i >= 0; i--)
            {
                var t = trails[i];
                float age = now - t.started;
                if (age > t.stopAt + t.fadeFor + .02f && AllFired(t))
                {
                    if (t.shown != null) Destroy(t.shown);
                    if (t.mesh != null) Destroy(t.mesh);
                    trails.RemoveAt(i);
                    continue;
                }
                var arc = (float)t.swing.arc;
                var stopProgress = arc * Mathf.Clamp01(t.stopAt / SwingSeconds);
                var head = Mathf.Min(arc * age / SwingSeconds, stopProgress);
                var origin = t.feet();
                Resolve(t, age);
                foreach (var c in t.contacts)
                {
                    if (c.fired || head + 1e-3f < c.progress || age < .05f) continue;
                    c.fired = true;
                    Impact(t, c, origin);
                }
                if (!t.wallFired && t.swing.reason == "wall" && age >= t.stopAt)
                {
                    t.wallFired = true;
                    Wall(t, origin, AngleAt(t.rightToLeft, arc, stopProgress));
                }
                float fade = age <= t.stopAt ? 1 : 1 - Mathf.Clamp01((age - t.stopAt) / t.fadeFor);
                DrawTrail(t, origin, head, fade, age, now);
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

        // ------------------------------------------------------------ trail
        static readonly Color TrailHead = new Color(.96f, .97f, 1f), TrailTail = new Color(.55f, .62f, .72f);
        const int TrailSegments = 24;

        // In model voxels, above the grip. Use the cutting edge for an axe,
        // not the end of its haft, and account for the shorter knife.
        static bool BladeEdge(string model, out Vector3 edge, out Vector3 inner)
        {
            switch (model)
            {
                case "knife": edge = new Vector3(0, 6.8f, 0); break;
                case "sword": edge = new Vector3(0, 17.8f, 0); break;
                case "katana": edge = new Vector3(0, 16.8f, -.5f); break;
                case "greatsword": edge = new Vector3(0, 23.8f, 0); break;
                case "handaxe": edge = new Vector3(0, 8f, -3.9f); break;
                case "battleaxe": edge = new Vector3(0, 16f, -4.4f); break;
                case "mace": edge = new Vector3(0, 10.7f, 0); break;
                default: edge = inner = Vector3.zero; return false;
            }
            inner = edge * .72f;
            return true;
        }

        const float BladeRibbonLife = .13f;

        static void PickViewRibbon(Trail t)
        {
            var camera = Camera.main;
            if (camera == null) return;
            foreach (var rig in camera.GetComponentsInChildren<VoxelCharacter>())
            {
                if (rig.Rig?.id != StaticVoidCharacters.ViewModel) continue;
                var model = rig.ShownModel("grip.r");
                var weapon = rig.HeldIn("grip.r");
                if (weapon == null || !BladeEdge(model, out _, out _)) continue;
                t.eye = camera.transform;
                t.weapon = weapon;
                t.weaponModel = model;
                t.bladeRibbon = true;
                break;
            }
        }

        static void SampleBlade(Trail t, float now)
        {
            if (t.eye == null || t.weapon == null || !t.weapon.gameObject.activeInHierarchy) return;
            if (!BladeEdge(t.weaponModel, out var edge, out var inner)) return;
            var library = StaticVoidCharacters.Library;
            if (library == null) return;
            var sample = new BladeSample
            {
                edge = t.eye.InverseTransformPoint(t.weapon.TransformPoint(edge * library.Voxel)),
                inner = t.eye.InverseTransformPoint(t.weapon.TransformPoint(inner * library.Voxel)),
                time = now,
            };
            if (t.blade.Count == 16) t.blade.RemoveAt(0);
            t.blade.Add(sample);
        }

        static void DrawBlade(Trail t, List<Vector3> vertices, List<Color> colors, List<int> triangles, float now, float fade)
        {
            if (t.eye == null) return;
            while (t.blade.Count > 0 && now - t.blade[0].time > BladeRibbonLife) t.blade.RemoveAt(0);
            if (t.blade.Count < 2 || fade <= 0) return;
            for (int i = 0; i < t.blade.Count; i++)
            {
                var point = t.blade[i];
                // The head stays on the edge; only the inside of the ribbon
                // narrows and fades. No invented arc drifting past the blade.
                float fresh = 1f - Mathf.Clamp01((now - point.time) / BladeRibbonLife);
                var color = Color.Lerp(TrailTail, TrailHead, fresh);
                color.a *= fresh * fade;
                vertices.Add(t.eye.TransformPoint(point.edge));
                vertices.Add(t.eye.TransformPoint(Vector3.Lerp(point.edge, point.inner, fresh * fade)));
                colors.Add(color);
                colors.Add(color);
                AddRibbonFaces(triangles, i);
            }
        }

        static void AddRibbonFaces(List<int> triangles, int i)
        {
            if (i == 0) return;
            int a = (i - 1) * 2, b = a + 1, c = a + 2, d = a + 3;
            // Both faces: seen from above in first person, from the side by others.
            triangles.Add(a); triangles.Add(c); triangles.Add(b);
            triangles.Add(b); triangles.Add(c); triangles.Add(d);
            triangles.Add(a); triangles.Add(b); triangles.Add(c);
            triangles.Add(b); triangles.Add(d); triangles.Add(c);
        }

        void DrawTrail(Trail t, Vector3 feet, float head, float fade, float age, float now)
        {
            if (!t.chosenRibbon)
            {
                if (t.local) PickViewRibbon(t);
                t.chosenRibbon = true;
            }
            if (t.bladeRibbon && age <= t.stopAt) SampleBlade(t, now);
            if (t.shown == null)
            {
                var material = StaticVoidCharacters.Library?.material;
                if (material == null) return;
                t.shown = new GameObject("Prototype Night Swing Trail");
                if (t.bladeRibbon && t.weapon != null) t.shown.layer = t.weapon.gameObject.layer;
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
            float tail = Mathf.Max(0, head - span);
            var vertices = new List<Vector3>();
            var colors = new List<Color>();
            var triangles = new List<int>();
            var center = feet + Vector3.up * Chest;
            if (t.bladeRibbon)
                DrawBlade(t, vertices, colors, triangles, now, fade);
            else if (head - tail > .5f && fade > 0)
            {
                for (int i = 0; i <= TrailSegments; i++)
                {
                    float p = Mathf.Lerp(tail, head, i / (float)TrailSegments);
                    float u = (p - tail) / Mathf.Max(1e-3f, head - tail);     // 0 tail, 1 head
                    float width = Mathf.SmoothStep(0, 1, u) * fade;
                    var dir = Direction(t.forward, t.right, AngleAt(t.rightToLeft, arc, p));
                    float mid = (TrailInner + TrailOuter) / 2, half = (TrailOuter - TrailInner) / 2 * width;
                    var inner = center + dir * (mid - half) + Vector3.down * (TrailDroop * (mid - half - TrailInner) / (TrailOuter - TrailInner));
                    var outer = center + dir * (mid + half) + Vector3.down * (TrailDroop * (mid + half - TrailInner) / (TrailOuter - TrailInner));
                    vertices.Add(inner);
                    vertices.Add(outer);
                    var color = Color.Lerp(TrailTail, TrailHead, u);
                    colors.Add(color);
                    colors.Add(color);
                    AddRibbonFaces(triangles, i);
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
