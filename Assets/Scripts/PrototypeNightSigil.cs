using StaticVoid;
using UnityEngine;

namespace PrototypeNight
{
    // PLACEHOLDER look for the sigil a wand's bolt leaves on the floor: a flat
    // violet ring as wide as it hurts, which brightens until it next does.
    // Drawn from its own projectile row, one that stays where it is, so a
    // player's and a town caster's look the same to everyone who sees them.
    // Display only: whom it hurts, and when, is the server's.
    public sealed class PrototypeNightSigil : MonoBehaviour, IStaticVoidShotView
    {
        // What the wand leaves (server/rules.ts): its kind, how far round it
        // hurts in cells and how often in seconds.
        public const string Kind = "sigil";
        const float Radius = 1.6f, Every = 2f;
        // The server rests it half a cell over the floor, and keeps its row
        // for .3 s once it has ended.
        const float OverFloor = .5f, Lift = .04f, FadeIn = .2f, FadeOut = .25f;
        const int Around = 32, Rings = 4;
        static readonly float[] Out = { 0, .82f, .94f, 1f };
        static readonly Color[] Tint =
        {
            new Color(.58f, .24f, 1f, .16f), new Color(.58f, .24f, 1f, .30f),
            new Color(.95f, .86f, 1f, .85f), new Color(1f, .38f, .80f, 0),
        };

        static Material material;
        Mesh mesh;
        readonly Color[] colors = new Color[Around * Rings];
        double endedAt = -1;

        public static GameObject Create()
        {
            var made = new GameObject("Prototype Night Sigil");
            made.AddComponent<PrototypeNightSigil>();
            return made;
        }

        public void Fly(StaticVoidShotState row, Vector3 from, Vector3 at, Vector3 along, bool flying, double seconds)
        {
            if (!flying && endedAt < 0) endedAt = seconds;
            if (mesh == null && !Make()) return;
            transform.SetPositionAndRotation(at + Vector3.down * (OverFloor - Lift), Quaternion.identity);
            float shown = Mathf.Clamp01((float)seconds / FadeIn);
            if (endedAt >= 0) shown *= Mathf.Clamp01(1 - (float)(seconds - endedAt) / FadeOut);
            float beat = .55f + .45f * (float)(seconds % Every) / Every;
            for (int i = 0; i < colors.Length; i++)
            {
                var color = Tint[i % Rings];
                color.a *= shown * beat;
                colors[i] = color;
            }
            mesh.colors = colors;
        }

        bool Make()
        {
            // Lit by nothing: it shows the same in a dark room as at noon.
            if (material == null) material = Resources.Load<Material>("PrototypeNightSwipe");
            var drawn = material != null ? material : StaticVoidCharacters.Library?.material;
            if (drawn == null) return false;
            var vertices = new Vector3[Around * Rings];
            var triangles = new int[Around * (Rings - 1) * 6];
            for (int i = 0, t = 0; i < Around; i++)
            {
                float angle = 2 * Mathf.PI * i / Around;
                for (int r = 0; r < Rings; r++)
                {
                    vertices[i * Rings + r] = new Vector3(Mathf.Cos(angle), 0, Mathf.Sin(angle)) * (Radius * Out[r]);
                    if (r == 0) continue;
                    int a = i * Rings + r, b = (i + 1) % Around * Rings + r;
                    triangles[t++] = a - 1; triangles[t++] = b; triangles[t++] = a;
                    triangles[t++] = a - 1; triangles[t++] = b - 1; triangles[t++] = b;
                }
            }
            mesh = new Mesh { name = "sigil", vertices = vertices, triangles = triangles };
            mesh.MarkDynamic();
            gameObject.AddComponent<MeshFilter>().sharedMesh = mesh;
            var shown = gameObject.AddComponent<MeshRenderer>();
            shown.sharedMaterial = drawn;
            shown.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            shown.receiveShadows = false;
            return true;
        }

        void OnDestroy() { if (mesh != null) Destroy(mesh); }
    }
}
