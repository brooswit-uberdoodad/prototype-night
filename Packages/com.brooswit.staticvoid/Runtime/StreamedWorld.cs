using System;
using System.Collections.Generic;
using UnityEngine;

namespace StaticVoid
{
    [Serializable] public sealed class WorldTile { public int id, x, z, turns; }
    [Serializable] public sealed class TileBox
    {
        public float width, depth, height, @base;
        public int rgb;
    }
    [Serializable] public sealed class TileDefinition
    {
        public int id, halfX, halfZ;
        public float solidHeight;
        public TileBox[] boxes;
    }
    [Serializable] public sealed class WorldCatalog
    {
        public int format;
        public TileDefinition[] definitions;
    }
    [Serializable] public sealed class ChunkData
    {
        public int format, cx, cz;
        public string roomId;
        public float[] heights;
        public string catalog;
        public WorldTile[] tiles;
    }

    // Receive only complete SDK frames; the server chooses all vertices,
    // placements, rotations and occupied dungeon tiles. No seed on this client.
    public sealed class StreamedWorld : MonoBehaviour
    {
        [Serializable] sealed class Frame
        {
            public string roomId;
            public int x, z;
            public ChunkData[] chunks;
        }

        public const int Size = 32;
        public Material surface;
        public event Action<ChunkData,Transform,IReadOnlyDictionary<int,TileDefinition>> Placed;
        private readonly Dictionary<int,TileDefinition> definitions = new Dictionary<int,TileDefinition>();
        private string catalogHash;

        public void Configure(TextAsset source)
        {
            if (catalogHash != null) throw new InvalidOperationException("Catalog already bound.");
            var data = JsonUtility.FromJson<WorldCatalog>(source.text);
            if (data.format != 2) throw new ArgumentException("Unknown world catalog version.");
            foreach (var item in data.definitions) definitions.Add(item.id,item);
            using (var sha = System.Security.Cryptography.SHA256.Create())
                catalogHash = BitConverter.ToString(sha.ComputeHash(source.bytes)).Replace("-", "").ToLowerInvariant();
        }
        public event Action<int,int> Positioned;
        readonly Dictionary<Vector2Int,MeshFilter> cache = new Dictionary<Vector2Int,MeshFilter>();
        string room;

        public void ApplyWindow(string json)
        {
            Frame frame;
            try { frame = JsonUtility.FromJson<Frame>(json); }
            catch (ArgumentException) { ClearWorld(""); return; }
            if (frame == null || string.IsNullOrEmpty(frame.roomId) || frame.chunks?.Length != 9 ||
                (room != null && room != frame.roomId)) { ClearWorld(""); return; }
            var keys = new HashSet<Vector2Int>();
            foreach (var chunk in frame.chunks)
            {
                if (chunk == null || chunk.format != 2 || chunk.roomId != frame.roomId ||
                    catalogHash == null || chunk.catalog != catalogHash ||
                    chunk.heights?.Length != (Size+1)*(Size+1) || chunk.tiles == null ||
                    chunk.tiles.Length > Size*Size || !keys.Add(new Vector2Int(chunk.cx,chunk.cz)))
                { ClearWorld(""); return; }
                foreach (var p in chunk.tiles)
                    if (p == null || !definitions.ContainsKey(p.id) || p.turns < 0 || p.turns > 3 ||
                        (uint)(p.x - chunk.cx*Size) >= Size || (uint)(p.z - chunk.cz*Size) >= Size)
                    { ClearWorld(""); return; }
            }
            room = frame.roomId;
            foreach (var key in new List<Vector2Int>(cache.Keys))
                if (!keys.Contains(key)) Retire(key);
            foreach (var chunk in frame.chunks)
            {
                var key = new Vector2Int(chunk.cx,chunk.cz);
                if (cache.ContainsKey(key)) continue;
                var tile = new GameObject("World " + key);
                tile.transform.SetParent(transform,false);
                tile.transform.localPosition = new Vector3(chunk.cx*Size,0,chunk.cz*Size);
                var filter = tile.AddComponent<MeshFilter>();
                filter.sharedMesh = Surface(chunk.heights);
                tile.AddComponent<MeshCollider>().sharedMesh = filter.sharedMesh;
                tile.AddComponent<MeshRenderer>().sharedMaterial = surface;
                foreach (var p in chunk.tiles)
                {
                    var d = definitions[p.id];
                    if (d.solidHeight <= 0) continue;
                    int x = p.x - chunk.cx*Size, z = p.z - chunk.cz*Size;
                    var y = chunk.heights[z*(Size+1)+x];
                    var box = tile.AddComponent<BoxCollider>();
                    box.center = new Vector3(x, y+(d.solidHeight-1)*.5f, z);
                    bool turn = (p.turns & 1) != 0;
                    box.size = new Vector3(2*(turn?d.halfZ:d.halfX)+1, d.solidHeight+1, 2*(turn?d.halfX:d.halfZ)+1);
                }
                cache.Add(key,filter);
                Placed?.Invoke(chunk,tile.transform,definitions);
            }
            Positioned?.Invoke(frame.x,frame.z);
        }

        static Mesh Surface(float[] heights)
        {
            var points = new Vector3[heights.Length];
            var colors = new Color[points.Length];
            var triangles = new int[Size*Size*6];
            int n=0;
            for (int z=0; z<=Size; z++)
            for (int x=0; x<=Size; x++)
            {
                int i=z*(Size+1)+x;
                points[i] = new Vector3(x,heights[i],z);
                colors[i] = Color.Lerp(new Color(.11f,.32f,.41f),new Color(.53f,.72f,.49f),.48f+heights[i]*.15f);
                if (x==Size || z==Size) continue;
                int next=i+Size+1;
                triangles[n++]=i; triangles[n++]=next; triangles[n++]=next+1;
                triangles[n++]=i; triangles[n++]=next+1; triangles[n++]=i+1;
            }
            var mesh = new Mesh { vertices=points, colors=colors, triangles=triangles };
            mesh.RecalculateNormals();
            return mesh;
        }

        void Retire(Vector2Int key)
        {
            var filter = cache[key];
            cache.Remove(key);
            if (!filter) return;
            filter.gameObject.SetActive(false);
            Destroy(filter.sharedMesh);
            Destroy(filter.gameObject);
        }

        public void ClearWorld(string unused)
        {
            foreach (var key in new List<Vector2Int>(cache.Keys)) Retire(key);
            room = null;
        }

        void OnDisable() { ClearWorld(""); }
    }
}
