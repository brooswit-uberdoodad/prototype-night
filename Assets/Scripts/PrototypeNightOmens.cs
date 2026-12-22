using StaticVoid;
using UnityEngine;

namespace PrototypeNight
{
    // PLACEHOLDER looks for the two spells about who is seen. A mending staff
    // that hides whom it mends shows a pale column closing over the spot for a
    // moment. A wand's bolt that shows who is about leaves a small amber gem
    // turning over the place, clear of the sigil on the floor below it. Both
    // are drawn from their own projectile row, one that stays where it is, so a
    // player's and a town's look the same to everyone who sees them. Display
    // only: who is hidden, who is shown and how far round is the server's.
    public sealed class PrototypeNightOmens : MonoBehaviour, IStaticVoidShotView
    {
        // What the staff and the wand leave (server/rules.ts).
        public const string VeilKind = "veil", EyeKind = "eye";
        // The server rests a row half a cell over the floor, and keeps it for
        // .3 s once it has ended.
        const float OverFloor = .5f, FadeIn = .15f, FadeOut = .25f;
        // Each is a few rings round a middle line: how wide, how high over the
        // floor and how solid each ring is.
        static readonly Vector3[] Column = { new Vector3(.75f, .04f, .5f), new Vector3(.75f, .9f, .3f), new Vector3(.75f, 2f, 0) };
        static readonly Vector3[] Gem = { new Vector3(0, 2.3f, .9f), new Vector3(.2f, 2.6f, .55f), new Vector3(0, 2.9f, .9f) };
        static readonly Color Pale = new Color(.82f, .90f, 1f), Amber = new Color(1f, .78f, .28f);

        static Material material;
        Mesh mesh;
        Vector3[] rings;
        Color color;
        Color[] colors;
        int around;
        bool eye;
        double endedAt = -1;

        public static GameObject Create(string kind)
        {
            var made = new GameObject("Prototype Night " + kind);
            made.AddComponent<PrototypeNightOmens>().eye = kind == EyeKind;
            return made;
        }

        public void Fly(StaticVoidShotState row, Vector3 from, Vector3 at, Vector3 along, bool flying, double seconds)
        {
            if (!flying && endedAt < 0) endedAt = seconds;
            if (mesh == null && !Make()) return;
            float age = (float)seconds, shown = Mathf.Clamp01(age / FadeIn);
            if (endedAt >= 0) shown *= Mathf.Clamp01(1 - (float)(seconds - endedAt) / FadeOut);
            transform.SetPositionAndRotation(at + Vector3.down * OverFloor, Quaternion.Euler(0, eye ? age * 90 : 0, 0));
            // The column closes in as it goes.
            float wide = eye ? 1 : Mathf.Lerp(1, .35f, Mathf.Clamp01(age));
            transform.localScale = new Vector3(wide, 1, wide);
            for (int i = 0; i < colors.Length; i++)
            {
                colors[i] = color;
                colors[i].a = rings[i % rings.Length].z * shown;
            }
            mesh.colors = colors;
        }

        bool Make()
        {
            // Lit by nothing: it shows the same in a dark room as at noon.
            if (material == null) material = Resources.Load<Material>("PrototypeNightSwipe");
            var drawn = material != null ? material : StaticVoidCharacters.Library?.material;
            if (drawn == null) return false;
            rings = eye ? Gem : Column;
            color = eye ? Amber : Pale;
            around = eye ? 4 : 20;
            colors = new Color[around * rings.Length];
            var vertices = new Vector3[colors.Length];
            var triangles = new int[around * (rings.Length - 1) * 6];
            for (int i = 0, t = 0; i < around; i++)
            {
                float angle = 2 * Mathf.PI * i / around;
                for (int r = 0; r < rings.Length; r++)
                {
                    vertices[i * rings.Length + r] = new Vector3(Mathf.Cos(angle) * rings[r].x, rings[r].y, Mathf.Sin(angle) * rings[r].x);
                    if (r == 0) continue;
                    int a = i * rings.Length + r, b = (i + 1) % around * rings.Length + r;
                    triangles[t++] = a - 1; triangles[t++] = a; triangles[t++] = b;
                    triangles[t++] = a - 1; triangles[t++] = b; triangles[t++] = b - 1;
                }
            }
            mesh = new Mesh { name = "omen", vertices = vertices, triangles = triangles };
            mesh.MarkDynamic();
            gameObject.AddComponent<MeshFilter>().sharedMesh = mesh;
            var renderer = gameObject.AddComponent<MeshRenderer>();
            renderer.sharedMaterial = drawn;
            renderer.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            renderer.receiveShadows = false;
            return true;
        }

        void OnDestroy() { if (mesh != null) Destroy(mesh); }
    }
}
