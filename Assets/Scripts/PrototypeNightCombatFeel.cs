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
    // Contacts: the swing row says how many targets it met (hits) and where it
    // stopped, but not who. The trail rebuilds them the way the server's sweep
    // does (Static Void sweep.ts): everyone it could count around the swinger,
    // in the order the blade reaches them, the first `hits` of them. A target
    // whose raised shield took the strike (a block row naming this swing) gets
    // sparks and a clank on the shield, and the engine's recoil; every other
    // contact gets a brief burst of voxel blood when the blade gets there,
    // whether the hit rolled a reaction or not, and on a finishing blow too.
    // A wall stop gets sparks, dust and a thud where the blade stopped. A miss
    // gets nothing but its trail.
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
            if (session.GetComponent<PrototypeNightBowString>() == null)
                session.gameObject.AddComponent<PrototypeNightBowString>().session = session;
            // The scene's camera has no listener; the thud and clank need one.
            if (FindObjectOfType<AudioListener>() == null && Camera.main != null)
                Camera.main.gameObject.AddComponent<AudioListener>();
        }

        void OnEnable()
        {
            StaticVoidCharacterDriver.SwingConfirmed += Swung;
            if (session != null) session.BlocksChanged += Blocks;
        }

        void Start()
        {
            if (session != null) { session.BlocksChanged -= Blocks; session.BlocksChanged += Blocks; }
        }

        void OnDisable()
        {
            StaticVoidCharacterDriver.SwingConfirmed -= Swung;
            if (session != null) session.BlocksChanged -= Blocks;
        }

        // ------------------------------------------------------------ blocks
        // Block rows keep only each defender's latest, so remember the recent
        // ones: a contact checks them when the blade reaches it.
        struct SeenBlock { public string defender, by; public uint swing; public float at; }
        readonly List<SeenBlock> recentBlocks = new List<SeenBlock>();

        void Blocks(StaticVoidBlockFrame frame)
        {
            if (frame?.rows == null) return;
            foreach (var b in frame.rows) Remember(b);
        }

        void Remember(StaticVoidBlock b)
        {
            if (b.cause != "swing" || string.IsNullOrEmpty(b.identity)) return;
            var seen = new SeenBlock { defender = Id(b.identity), by = Id(b.by), swing = b.swing, at = Time.time };
            foreach (var s in recentBlocks) if (s.defender == seen.defender && s.by == seen.by && s.swing == seen.swing) return;
            recentBlocks.Add(seen);
        }

        bool WasBlocked(string defender, string by, uint swing)
        {
            foreach (var b in session?.Blocks ?? Array.Empty<StaticVoidBlock>()) Remember(b);
            recentBlocks.RemoveAll(s => Time.time - s.at > 3);
            foreach (var s in recentBlocks) if (s.defender == defender && s.by == by && s.swing == swing) return true;
            return false;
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
            public string key, identity;   // identity: a player's, else ""
            public float progress, distance;
            public Func<Vector3> feet;     // where the target stands now
            public bool fired;
        }

        sealed class Trail
        {
            public StaticVoidSwing swing;
            public Func<Vector3> feet;     // the swinger's feet, followed
            public Vector3 forward, right;
            public float started, stopAt, fadeFor;
            public bool stopped, rightToLeft;
            public List<Contact> contacts;
            public bool wallFired;
            public GameObject shown;
            public Mesh mesh;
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
                swing = w, feet = feet, forward = f, right = new Vector3(f.z, 0, -f.x),
                started = Time.time, rightToLeft = w.side != "lr",
                stopAt = SwingSeconds * stop / arc,
                fadeFor = w.reason == "end" ? FadeMiss : FadeStop,
            };
            t.contacts = Contacts(w, feet(), t.forward, t.right, arc, stop);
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

        // Who the blade met, rebuilt as sweep.ts orders them: every target in
        // reach whose circle the blade touches before it stopped, by where it
        // first touches, then nearest; the first `hits` of them.
        List<Contact> Contacts(StaticVoidSwing w, Vector3 at, Vector3 forward, Vector3 right, float arc, float stop)
        {
            var found = new List<Contact>();
            if (w.hits == 0) return found;
            bool rightToLeft = w.side != "lr";
            var swinger = Id(w.identity);
            foreach (var player in session.Players ?? Array.Empty<StaticVoidPlayerState>())
            {
                if (player.health == 0 || Id(player.identity) == swinger) continue;
                var id = player.identity;
                var feet = FeetOf(id);
                if (feet != null) Consider(found, at, forward, right, arc, stop, rightToLeft, "player:" + Id(id), Id(id), feet);
            }
            foreach (var e in session.Entities ?? Array.Empty<StaticVoidEntityState>())
            {
                if (e == null || e.health == 0) continue;
                var room = e.roomId;
                int ex = e.x, ez = e.z;
                Consider(found, at, forward, right, arc, stop, rightToLeft, "creature", "", () => Character(StaticVoidCharacters.Creature, room, new Vector3(ex, GroundY(), ez)));
            }
            foreach (var n in session.Npcs)
            {
                // Friendly NPCs let the blade pass (rules.ts sweepHit).
                if (n.health == 0 || n.stance == "friendly") continue;
                string kind = "npc:" + n.creature, key = n.key;
                int nx = n.x, nz = n.z;
                Consider(found, at, forward, right, arc, stop, rightToLeft, "npc:" + key, "", () => Character(kind, key, new Vector3(nx, GroundY(), nz)));
            }
            found.Sort((a, b) => a.progress != b.progress ? a.progress.CompareTo(b.progress)
                : a.distance != b.distance ? a.distance.CompareTo(b.distance) : string.CompareOrdinal(a.key, b.key));
            if (found.Count > w.hits) found.RemoveRange((int)w.hits, found.Count - (int)w.hits);
            return found;
        }

        static void Consider(List<Contact> found, Vector3 at, Vector3 forward, Vector3 right, float arc, float stop, bool rightToLeft,
            string key, string identity, Func<Vector3> feet)
        {
            var p = feet();
            var d = new Vector3(p.x - at.x, 0, p.z - at.z);
            var distance = d.magnitude;
            if (distance - TargetRadius > Reach) return;
            float progress, width;
            if (distance <= TargetRadius || distance < 1e-5f) { progress = 0; width = 0; }
            else
            {
                var a = Mathf.Atan2(Vector3.Dot(d, right), Vector3.Dot(d, forward)) * Mathf.Rad2Deg;
                progress = ProgressOf(rightToLeft, arc, a);
                var tangent = Mathf.Sqrt(distance * distance - TargetRadius * TargetRadius);
                width = tangent <= Reach
                    ? Mathf.Asin(Mathf.Min(1, TargetRadius / distance)) * Mathf.Rad2Deg
                    : Mathf.Acos(Mathf.Clamp((distance * distance + Reach * Reach - TargetRadius * TargetRadius) / (2 * distance * Reach), -1, 1)) * Mathf.Rad2Deg;
            }
            if (progress + width < 0 || progress - width > arc) return;
            var first = Mathf.Max(0, progress - width);
            // A little slack: positions here are interpolated, the server's
            // are where it stood.
            if (first > stop + 6) return;
            found.Add(new Contact { key = key, identity = identity, progress = Mathf.Min(first, stop), distance = distance, feet = feet });
        }

        static Vector3 Character(string kind, string key, Vector3 fallback)
        {
            var c = StaticVoidCharacters.Find(kind, key);
            return c != null ? c.transform.position : fallback;
        }

        float GroundY()
        {
            var cam = Camera.main;
            return cam != null ? cam.transform.position.y - EyeHeight : 0;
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

        void Update()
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
                DrawTrail(t, origin, head, fade);
            }
            StepParticles(Time.deltaTime);
        }

        static bool AllFired(Trail t)
        {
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
            if (c.identity != "" && WasBlocked(c.identity, Id(t.swing.identity), t.swing.seq))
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
            float tail = Mathf.Max(0, head - span);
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
                    var inner = center + dir * (mid - half) + Vector3.down * (TrailDroop * (mid - half - TrailInner) / (TrailOuter - TrailInner));
                    var outer = center + dir * (mid + half) + Vector3.down * (TrailDroop * (mid + half - TrailInner) / (TrailOuter - TrailInner));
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
