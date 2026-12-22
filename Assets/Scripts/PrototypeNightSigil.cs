using System;
using System.Collections.Generic;
using StaticVoid;
using UnityEngine;

namespace PrototypeNight
{
    // A readable, translucent ward: a luminous boundary, fine inner seal and
    // eight angular glyphs. The server alone owns damage and timing. Its
    // gentle breathing light is decorative, not a synchronized countdown.
    public sealed class PrototypeNightSigil : MonoBehaviour, IStaticVoidShotView
    {
        public const string Kind = "sigil";
        const float Radius = 1.6f, Every = 2f;
        const float OverFloor = .5f, Lift = .045f, FadeIn = .16f, FadeOut = .22f;
        const int Around = 48;
        static Material material;
        Mesh mesh;
        StreamedWorld world;
        Vector3[] pattern, projected;
        Color[] tint, colors;
        bool[] visible;
        double endedAt = -1, nextGround = -1;
        static readonly Color Violet = new Color(.55f, .22f, .96f, .14f);
        static readonly Color Rim = new Color(.92f, .65f, 1f, .82f);
        static readonly Color Rune = new Color(1f, .82f, .98f, .58f);
        static readonly Color Clear = new Color(.64f, .22f, .9f, 0);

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
            transform.SetPositionAndRotation(at, Quaternion.identity);
            if (seconds >= nextGround)
            {
                Ground(at);
                nextGround = seconds + .5;
            }
            float shown = Mathf.Clamp01((float)seconds / FadeIn);
            if (endedAt >= 0) shown *= Mathf.Clamp01(1 - (float)(seconds - endedAt) / FadeOut);
            float breath = .88f + .12f * Mathf.Cos((float)seconds * 2 * Mathf.PI / Every);
            for (int i = 0; i < colors.Length; i++)
            {
                var c = tint[i];
                c.a *= visible[i] ? shown * breath : 0;
                colors[i] = c;
            }
            mesh.colors = colors;
        }

        // Project the seal onto this loaded floor, not the roof above or the
        // storey below. Invalid/unloaded samples fade out rather than painting
        // through walls or falling away down a cliff. Refit twice a second
        // in case the town builds or destroys a nearby cube during the effect.
        void Ground(Vector3 at)
        {
            if (world == null) world = GetComponentInParent<StaticVoidShots>()?.world;
            var center = world != null ? world.transform.InverseTransformPoint(at) : at;
            float floor = center.y - OverFloor;
            for (int i = 0; i < pattern.Length; i++)
            {
                var p = center + pattern[i];
                float y = floor;
                bool ok = world == null || Floor(p.x, p.z, floor, out y);
                var pos = new Vector3(p.x, ok ? y + Lift : floor + Lift, p.z);
                if (world != null) pos = world.transform.TransformPoint(pos);
                projected[i] = transform.InverseTransformPoint(pos);
                visible[i] = ok;
            }
            mesh.vertices = projected;
            mesh.RecalculateBounds();
        }

        bool Floor(float x, float z, float reference, out float height)
        {
            height = reference;
            int cx = StaticVoidWalk.CellOf(x), cz = StaticVoidWalk.CellOf(z);
            var column = world.Column(cx, cz);
            if (column == null)
                return !world.IsSolid(cx, cz) && world.TryGround(x, z, out height) && Mathf.Abs(height - reference) <= .8f;
            // Prefer a nearby upper face (including ramp height at x,z). Never
            // bridge a distinct floor or a vertical wall.
            double nearest = .8;
            bool found = false; float chosen = reference;
            void Consider(double y)
            {
                double distance = Math.Abs(y - reference);
                if (distance > nearest) return;
                foreach (var s in column.Spans)
                    if (s.Lo <= y + .02 && StaticVoidWalk.TopOf(s, x, z) > y + .08) return;
                chosen = (float)y; nearest = distance; found = true;
            }
            Consider(column.Base);
            foreach (var s in column.Spans) Consider(StaticVoidWalk.TopOf(s, x, z));
            height = chosen; return found;
        }

        bool Make()
        {
            if (material == null) material = Resources.Load<Material>("PrototypeNightSwipe");
            var drawn = material != null ? material : StaticVoidCharacters.Library?.material;
            if (drawn == null) return false;
            var v = new List<Vector3>(); var t = new List<int>(); var c = new List<Color>();
            Vector3 Polar(float fraction, float angle) => new Vector3(Mathf.Cos(angle), 0, Mathf.Sin(angle)) * (Radius * fraction);
            void Quad(Vector3 a, Vector3 b, Vector3 d, Vector3 e, Color ca, Color cb, Color cd, Color ce)
            {
                int k = v.Count; v.Add(a); v.Add(b); v.Add(d); v.Add(e);
                c.Add(ca); c.Add(cb); c.Add(cd); c.Add(ce);
                t.Add(k); t.Add(k+1); t.Add(k+2); t.Add(k); t.Add(k+2); t.Add(k+3);
            }
            void Band(float low, float high, Color inner, Color outer, int start, int count)
            {
                for (int i = start; i < start + count; i++)
                {
                    float a = i * 2 * Mathf.PI / Around, b = (i+1) * 2 * Mathf.PI / Around;
                    Quad(Polar(low,a), Polar(high,a), Polar(high,b), Polar(low,b), inner, outer, outer, inner);
                }
            }
            void Stroke(Vector3 a, Vector3 b, float width, Color color)
            {
                var n = Vector3.Cross(Vector3.up, b-a).normalized * width * Radius * .5f;
                Quad(a-n, b-n, b+n, a+n, color, color, color, color);
            }
            // A very light wash, crisp double outer edge and broken inner ring.
            Band(0, .9f, Clear, Violet, 0, Around);
            Band(.90f, .97f, Violet, Rim, 0, Around);
            Band(.97f, 1f, Rim, Clear, 0, Around);
            for (int i = 0; i < 8; i++)
            {
                Band(.56f, .58f, Rune, Rune, i*6+1, 4);
                float a = i * Mathf.PI / 4;
                // Faceted runic diamonds and short inwards accents.
                var tip = Polar(.84f,a); var left = Polar(.71f,a-.10f); var heel = Polar(.62f,a); var right = Polar(.71f,a+.10f);
                Stroke(tip,left,.022f,Rune); Stroke(left,heel,.022f,Rune);
                Stroke(heel,right,.022f,Rune); Stroke(right,tip,.022f,Rune);
                Stroke(Polar(.48f,a),Polar(.39f,a),.02f,Rune);
            }
            for (int i = 0; i < 8; i++)
                Stroke(Polar(.24f,i*Mathf.PI/4),Polar(.24f,(i+1)*Mathf.PI/4),.025f,Rune);
            pattern = v.ToArray(); projected = new Vector3[pattern.Length]; tint = c.ToArray(); colors = new Color[pattern.Length]; visible = new bool[pattern.Length];
            mesh = new Mesh { name = "sigil seal", vertices = pattern, triangles = t.ToArray(), colors = colors };
            mesh.MarkDynamic();
            gameObject.AddComponent<MeshFilter>().sharedMesh = mesh;
            var view = gameObject.AddComponent<MeshRenderer>();
            view.sharedMaterial = drawn;
            view.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            view.receiveShadows = false;
            return true;
        }

        void OnDestroy() { if (mesh != null) Destroy(mesh); }
    }
}
