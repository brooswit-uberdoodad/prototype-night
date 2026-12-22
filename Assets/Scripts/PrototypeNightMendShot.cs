using System.Collections.Generic;
using StaticVoid;
using UnityEngine;

namespace PrototypeNight
{
    // A mending staff's shot, drawn from its own projectile row (Static Void's
    // StaticVoidShots asks PrototypeNightCombatFeel for it by its kind), so a
    // player's and a healer's look the same to everyone who sees them. Its
    // shape is PrototypeNightMendShape's. Display only: whom it mends is the
    // server's.
    public sealed class PrototypeNightMendShot : MonoBehaviour, IStaticVoidShotView
    {
        // The engine's name for a shot that mends (network/world/arrow.ts).
        public const string Kind = "mend";
        const int Around = 14, Along = 18;
        const float RibbonWidth = .065f, Winding = .13f, TurnsPerCell = 1.1f;
        static readonly Color Light = new Color(.30f, 1f, .56f), Bright = new Color(.93f, 1f, .90f), Gold = new Color(1f, .87f, .42f);

        static Material material;
        Mesh mesh;
        MeshRenderer shown;
        double stoppedAt = -1;
        readonly List<Vector3> vertices = new List<Vector3>();
        readonly List<Color> colors = new List<Color>();
        readonly List<int> triangles = new List<int>();

        public static GameObject Create()
        {
            var made = new GameObject("Prototype Night Mending Shot");
            made.AddComponent<PrototypeNightMendShot>();
            return made;
        }

        public void Fly(StaticVoidShotState row, Vector3 from, Vector3 at, Vector3 along, bool flying, double seconds)
        {
            // An arrow in a wall stays there; this light goes out against it.
            bool stopped = !flying || (row.stuck && seconds >= row.stopped / 1e6);
            if (stopped && stoppedAt < 0) stoppedAt = seconds;
            var shape = PrototypeNightMendShape.At((at - from).magnitude, stopped ? (float)(seconds - stoppedAt) : -1,
                seconds, row.hits > 0);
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
            if (shape.tail > .05f)
            {
                Ribbon(way, toEye, shape, seconds, 0, Light);
                Ribbon(way, toEye, shape, seconds, Mathf.PI, Gold);
            }
            Disc(right, up, shape.halo, Light, .62f * shape.opacity);
            if (shape.ringOpacity > 0) Ring(right, up, shape.ring, .8f * shape.ringOpacity);
            Bar(right, up, shape.cross, shape.opacity);
            Bar(up, right, shape.cross, shape.opacity);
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
            mesh = new Mesh { name = "mending shot" };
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

        // A soft round glow facing the viewer.
        void Disc(Vector3 right, Vector3 up, float radius, Color color, float alpha)
        {
            int middle = Vertex(Vector3.zero, color, alpha), first = vertices.Count;
            for (int i = 0; i < Around; i++) Vertex(Out(right, up, i) * radius, color, 0);
            for (int i = 0; i < Around; i++) Triangle(middle, first + i, first + (i + 1) % Around);
        }

        static Vector3 Out(Vector3 right, Vector3 up, int i)
        {
            float a = 2 * Mathf.PI * i / Around;
            return right * Mathf.Cos(a) + up * Mathf.Sin(a);
        }

        // The ring it opens into on whoever it mended.
        void Ring(Vector3 right, Vector3 up, float radius, float alpha)
        {
            int first = vertices.Count;
            for (int i = 0; i < Around; i++)
            {
                var way = Out(right, up, i);
                Vertex(way * (radius * .72f), Light, 0);
                Vertex(way * (radius * .92f), Bright, alpha);
                Vertex(way * radius, Light, 0);
            }
            for (int i = 0; i < Around; i++)
                for (int j = 0; j < 2; j++)
                {
                    int a = first + i * 3 + j, b = first + (i + 1) % Around * 3 + j;
                    Triangle(a, a + 1, b);
                    Triangle(b, a + 1, b + 1);
                }
        }

        // One bar of the cross, its ends drawn to a point.
        void Bar(Vector3 way, Vector3 across, float reach, float alpha)
        {
            float half = reach * .24f;
            int a = Vertex(way * -reach, Bright, 0), b = Vertex(way * (-reach * .62f) + across * half, Bright, alpha),
                c = Vertex(way * (-reach * .62f) - across * half, Bright, alpha), d = Vertex(way * (reach * .62f) + across * half, Bright, alpha),
                e = Vertex(way * (reach * .62f) - across * half, Bright, alpha), f = Vertex(way * reach, Bright, 0);
            Triangle(a, b, c);
            Triangle(b, d, c);
            Triangle(c, d, e);
            Triangle(d, f, e);
        }

        // One of the two ribbons that wind round the way it came.
        void Ribbon(Vector3 way, Vector3 toEye, PrototypeNightMendShape shape, double seconds, float phase, Color color)
        {
            var side = Vector3.Cross(way, Mathf.Abs(way.y) > .9f ? Vector3.right : Vector3.up).normalized;
            var over = Vector3.Cross(side, way);
            var width = Vector3.Cross(way, toEye);
            width = width.sqrMagnitude > 1e-6f ? width.normalized : side;
            int first = vertices.Count;
            for (int i = 0; i <= Along; i++)
            {
                float u = i / (float)Along, back = u * shape.tail;
                float a = phase + (float)(seconds * 9) + back * TurnsPerCell * 2 * Mathf.PI;
                float wide = Winding * Mathf.Min(1, u * 4) * (1 - .5f * u) * shape.halo / PrototypeNightMendShape.Halo;
                var middle = way * -back + (side * Mathf.Cos(a) + over * Mathf.Sin(a)) * wide;
                float half = RibbonWidth * .5f * (1 - .7f * u);
                float alpha = .85f * (1 - u) * shape.opacity;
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
