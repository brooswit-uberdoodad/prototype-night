using StaticVoid;
using UnityEngine;

namespace PrototypeNight
{
    // PLACEHOLDER look for the halo a mending staff leaves by whom it mends: a
    // faint green dome as wide as it shelters, brightest at the floor. Drawn
    // from its own projectile row, one that stays where it is, so a player's
    // and a town healer's look the same to everyone who sees them. Display
    // only: whom it shelters, and from how much, is the server's.
    public sealed class PrototypeNightHalo : MonoBehaviour, IStaticVoidShotView
    {
        // What the staff leaves (server/rules.ts): its kind, and how far round
        // it shelters in cells.
        public const string Kind = "halo";
        const float Radius = 1.6f;
        // The server rests it half a cell over the floor, and keeps its row
        // for .3 s once it has ended.
        const float OverFloor = .5f, Lift = .04f, FadeIn = .2f, FadeOut = .25f;
        const int Around = 32, Rings = 6;
        static readonly Color Floor = new Color(.93f, 1f, .90f, .55f), Dome = new Color(.30f, 1f, .56f, .16f);

        static Material material;
        Mesh mesh;
        readonly Color[] colors = new Color[Around * Rings];
        double endedAt = -1;

        public static GameObject Create()
        {
            var made = new GameObject("Prototype Night Halo");
            made.AddComponent<PrototypeNightHalo>();
            return made;
        }

        public void Fly(StaticVoidShotState row, Vector3 from, Vector3 at, Vector3 along, bool flying, double seconds)
        {
            if (!flying && endedAt < 0) endedAt = seconds;
            if (mesh == null && !Make()) return;
            transform.SetPositionAndRotation(at + Vector3.down * (OverFloor - Lift), Quaternion.identity);
            float shown = Mathf.Clamp01((float)seconds / FadeIn);
            if (endedAt >= 0) shown *= Mathf.Clamp01(1 - (float)(seconds - endedAt) / FadeOut);
            for (int i = 0; i < colors.Length; i++)
            {
                int ring = i % Rings;
                var color = ring == 0 ? Floor : Dome;
                color.a *= shown * (1 - ring / (float)Rings);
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
                    float up = .5f * Mathf.PI * r / (Rings - 1);
                    vertices[i * Rings + r] = new Vector3(Mathf.Cos(angle) * Mathf.Cos(up), Mathf.Sin(up), Mathf.Sin(angle) * Mathf.Cos(up)) * Radius;
                    if (r == 0) continue;
                    int a = i * Rings + r, b = (i + 1) % Around * Rings + r;
                    triangles[t++] = a - 1; triangles[t++] = a; triangles[t++] = b;
                    triangles[t++] = a - 1; triangles[t++] = b; triangles[t++] = b - 1;
                }
            }
            mesh = new Mesh { name = "halo", vertices = vertices, triangles = triangles };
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
