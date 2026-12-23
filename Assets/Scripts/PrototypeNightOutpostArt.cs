using System;
using System.Collections.Generic;
using StaticVoid;
using UnityEngine;

namespace PrototypeNight
{
    // Surface-mounted architecture from the actual streamed outpost blueprint.
    // No new cells, no changes to physics, jobs or the saved construction ledger.
    // Each ornament is anchored to its own standing block, and disappears on damage
    // that removes that block. A single rebuilt mesh per changed outpost.
    public sealed class PrototypeNightOutpostArt : MonoBehaviour
    {
        [Serializable] public sealed class Faction
        {
            public string town, roof, tile, light, trim, metal, cloth, mark;
            public string[] pattern;
            public int courses, across;
            public bool turned;
            public Color Ink(string value) => ColorUtility.TryParseHtmlString(value, out var c) ? c : Color.gray;
        }
        [Serializable] sealed class Catalog { public Faction[] factions; }
        sealed class View { public GameObject root; public Mesh mesh; }
        readonly Dictionary<TownBlocks.Work, View> views = new Dictionary<TownBlocks.Work, View>();
        readonly HashSet<TownBlocks.Work> dirty = new HashSet<TownBlocks.Work>();
        readonly HashSet<TownBlocks.Work> seen = new HashSet<TownBlocks.Work>();
        readonly List<TownBlocks.Work> gone = new List<TownBlocks.Work>();
        static Dictionary<string, Faction> factions;
        static Material material;
        StreamedWorld world;
        float next;

        public static void Install()
        {
            StaticVoidSessionMenu.SessionStarted -= Attach;
            StaticVoidSessionMenu.SessionStarted += Attach;
        }
        static void Attach(StaticVoidRoomSession session, StreamedWorld world)
        {
            if (world != null && world.GetComponent<PrototypeNightOutpostArt>() == null)
                world.gameObject.AddComponent<PrototypeNightOutpostArt>();
        }
        void OnEnable()
        {
            world = GetComponent<StreamedWorld>();
            if (world != null) world.BlockChanged += Changed;
        }
        void OnDisable()
        {
            if (world != null) world.BlockChanged -= Changed;
            foreach (var v in views.Values) Drop(v);
            views.Clear(); dirty.Clear(); seen.Clear(); gone.Clear();
        }
        static void Drop(View v)
        {
            if (v.mesh) Destroy(v.mesh);
            if (v.root) Destroy(v.root);
        }
        static bool Outpost(TownBlocks.Work w) => w.Index >= TownBlocks.Outside && w.Name == "outpost";
        void Changed(TownBlocks.Change c)
        {
            if (Outpost(c.Work) && c.Was != c.Now) dirty.Add(c.Work);
        }
        static void Load()
        {
            if (factions != null) return;
            factions = new Dictionary<string, Faction>();
            var json = Resources.Load<TextAsset>("PrototypeNightOutpostArt");
            if (json != null)
                foreach (var f in JsonUtility.FromJson<Catalog>(json.text).factions ?? Array.Empty<Faction>())
                    if (f.pattern != null && f.pattern.Length == 7) factions[f.town] = f;
            material = Resources.Load<Material>("PrototypeNightLandmarks");
        }
        void LateUpdate()
        {
            if (world == null || Time.unscaledTime < next) return;
            next = Time.unscaledTime + .25f;
            Load();
            if (material == null) return;
            seen.Clear(); gone.Clear();
            foreach (var w in world.Works)
            {
                if (!Outpost(w) || !factions.TryGetValue(w.Town, out var f)) continue;
                seen.Add(w);
                if (!views.TryGetValue(w, out var v))
                {
                    v = new View {root = new GameObject("Outpost surface " + w.Key)};
                    v.root.transform.SetParent(world.transform, false);
                    v.root.AddComponent<MeshFilter>();
                    v.root.AddComponent<MeshRenderer>().sharedMaterial = material;
                    views.Add(w, v);
                    dirty.Add(w);
                }
                if (!dirty.Remove(w)) continue;
                var mesh = Build(w, f);
                if (v.mesh) Destroy(v.mesh);
                v.mesh = mesh;
                v.root.GetComponent<MeshFilter>().sharedMesh = mesh;
            }
            foreach (var pair in views) if (!seen.Contains(pair.Key)) gone.Add(pair.Key);
            foreach (var w in gone) { Drop(views[w]); views.Remove(w); dirty.Remove(w); }
            dirty.RemoveWhere(w => !seen.Contains(w));
        }
        static bool IsFloor(int id) => id==702||id==732||id==832||id==862;
        static bool IsWall(int id) => id==700||id==701||id==706||id==730||id==731||id==736||id==830||id==831||id==836||id==860||id==861||id==866;
        // Floor slabs have their top at integer Y. Keep the artwork within a few
        // centimetres of the existing surface so no implied collision is false.
        public static Mesh Build(TownBlocks.Work w, Faction f)
        {
            var vertices = new List<Vector3>();
            var colours = new List<Color>();
            var triangles = new List<int>();
            void Quad(Vector3 a, Vector3 b, Vector3 c, Vector3 d, Color tint)
            {
                int n = vertices.Count;
                vertices.Add(a); vertices.Add(b); vertices.Add(c); vertices.Add(d);
                for (int i = 0; i < 4; i++) colours.Add(tint);
                triangles.Add(n); triangles.Add(n+1); triangles.Add(n+2);
                triangles.Add(n); triangles.Add(n+2); triangles.Add(n+3);
            }
            int roofY = int.MinValue;
            foreach (var b in w.Blocks) roofY = Math.Max(roofY, b.Y);
            var roofSlabs = new HashSet<(int,int)>();
            var occupied = new HashSet<(int,int,int)>();
            foreach (var b in w.Blocks) { if (b.Hits > 0) occupied.Add((b.X,b.Y,b.Z)); if (b.Y == roofY && IsFloor(b.Id)) roofSlabs.Add((b.X,b.Z)); }
            if (roofY == int.MinValue) return null;
            var baseRoof = f.Ink(f.roof); var tile = f.Ink(f.tile); var light = f.Ink(f.light);
            var trim = f.Ink(f.trim); var metal = f.Ink(f.metal); var cloth = f.Ink(f.cloth); var mark = f.Ink(f.mark);
            foreach (var b in w.Blocks)
            {
                if (b.Hits <= 0) continue;
                float wear = .55f + .45f * Mathf.Clamp01((float)b.Hits / Math.Max(1, b.Full));
                Color W(Color c) => new Color(c.r * wear, c.g * wear, c.b * wear, 1);
                bool floor = IsFloor(b.Id), wall = IsWall(b.Id);
                bool roofSlab = floor && b.Y == roofY;
                bool roofWall = wall && b.Y == roofY-1 && !roofSlabs.Contains((b.X,b.Z));
                if (roofSlab || roofWall)
                {
                    void Top(float x0, float z0, float x1, float z1, float lift, Color ink)
                    {
                        float y = roofY + lift;
                        Quad(new Vector3(b.X+x0,y,b.Z+z0),new Vector3(b.X+x1,y,b.Z+z0),
                            new Vector3(b.X+x1,y,b.Z+z1),new Vector3(b.X+x0,y,b.Z+z1), W(ink));
                    }
                    Top(-.497f,-.497f,.497f,.497f,.007f,baseRoof);
                    // The courses follow a staggered seeded (position-derived)
                    // rhythm. Distinct palettes and the same construction surface.
                    int rows = Mathf.Clamp(f.courses,2,4), across = Mathf.Clamp(f.across,2,3);
                    float rowHeight = 1f/rows, tileWidth = 1f/across;
                    for (int row = 0; row < rows; row++)
                    {
                        float z0 = -.48f + row*rowHeight, z1 = z0+rowHeight-.025f;
                        bool shifted = ((b.Z+row)&1)!=0;
                        for (int col = 0; col < across+(shifted?1:0); col++)
                        {
                            float x0 = Mathf.Max(-.48f,-.49f+col*tileWidth-(shifted?tileWidth/2:0));
                            float x1 = Mathf.Min(.48f,-.49f+(col+1)*tileWidth-.02f-(shifted?tileWidth/2:0));
                            if (x1<=x0) continue;
                            Color shade = ((b.X*7+b.Z*3+row*5+col)&3)==0 ? light : tile;
                            if (f.turned) Top(z0,x0,z1,x1,.011f,shade);
                            else Top(x0,z0,x1,z1,.011f,shade);
                        }
                    }
                    if (b.X == w.MinX || b.X == w.MaxX) Top(b.X == w.MinX ? -.49f : .43f,-.49f,b.X == w.MinX ? -.43f : .49f,.49f,.018f,metal);
                    if (b.Z == w.MinZ || b.Z == w.MaxZ) Top(-.43f,b.Z == w.MinZ ? -.49f : .43f,.43f,b.Z == w.MinZ ? -.43f : .49f,.018f,metal);
                    if (roofSlab) continue;
                }
                // Stamped delivery crates identify a storehouse even from inside.
                // Only exposed lids; a stacked crate or roof over it hides the mark.
                if (b.Id==711 && !occupied.Contains((b.X,b.Y+1,b.Z)))
                {
                    void Lid(float x0,float z0,float x1,float z1,float h,Color c)
                    {
                        float y=b.Y+1+h;
                        Quad(new Vector3(b.X+x0,y,b.Z+z0),new Vector3(b.X+x1,y,b.Z+z0),new Vector3(b.X+x1,y,b.Z+z1),new Vector3(b.X+x0,y,b.Z+z1),W(c));
                    }
                    Lid(-.25f,-.25f,.25f,.25f,.008f,trim);
                    Lid(-.20f,-.20f,.20f,.20f,.012f,cloth);
                    const float step=.045f;
                    for (int y=0;y<7;y++) for (int x=0;x<7;x++)
                        if (f.pattern[y].Length==7 && f.pattern[y][x]=='x')
                        { float u=-3.5f*step+x*step, v=3.5f*step-(y+1)*step; Lid(u,v,u+step,v+step,.017f,mark); }
                }
                // The top row of solid facade cubes supports a hard-wearing lintel
                // and a distinctive enamel heraldic sign on each side. No sign over
                // an open cell or absent block; the doorway is not narrowed.
                if (b.Y < roofY-4 || b.Y >= roofY) continue;
                if (!wall) continue;
                void Side(int dx, int dz, int along)
                {
                    Vector3 normal = new Vector3(dx,0,dz), right = new Vector3(dz,0,-dx);
                    Vector3 origin = new Vector3(b.X,b.Y,b.Z) + normal*.5f;
                    void Rect(float u0,float v0,float u1,float v1,float lift,Color c)
                    {
                        Vector3 At(float u,float v) => origin+right*u+Vector3.up*v+normal*lift;
                        Quad(At(u0,v0),At(u1,v0),At(u1,v1),At(u0,v1),W(c));
                    }
                    // A stone plinth and timber framing give the flat shell a
                    // readable construction logic from the ground, too.
                    if (b.Y != roofY-1)
                    {
                        bool pillar = b.Id==706||b.Id==736||b.Id==836||b.Id==866;
                        if (pillar)
                        {
                            Rect(-.40f,.035f,.40f,.965f,.006f,trim);
                            Rect(-.34f,.10f,-.27f,.90f,.012f,metal);
                            Rect(.27f,.10f,.34f,.90f,.012f,metal);
                            Rect(-.40f,.07f,.40f,.13f,.016f,metal);
                            Rect(-.40f,.87f,.40f,.93f,.016f,metal);
                        }
                        else if (b.Y == roofY-4)
                        {
                            Rect(-.49f,.035f,.49f,.11f,.006f,trim);
                            Rect(-.49f,.11f,.49f,.15f,.012f,metal);
                        }
                        else
                        {
                            Rect(-.49f,.94f,.49f,.985f,.006f,trim);
                            Rect(-.49f,.02f,.49f,.055f,.006f,trim);
                        }
                        return;
                    }
                    Rect(-.49f,.80f,.49f,.985f,.006f,trim);
                    Rect(-.49f,.90f,.49f,.955f,.012f,metal);
                    Rect(-.47f,.805f,-.43f,.89f,.016f,metal);
                    Rect(.43f,.805f,.47f,.89f,.016f,metal);
                    if (along != 2 && along != 9) return;
                    Rect(-.37f,.02f,.37f,.80f,.009f,trim);
                    Rect(-.32f,.065f,.32f,.755f,.014f,metal);
                    Rect(-.28f,.10f,.28f,.72f,.019f,cloth);
                    const float pixel=.071f;
                    for (int y=0;y<7;y++) for (int x=0;x<7;x++)
                        if (f.pattern[y].Length==7 && f.pattern[y][x]=='x')
                        {
                            float u=-3.5f*pixel+x*pixel, v=.66f-(y+1)*pixel;
                            Rect(u,v,u+pixel,v+pixel,.024f,mark);
                        }
                }
                if (b.X==w.MinX) Side(-1,0,b.Z-w.MinZ);
                if (b.X==w.MaxX) Side(1,0,w.MaxZ-b.Z);
                if (b.Z==w.MinZ) Side(0,-1,w.MaxX-b.X);
                if (b.Z==w.MaxZ) Side(0,1,b.X-w.MinX);
            }
            if (vertices.Count==0) return null;
            var result = new Mesh { name="Outpost surface art", vertices=vertices.ToArray(), colors=colours.ToArray(), triangles=triangles.ToArray() };
            result.RecalculateBounds();
            return result;
        }
    }
}
