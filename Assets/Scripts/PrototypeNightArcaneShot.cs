using System.Collections.Generic;
using StaticVoid;
using UnityEngine;

namespace PrototypeNight
{
    // A sigil wand's bolt, drawn from its own projectile row (Static Void's
    // StaticVoidShots asks PrototypeNightCombatFeel for it by its kind), so a
    // player's and a town caster's look the same to everyone who sees them.
    // Its shape is PrototypeNightArcaneShape's. Display only: whom the bolt
    // and its burst hurt is the server's.
    public sealed class PrototypeNightArcaneShot : MonoBehaviour, IStaticVoidShotView
    {
        // The wand's kind of shot (server/rules.ts).
        public const string Kind = "arcane";
        const int Around = 20, Spikes = 8, Zigs = 7;
        const float SparkWidth = .07f, Zig = .11f;
        static readonly Color Violet = new Color(.58f, .24f, 1f), Pale = new Color(.95f, .86f, 1f), Rose = new Color(1f, .38f, .80f);

        static Material material;
        Mesh mesh;
        MeshRenderer shown;
        double stoppedAt = -1;
        readonly List<Vector3> vertices = new List<Vector3>();
        readonly List<Color> colors = new List<Color>();
        readonly List<int> triangles = new List<int>();

        public static GameObject Create()
        {
            var made = new GameObject("Prototype Night Arcane Shot");
            made.AddComponent<PrototypeNightArcaneShot>();
            return made;
        }

        public void Fly(StaticVoidShotState row, Vector3 from, Vector3 at, Vector3 along, bool flying, double seconds)
        {
            // An arrow in a wall stays there; this bolt bursts against it.
            bool stopped = !flying || (row.stuck && seconds >= row.stopped / 1e6);
            if (stopped && stoppedAt < 0) stoppedAt = seconds;
            var shape = PrototypeNightArcaneShape.At((at - from).magnitude, stopped ? (float)(seconds - stoppedAt) : -1, seconds);
            if (mesh == null && !Make()) return;
            shown.enabled = shape.visible;
            if (!shape.visible) return;
            transform.SetPositionAndRotation(at, Quaternion.identity);
            transform.localScale = Vector3.one;

            var view = Camera.main != null ? Camera.main.transform : null;
            var right = view != null ? view.right : Vector3.right;
            var up = view != null ? view.up : Vector3.up;
            var toEye = view != null ? (view.position - at).normalized : Vector3.back;
            var way = along.sqrMagnitude > 1e-8f ? along.normalized : Vector3.forward;
            vertices.Clear();
            colors.Clear();
            triangles.Clear();
            if (shape.tail > .05f && shape.opacity > 0) Spark(way, toEye, shape, seconds);
            if (shape.opacity > 0)
            {
                Disc(right, up, shape.glow, Violet, .70f * shape.opacity);
                Shard(right, up, shape.shard, shape.spin, shape.opacity);
            }
            if (shape.burstOpacity > 0) Burst(right, up, shape.burst, shape.burstOpacity);
            mesh.Clear();
            mesh.SetVertices(vertices);
            mesh.SetColors(colors);
            mesh.SetTriangles(triangles, 0);
            mesh.RecalculateBounds();
        }

        bool Make()
        {
            // Lit by nothing: it shines the same in a dark room as at noon.
            if (material == null) material = Resources.Load<Material>("PrototypeNightSwipe");
            var drawn = material != null ? material : StaticVoidCharacters.Library?.material;
            if (drawn == null) return false;
            mesh = new Mesh { name = "arcane shot" };
            mesh.MarkDynamic();
            gameObject.AddComponent<MeshFilter>().sharedMesh = mesh;
            shown = gameObject.AddComponent<MeshRenderer>();
            shown.sharedMaterial = drawn;
            shown.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            shown.receiveShadows = false;
            return true;
        }

        int Vertex(Vector3 at, Color color, float alpha)
        {
            color.a = Mathf.Clamp01(alpha);
            vertices.Add(at);
            colors.Add(color);
            return vertices.Count - 1;
        }

        void Triangle(int a, int b, int c) { triangles.Add(a); triangles.Add(b); triangles.Add(c); }

        static Vector3 Out(Vector3 right, Vector3 up, float angle) => right * Mathf.Cos(angle) + up * Mathf.Sin(angle);

        // A soft round glow facing the viewer.
        void Disc(Vector3 right, Vector3 up, float radius, Color color, float alpha)
        {
            int middle = Vertex(Vector3.zero, color, alpha), first = vertices.Count;
            for (int i = 0; i < Around; i++) Vertex(Out(right, up, 2 * Mathf.PI * i / Around) * radius, color, 0);
            for (int i = 0; i < Around; i++) Triangle(middle, first + i, first + (i + 1) % Around);
        }

        // The shard: a long four-pointed star, pale in the middle, spinning.
        void Shard(Vector3 right, Vector3 up, float reach, float spin, float alpha)
        {
            int middle = Vertex(Vector3.zero, Pale, alpha), first = vertices.Count;
            for (int i = 0; i < 8; i++)
            {
                float far = i % 2 == 1 ? .22f : i % 4 == 0 ? 1 : .55f;
                Vertex(Out(right, up, spin + Mathf.PI * i / 4) * (reach * far), i % 2 == 1 ? Pale : Rose, alpha);
            }
            for (int i = 0; i < 8; i++) Triangle(middle, first + i, first + (i + 1) % 8);
        }

        // The burst: a thin bright ring at its edge, with spikes inside it.
        void Burst(Vector3 right, Vector3 up, float radius, float alpha)
        {
            Disc(right, up, radius * .8f, Violet, .45f * alpha);
            int first = vertices.Count;
            for (int i = 0; i < Around; i++)
            {
                var way = Out(right, up, 2 * Mathf.PI * i / Around);
                Vertex(way * (radius * .80f), Violet, 0);
                Vertex(way * (radius * .93f), Pale, .9f * alpha);
                Vertex(way * radius, Rose, 0);
            }
            for (int i = 0; i < Around; i++)
                for (int j = 0; j < 2; j++)
                {
                    int a = first + i * 3 + j, b = first + (i + 1) % Around * 3 + j;
                    Triangle(a, a + 1, b);
                    Triangle(b, a + 1, b + 1);
                }
            for (int i = 0; i < Spikes; i++)
            {
                float a = 2 * Mathf.PI * (i + .5f) / Spikes;
                Vector3 way = Out(right, up, a), across = Out(right, up, a + Mathf.PI / 2) * (radius * .05f);
                int p = Vertex(way * (radius * .18f) - across, Rose, .8f * alpha), q = Vertex(way * (radius * .18f) + across, Rose, .8f * alpha),
                    tip = Vertex(way * (radius * (i % 2 == 0 ? .86f : .62f)), Pale, .2f * alpha);
                Triangle(p, q, tip);
            }
        }

        // The jagged spark behind it, which jumps to a new line a dozen times
        // a second.
        void Spark(Vector3 way, Vector3 toEye, PrototypeNightArcaneShape shape, double seconds)
        {
            var side = Vector3.Cross(way, Mathf.Abs(way.y) > .9f ? Vector3.right : Vector3.up).normalized;
            var over = Vector3.Cross(side, way);
            var width = Vector3.Cross(way, toEye);
            width = width.sqrMagnitude > 1e-6f ? width.normalized : side;
            float beat = Mathf.Floor((float)(seconds % 60) * 12), size = shape.shard / PrototypeNightArcaneShape.Shard;
            int first = vertices.Count;
            for (int i = 0; i <= Zigs; i++)
            {
                float u = i / (float)Zigs, a = beat * 2.4f + i * 2.7f;
                var middle = way * -(u * shape.tail) + (i == 0 ? Vector3.zero : (side * Mathf.Cos(a) + over * Mathf.Sin(a)) * (Zig * size));
                float half = SparkWidth * .5f * size * (1 - .8f * u), alpha = .9f * (1 - u) * shape.opacity;
                var color = Color.Lerp(Rose, Violet, u);
                Vertex(middle - width * half, color, alpha);
                Vertex(middle + width * half, color, alpha);
                if (i == 0) continue;
                int b = first + (i - 1) * 2;
                Triangle(b, b + 1, b + 2);
                Triangle(b + 2, b + 1, b + 3);
            }
        }

        void OnDestroy() { if (mesh != null) Destroy(mesh); }
    }
}
