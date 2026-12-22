using System;
using System.Collections.Generic;
using StaticVoid;
using UnityEngine;

namespace PrototypeNight
{
    // A delicate protective canopy: mint glass, gilded ribs and a clear ring
    // marking the sheltered footprint. The server owns all ward mechanics.
    public sealed class PrototypeNightHalo : MonoBehaviour, IStaticVoidShotView
    {
        public const string Kind = "halo";
        const float Radius = 1.6f;
        const float OverFloor = .5f, Lift = .05f, FadeIn = .2f, FadeOut = .25f;
        const int Around = 48, Rings = 6;
        static readonly Color Glass = new Color(.25f, .91f, .70f, .045f);
        static readonly Color Mint = new Color(.54f, 1f, .83f, .65f);
        static readonly Color Gold = new Color(1f, .85f, .44f, .57f);
        static readonly Color Clear = new Color(.45f, .97f, .77f, 0);
        static Material material;
        Mesh mesh;
        StreamedWorld world;
        Vector3[] pattern, projected;
        Color[] tint, colors;
        bool[] visible;
        double endedAt = -1, nextGround = -1;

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
            transform.SetPositionAndRotation(at, Quaternion.identity);
            if (seconds >= nextGround) { Ground(at); nextGround = seconds + .5; }
            float shown = Mathf.Clamp01((float)seconds / FadeIn);
            if (endedAt >= 0) shown *= Mathf.Clamp01(1 - (float)(seconds - endedAt) / FadeOut);
            float breath = .92f + .08f * Mathf.Sin((float)seconds * 2f);
            for (int i = 0; i < colors.Length; i++)
            {
                var c = tint[i]; c.a *= visible[i] ? shown * breath : 0; colors[i] = c;
            }
            mesh.colors = colors;
        }

        // Root the rim on the nearby floor. Higher portions retain their
        // silhouette rather than bending the canopy around steps.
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
                float blend = 1 - Mathf.Clamp01(pattern[i].y / (.7f * Radius));
                var pos = new Vector3(p.x, floor + Lift + pattern[i].y + (ok ? (y-floor)*blend : 0), p.z);
                if (world != null) pos = world.transform.TransformPoint(pos);
                projected[i] = transform.InverseTransformPoint(pos);
                visible[i] = ok;
            }
            mesh.vertices = projected; mesh.RecalculateBounds();
        }

        bool Floor(float x, float z, float reference, out float height)
        {
            height = reference;
            int cx = StaticVoidWalk.CellOf(x), cz = StaticVoidWalk.CellOf(z);
            var column = world.Column(cx, cz);
            if (column == null)
                return !world.IsSolid(cx, cz) && world.TryGround(x, z, out height) && Mathf.Abs(height-reference) <= .8f;
            double nearest = .8; bool found = false; float chosen = reference;
            void Consider(double y)
            {
                double distance = Math.Abs(y-reference);
                if (distance > nearest) return;
                foreach (var s in column.Spans)
                    if (s.Lo <= y + .02 && StaticVoidWalk.TopOf(s,x,z) > y+.08) return;
                chosen = (float)y; nearest = distance; found = true;
            }
            Consider(column.Base);
            foreach (var s in column.Spans) Consider(StaticVoidWalk.TopOf(s,x,z));
            height = chosen; return found;
        }

        bool Make()
        {
            if (material == null) material = Resources.Load<Material>("PrototypeNightSwipe");
            var drawn = material != null ? material : StaticVoidCharacters.Library?.material;
            if (drawn == null) return false;
            var v = new List<Vector3>(); var t = new List<int>(); var c = new List<Color>();
            Vector3 P(float r, float angle, float y=0) => new Vector3(Mathf.Cos(angle)*r, y, Mathf.Sin(angle)*r)*Radius;
            Vector3 Dome(float a, float elevation) => P(Mathf.Cos(elevation),a,Mathf.Sin(elevation)*.88f);
            void Quad(Vector3 a, Vector3 b, Vector3 d, Vector3 e, Color ca, Color cb, Color cd, Color ce)
            {
                int k=v.Count; v.Add(a);v.Add(b);v.Add(d);v.Add(e);c.Add(ca);c.Add(cb);c.Add(cd);c.Add(ce);
                t.Add(k);t.Add(k+1);t.Add(k+2);t.Add(k);t.Add(k+2);t.Add(k+3);
            }
            void Band(float lo,float hi,Color inside,Color outside,int start,int count)
            {
                for(int i=start;i<start+count;i++)
                {
                    float a=i*2*Mathf.PI/Around,b=(i+1)*2*Mathf.PI/Around;
                    Quad(P(lo,a),P(hi,a),P(hi,b),P(lo,b),inside,outside,outside,inside);
                }
            }
            // Thin luminous edge with a soft inner glow, and eight gold
            // inlays at the feet of the arches. Nothing exceeds Radius.
            Band(.83f,.965f,Clear,Mint,0,Around);
            Band(.965f,1f,Mint,Clear,0,Around);
            for(int i=0;i<8;i++) Band(.73f,.75f,Gold,Gold,i*6+1,4);
            // The extremely faint canopy stays see-through during combat.
            for(int i=0;i<Around;i++)
            {
                float a=i*2*Mathf.PI/Around,b=(i+1)*2*Mathf.PI/Around;
                for(int r=0;r<Rings-1;r++)
                {
                    float lo=r*.5f*Mathf.PI/(Rings-1),hi=(r+1)*.5f*Mathf.PI/(Rings-1);
                    Quad(Dome(a,lo),Dome(a,hi),Dome(b,hi),Dome(b,lo),Glass,Glass,Glass,Glass);
                }
            }
            // Eight long curved ribs, narrowing and fading before the crown;
            // their feet and fine gold tracery make this read as a shelter.
            for(int i=0;i<8;i++)
            {
                float a=i*Mathf.PI/4;
                for(int r=0;r<8;r++)
                {
                    float lo=r*1.33f/8,hi=(r+1)*1.33f/8;
                    float w=.014f*(1-r/12f),wn=.014f*(1-(r+1)/12f);
                    Color bottom=r<2?Gold:Mint, top=r==7?Clear:Mint;
                    bottom.a*=.64f;top.a*=.64f;
                    Quad(Dome(a-w,lo),Dome(a-wn,hi),Dome(a+wn,hi),Dome(a+w,lo),bottom,top,top,bottom);
                }
                // Small inset diamond at each foot, lifted a little above ground.
                float e=.16f, z=.32f, m=.24f, w2=.07f;
                var left=Dome(a-w2,m);var right=Dome(a+w2,m);
                var low=Dome(a,e);var high=Dome(a,z);
                Quad(low,left,high,right,Clear,Gold,Clear,Gold);
            }
            pattern=v.ToArray();projected=new Vector3[pattern.Length];tint=c.ToArray();colors=new Color[pattern.Length];visible=new bool[pattern.Length];
            mesh=new Mesh{name="protective halo",vertices=pattern,triangles=t.ToArray(),colors=colors};
            mesh.MarkDynamic();gameObject.AddComponent<MeshFilter>().sharedMesh=mesh;
            var renderer=gameObject.AddComponent<MeshRenderer>();renderer.sharedMaterial=drawn;
            renderer.shadowCastingMode=UnityEngine.Rendering.ShadowCastingMode.Off;renderer.receiveShadows=false;
            return true;
        }

        void OnDestroy() { if (mesh != null) Destroy(mesh); }
    }
}
