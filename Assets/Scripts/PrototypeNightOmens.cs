using System.Collections.Generic;
using StaticVoid;
using UnityEngine;

namespace PrototypeNight
{
    // Visual-only omens: the veil closes at the place of the original mend,
    // never following the hidden character. The eye floats over the bolt's
    // landing point, not over the people it reveals.
    public sealed class PrototypeNightOmens : MonoBehaviour, IStaticVoidShotView
    {
        public const string VeilKind = "veil", EyeKind = "eye";
        const float OverFloor = .5f, FadeIn = .15f, FadeOut = .25f;
        const float EyeHeight = 2.6f;
        static readonly Color Silver = new Color(.78f, .92f, 1f, .68f);
        static readonly Color Ice = new Color(.39f, .68f, .98f, .22f);
        static readonly Color Clear = new Color(.53f, .76f, 1f, 0);
        static readonly Color Gold = new Color(1f, .76f, .28f, .86f);
        static readonly Color Honey = new Color(1f, .51f, .12f, .38f);
        static readonly Color Ivory = new Color(1f, .96f, .63f, .94f);
        static Material material;
        Mesh mesh;
        Color[] tint, colors;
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
            // The strongest veil cue is brief. A faint remnant lingers at the
            // cast point until the server removes the row; it is not a tracker.
            float close = Mathf.SmoothStep(0, 1, Mathf.Clamp01(age / .85f));
            float wide = eye ? 1 : Mathf.Lerp(1, .26f, close);
            float breath = eye ? .91f + .09f * Mathf.Sin(age * 3f) : Mathf.Lerp(1, .28f, close);
            float bob = eye ? .08f * Mathf.Sin(age * 2f) : 0;
            transform.SetPositionAndRotation(at + Vector3.down * OverFloor + Vector3.up * bob,
                Quaternion.Euler(0, age * (eye ? 65 : 38), 0));
            transform.localScale = new Vector3(wide, 1, wide);
            for (int i = 0; i < colors.Length; i++)
            {
                Color c = tint[i];
                c.a *= shown * breath;
                colors[i] = c;
            }
            mesh.colors = colors;
        }

        static Vector3 Polar(float r, float a, float y) =>
            new Vector3(r * Mathf.Cos(a), y, r * Mathf.Sin(a));

        // Build one transparent mesh per omen; no extra particle emitters or
        // per-frame geometry allocation. Soft edges are vertex alpha.
        sealed class Art
        {
            public readonly List<Vector3> v = new List<Vector3>();
            public readonly List<int> t = new List<int>();
            public readonly List<Color> c = new List<Color>();
            public void Quad(Vector3 a, Vector3 b, Vector3 d, Vector3 e, Color ca, Color cb, Color cd, Color ce)
            {
                int i = v.Count;
                v.Add(a); v.Add(b); v.Add(d); v.Add(e);
                c.Add(ca); c.Add(cb); c.Add(cd); c.Add(ce);
                t.Add(i); t.Add(i+1); t.Add(i+2); t.Add(i); t.Add(i+2); t.Add(i+3);
            }
            public void Tri(Vector3 a, Vector3 b, Vector3 d, Color ca, Color cb, Color cd)
            {
                int i = v.Count;
                v.Add(a); v.Add(b); v.Add(d);
                c.Add(ca); c.Add(cb); c.Add(cd);
                t.Add(i); t.Add(i+1); t.Add(i+2);
            }
        }

        static Vector3 VeilPoint(float strand, float u, float side)
        {
            float r = Mathf.Lerp(.78f, .16f, u);
            float angle = strand + u * 1.9f + side * Mathf.Sin(Mathf.PI * u);
            return Polar(r, angle, .08f + 2.13f * u);
        }

        static void Veil(Art a)
        {
            // Four twisting fabric-like strips, each with a thin silver vein
            // and transparent sides. No enclosing cylinder or opaque wall.
            for (int k = 0; k < 4; k++)
            {
                float strand = k * Mathf.PI / 2;
                for (int j = 0; j < 14; j++)
                {
                    float u = j / 14f, w = (j+1) / 14f;
                    float glowU = Mathf.Sin(Mathf.PI*u), glowW = Mathf.Sin(Mathf.PI*w);
                    Color su = Silver, sw = Silver, iu = Ice, iw = Ice;
                    su.a *= glowU; sw.a *= glowW; iu.a *= glowU; iw.a *= glowW;
                    a.Quad(VeilPoint(strand,u,-.38f), VeilPoint(strand,w,-.38f),
                        VeilPoint(strand,w,-.045f), VeilPoint(strand,u,-.045f),
                        Clear,Clear,iw,iu);
                    a.Quad(VeilPoint(strand,u,-.045f), VeilPoint(strand,w,-.045f),
                        VeilPoint(strand,w,.045f), VeilPoint(strand,u,.045f),
                        su,sw,sw,su);
                    a.Quad(VeilPoint(strand,u,.045f), VeilPoint(strand,w,.045f),
                        VeilPoint(strand,w,.38f), VeilPoint(strand,u,.38f),
                        iu,iw,Clear,Clear);
                }
            }
            for (int k = 0; k < 8; k++)
            {
                float angle = k * Mathf.PI / 4 + .17f;
                float y = .24f + .22f * (k % 6);
                Vector3 p = Polar(.66f - .05f*(k%4), angle, y);
                Vector3 s = Polar(.052f, angle + Mathf.PI/2, 0);
                Vector3 up = Vector3.up * (.075f + .02f * (k%3));
                a.Quad(p-up,p+s,p+up,p-s,Clear,Ice,Silver,Ice);
            }
        }

        static Vector3 Lens(float angle, float scale, float turn)
        {
            float x = Mathf.Cos(angle) * .49f * scale;
            float y = Mathf.Sin(angle);
            // Pinch the eyelids into points at either end, not an oval.
            y *= Mathf.Abs(y) * .27f * scale;
            return new Vector3(x*Mathf.Cos(turn), EyeHeight+y, x*Mathf.Sin(turn));
        }

        static void Eye(Art a)
        {
            // Two crossed, pointed eyelids keep the icon recognisable as it
            // rotates. A faceted amber iris is solid-looking only at its core.
            for (int side = 0; side < 2; side++)
            {
                float turn = side * Mathf.PI/2;
                for (int j = 0; j < 24; j++)
                {
                    float u = j * Mathf.PI/12, w = (j+1)*Mathf.PI/12;
                    a.Quad(Lens(u,1.10f,turn),Lens(w,1.10f,turn),
                        Lens(w,1,turn),Lens(u,1,turn),Honey,Honey,Gold,Gold);
                    a.Quad(Lens(u,1,turn),Lens(w,1,turn),
                        Lens(w,.84f,turn),Lens(u,.84f,turn),Gold,Gold,Honey,Honey);
                }
            }
            Vector3 top = Vector3.up * (EyeHeight+.19f), bottom = Vector3.up * (EyeHeight-.19f);
            for (int j = 0; j < 8; j++)
            {
                float u=j*Mathf.PI/4,w=(j+1)*Mathf.PI/4;
                Vector3 p=Polar(.135f,u,EyeHeight),q=Polar(.135f,w,EyeHeight);
                Color facet = j%2 == 0 ? Ivory : Gold;
                a.Tri(top,p,q,Gold,facet,facet);
                a.Tri(bottom,q,p,Honey,facet,facet);
            }
            // Segmented orbit stays local to the icon. It's decorative, not
            // a false nine-cell radius indicator or a countdown.
            for (int k=0;k<6;k++)
            {
                float start=k*Mathf.PI/3+.10f;
                for(int j=0;j<4;j++)
                {
                    float u=start+j*.13f,w=u+.13f;
                    float y=EyeHeight-.35f;
                    a.Quad(Polar(.48f,u,y),Polar(.48f,w,y),Polar(.51f,w,y),Polar(.51f,u,y),
                        Honey,Honey,Gold,Gold);
                }
                float angle=start+.61f;
                Vector3 p=Polar(.55f,angle,EyeHeight-.35f);
                Vector3 s=Polar(.042f,angle+Mathf.PI/2,0);
                Vector3 n=Polar(.07f,angle,0);
                a.Quad(p-n,p+s,p+n,p-s,Honey,Gold,Ivory,Gold);
            }
        }

        bool Make()
        {
            if (material == null) material = Resources.Load<Material>("PrototypeNightSwipe");
            var drawn = material != null ? material : StaticVoidCharacters.Library?.material;
            if (drawn == null) return false;
            var art = new Art();
            if (eye) Eye(art); else Veil(art);
            tint = art.c.ToArray();
            colors = new Color[tint.Length];
            mesh = new Mesh { name = eye ? "Amber eye" : "Silver veil", vertices = art.v.ToArray(), triangles = art.t.ToArray() };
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
