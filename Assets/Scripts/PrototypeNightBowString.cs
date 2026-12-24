using System;
using System.Collections.Generic;
using StaticVoid;
using UnityEngine;

namespace PrototypeNight
{
    // A drawn bow's string and its nocked arrow, on every character holding
    // one (other players, and the local first-person arms). Display only.
    //
    // The bow in the hand (socket bow.l) shows its stringless model
    // (bow_drawn, longbow_drawn from tools/characters/build.py) and the string
    // is drawn here from each tip to the nock: to the drawing hand while the
    // hand holds it, straight between the tips once it lets go. The nocked
    // arrow sits on the string pointing out past the bow whenever the bow is
    // held, so the first shot after selecting a kit already shows it. The
    // shoot clip (the server confirmed a release) hides it on its first frame,
    // the frame the engine launches the projectile, and shows the next arrow
    // once the hand has nocked it (NockedAt, matching the clip's keys).
    public sealed class PrototypeNightBowString : MonoBehaviour
    {
        public StaticVoidRoomSession session;

        const string Socket = "bow.l", Hand = "grip.r", Shoot = StaticVoidCharacterDriver.ShootState;
        // The shoot clip: the string hand lets go at 0 and is back on the
        // string, with the next arrow, at .55 (tools/characters/build.py SHOOT_T).
        const float NockedAt = .55f;
        // In voxels: the string runs one voxel in from each tip, three voxels
        // behind the pivot (the bow models' string column, z = 4).
        const float StringBack = 3f, StringThickness = .35f, ArrowLength = 12f, ArrowHead = 11f;

        sealed class Drawn
        {
            public Transform held, top, bottom, arrow;
        }

        readonly Dictionary<VoxelCharacter, Drawn> shown = new Dictionary<VoxelCharacter, Drawn>();
        readonly List<VoxelCharacter> holders = new List<VoxelCharacter>();
        readonly List<VoxelCharacter> gone = new List<VoxelCharacter>();
        static Mesh stringMesh;

        void LateUpdate()
        {
            var library = StaticVoidCharacters.Library;
            if (library == null) return;
            holders.Clear();
            var me = session != null ? session.Identity : null;
            foreach (var p in session?.Players ?? Array.Empty<StaticVoidPlayerState>())
            {
                if (p.identity == me) continue;
                var c = StaticVoidCharacters.Find(StaticVoidCharacters.Player, p.identity);
                if (c != null) holders.Add(c);
            }
            var cam = Camera.main;
            if (cam != null)
                foreach (var c in cam.GetComponentsInChildren<VoxelCharacter>())
                    if (c.Rig != null && c.Rig.id == StaticVoidCharacters.ViewModel) holders.Add(c);
            foreach (var c in holders) Draw(library, c);
            gone.Clear();
            foreach (var pair in shown) if (pair.Key == null || !holders.Contains(pair.Key)) gone.Add(pair.Key);
            foreach (var c in gone)
            {
                if (shown.TryGetValue(c, out var d)) Hide(d);
                if (c == null) shown.Remove(c);
            }
        }

        void Draw(CharacterLibrary library, VoxelCharacter c)
        {
            shown.TryGetValue(c, out var d);
            var held = c.HeldIn(Socket);
            var model = c.ShownModel(Socket);
            if (held == null || (model != "bow" && model != "longbow"))
            {
                if (d != null) Hide(d);
                return;
            }
            if (d == null || d.held != held)
            {
                if (d != null) Hide(d);
                d = Make(library, held);
                shown[c] = d;
            }
            // The stringless model: the string is drawn below.
            var drawnMesh = library.Mesh(model + "_drawn");
            var filter = held.GetComponent<MeshFilter>();
            if (drawnMesh != null && filter != null && filter.sharedMesh != drawnMesh) filter.sharedMesh = drawnMesh;

            // The first-person bow is composed in camera space, not as a
            // tiny weapon bobbing at the side of the screen. Preserve the
            // authored hand/socket geometry, so the string and arrow are
            // still drawn from the same visual rig after the pose changes.
            if (c.Rig.id == StaticVoidCharacters.ViewModel &&
                (c.State == Shoot || c.State == "idle" || c.State == "walk" || c.State == "run" || c.State == "crouch" || c.State == "crouchWalk"))
                PoseViewBow(c, held);

            float v = library.Voxel;
            float half = model == "longbow" ? 13f : 10f;   // pivot to one voxel in from a tip
            var top = new Vector3(0, half * v, StringBack * v);
            var bottom = new Vector3(0, -half * v, StringBack * v);
            var rest = new Vector3(0, 0, StringBack * v);
            bool dead = c.State == "death";
            bool released = c.State == Shoot && c.StateTime < NockedAt;
            var nock = rest;
            var hand = c.Socket(Hand);
            if (!dead && !released && hand != null)
            {
                // The drawing hand, if it is on the string: behind the bow (the
                // archer's side), near its middle.
                var at = held.InverseTransformPoint(hand.position);
                if (at.z >= (StringBack - 1) * v && at.z <= (StringBack + 14) * v && Mathf.Abs(at.x) < 3 * v && Mathf.Abs(at.y) < 4 * v)
                    nock = new Vector3(0, at.y, Mathf.Max(at.z, StringBack * v));
            }
            Segment(d.top, top, nock, StringThickness * v);
            Segment(d.bottom, bottom, nock, StringThickness * v);
            bool arrow = !dead && !released;
            d.arrow.gameObject.SetActive(arrow);
            if (arrow)
            {
                // The arrow model points along +z with its pivot at the head;
                // lay it on the string, pointing out past the bow.
                d.arrow.localRotation = Quaternion.LookRotation(Vector3.back, Vector3.up);
                d.arrow.localPosition = nock + Vector3.back * (ArrowHead * v);
            }
            int layer = held.gameObject.layer;
            d.top.gameObject.layer = d.bottom.gameObject.layer = d.arrow.gameObject.layer = layer;
        }

        // Cinematic pose offsets for the fictional first-person view only.
        // All positions are camera-local presentation units; no changes to
        // the aim, projectile, release event, or shared character mechanics.
        static readonly float[] ViewKeys = { 0, .07f, .24f, .40f, NockedAt, .76f, .94f, 1f };
        static readonly float[] ViewRoll = { 0, -8, -22, -26, -16, -4, 0, 0 };
        static readonly Vector3[] ViewShift = {
            Vector3.zero, new Vector3(.015f, -.025f, .015f),
            new Vector3(.07f, -.14f, -.035f), new Vector3(.085f, -.17f, -.04f),
            new Vector3(.045f, -.09f, -.025f), new Vector3(.01f, -.025f, 0),
            Vector3.zero, Vector3.zero,
        };

        static void PoseViewBow(VoxelCharacter c, Transform held)
        {
            var cam = Camera.main;
            var view = c.Bone("view");
            var arm = c.Bone("forearm.l");
            var hand = c.Bone("hand.l");
            if (cam == null || view == null || arm == null || hand == null) return;
            // A visible forearm comes into frame from low on the left.
            // Rotate the visual forearm and preserve its attached hand and
            // grip in space; avoids a detached wrist or moving the arrow.
            var grip = held.position;
            var handRotation = hand.rotation;
            var from = arm.TransformDirection(Vector3.down);
            var line = cam.transform.TransformDirection(new Vector3(.20f, .42f, .885f).normalized);
            arm.rotation = Quaternion.FromToRotation(from, line) * arm.rotation;
            hand.rotation = handRotation;
            arm.position += grip - held.position;

            // The whole connected silhouette dips/cants during recovery,
            // then rises back. The user can immediately see the difference
            // between release, recovery and a ready bow. Do not roll the
            // actual camera or apply the pose to any other held item.
            float t = c.State == Shoot ? Mathf.Clamp01(c.StateTime) : 0;
            int i = 0;
            while (i + 1 < ViewKeys.Length - 1 && t > ViewKeys[i + 1]) i++;
            var u = Mathf.SmoothStep(0, 1, Mathf.InverseLerp(ViewKeys[i], ViewKeys[i + 1], t));
            float roll = -10 + Mathf.Lerp(ViewRoll[i], ViewRoll[i + 1], u);
            var shift = new Vector3(.025f, -.025f, 0) + Vector3.Lerp(ViewShift[i], ViewShift[i + 1], u);
            view.RotateAround(grip, cam.transform.forward, roll);
            view.position += cam.transform.TransformVector(shift);
        }

        static void Segment(Transform t, Vector3 a, Vector3 b, float thickness)
        {
            var d = b - a;
            t.gameObject.SetActive(true);
            t.localPosition = (a + b) / 2;
            t.localRotation = d.sqrMagnitude > 1e-8f ? Quaternion.LookRotation(d, Vector3.right) : Quaternion.identity;
            t.localScale = new Vector3(thickness, thickness, d.magnitude);
        }

        Drawn Make(CharacterLibrary library, Transform held)
        {
            return new Drawn
            {
                held = held,
                top = Part("Bow String", held, StringMesh(), library.material),
                bottom = Part("Bow String", held, StringMesh(), library.material),
                arrow = Part("Nocked Arrow", held, library.Mesh("shot_arrow"), library.material),
            };
        }

        static Transform Part(string name, Transform parent, Mesh mesh, Material material)
        {
            var go = new GameObject(name);
            go.transform.SetParent(parent, false);
            go.layer = parent.gameObject.layer;
            go.AddComponent<MeshFilter>().sharedMesh = mesh;
            var r = go.AddComponent<MeshRenderer>();
            r.sharedMaterial = material;
            r.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            r.receiveShadows = false;
            return go.transform;
        }

        static void Hide(Drawn d)
        {
            if (d.top != null) d.top.gameObject.SetActive(false);
            if (d.bottom != null) d.bottom.gameObject.SetActive(false);
            if (d.arrow != null) d.arrow.gameObject.SetActive(false);
        }

        // A unit box in the string's colour (the bows' 'u'), centred.
        static Mesh StringMesh()
        {
            if (stringMesh != null) return stringMesh;
            var color = new Color(.91f, .89f, .82f);
            stringMesh = new Mesh { name = "bow string" };
            var v = new List<Vector3>();
            var c = new List<Color>();
            var tri = new List<int>();
            var normals = new[] { Vector3.up, Vector3.down, Vector3.right, Vector3.left, Vector3.forward, Vector3.back };
            foreach (var n in normals)
            {
                var a = Vector3.Cross(n, Mathf.Abs(n.y) > .5f ? Vector3.forward : Vector3.up);
                var b = Vector3.Cross(n, a);
                int s = v.Count;
                v.Add((n - a - b) * .5f); v.Add((n + a - b) * .5f); v.Add((n + a + b) * .5f); v.Add((n - a + b) * .5f);
                var shade = color * (n.y < -.5f ? .7f : 1f);
                shade.a = 1;
                for (int k = 0; k < 4; k++) c.Add(shade);
                // Keep the face whose Cross(b - a, c - a) points outward.
                if (Vector3.Dot(Vector3.Cross(v[s + 1] - v[s], v[s + 2] - v[s]), n) > 0)
                    tri.AddRange(new[] { s, s + 1, s + 2, s, s + 2, s + 3 });
                else
                    tri.AddRange(new[] { s, s + 2, s + 1, s, s + 3, s + 2 });
            }
            stringMesh.SetVertices(v);
            stringMesh.SetColors(c);
            stringMesh.SetTriangles(tri, 0);
            stringMesh.RecalculateBounds();
            return stringMesh;
        }

        void OnDestroy()
        {
            foreach (var d in shown.Values)
            {
                if (d.top != null) Destroy(d.top.gameObject);
                if (d.bottom != null) Destroy(d.bottom.gameObject);
                if (d.arrow != null) Destroy(d.arrow.gameObject);
            }
            shown.Clear();
        }
    }
}
