using System.Collections.Generic;
using StaticVoid;
using UnityEngine;

namespace PrototypeNight
{
    // Draws the pieces of every streamed tile (the keep's stone walls, camps, mines,
    // supplies) from the tile catalog's boxes. The engine already places their
    // colliders; until now nothing drew them, so the keep was invisible walls.
    // Display only: one mesh per chunk, made from the chunk the server sent, with
    // no colliders and no change to generation or movement.
    public sealed class PrototypeNightLandmarks : MonoBehaviour
    {
        static Material material, masonry, timber;
        static readonly Dictionary<int, ArtBox[]> Visuals = new Dictionary<int, ArtBox[]>();

        [System.Serializable] sealed class ArtBox
        {
            public float x, z, width, depth, height, @base;
            public int rgb;
        }
        [System.Serializable] sealed class PropArt
        {
            public int id;
            public ArtBox[] boxes;
        }
        [System.Serializable] sealed class PropArtCatalog { public PropArt[] props; }

        static void LoadArt()
        {
            if (Visuals.Count != 0) return;
            var asset = Resources.Load<TextAsset>("PrototypeNightPropArt");
            if (asset == null) return;
            foreach (var art in JsonUtility.FromJson<PropArtCatalog>(asset.text).props ?? System.Array.Empty<PropArt>())
                if (art.boxes != null) Visuals[art.id] = art.boxes;
        }

        // Match the server's quarter turns: (x,z) -> (-z,x).
        static Vector2 Turn(float x, float z, int turns)
        {
            switch (turns & 3)
            {
                case 1: return new Vector2(-z, x);
                case 2: return new Vector2(-x, -z);
                case 3: return new Vector2(z, -x);
                default: return new Vector2(x, z);
            }
        }

        public static void Install()
        {
            StaticVoidSessionMenu.SessionStarted -= Watch;
            StaticVoidSessionMenu.SessionStarted += Watch;
        }

        static void Watch(StaticVoidRoomSession session, StreamedWorld world)
        {
            if (world == null) return;
            if (material == null) material = Resources.Load<Material>("PrototypeNightLandmarks");
            if (material == null) return;
            LoadArt();
            if (masonry == null) masonry = Resources.Load<Material>("PrototypeNightMasonry");
            // The towns' blocks: the same stone, and boards and plaster beside it.
            if (timber == null && masonry != null)
            {
                timber = new Material(masonry) { name = "PrototypeNightTowns" };
                timber.SetFloat("_ByColour", 1);
            }
            if (timber != null) world.masonry = timber;
            world.Placed += Draw;
        }

        static void Draw(ChunkData chunk, Transform tile, IReadOnlyDictionary<int, TileDefinition> definitions)
        {
            // StreamedWorld has already added its cube renderer before Placed.
            // Only that renderer gets masonry; the terrain and character rigs
            // retain their own materials and all colliders remain untouched.
            var cubes = tile.Find("Cubes");
            if (cubes != null && masonry != null && cubes.TryGetComponent<MeshRenderer>(out var stone))
                stone.sharedMaterial = masonry;
            var mesh = Build(chunk, definitions);
            if (mesh == null) return;
            var child = new GameObject("Landmarks");
            child.transform.SetParent(tile, false);
            child.AddComponent<MeshFilter>().sharedMesh = mesh;
            child.AddComponent<MeshRenderer>().sharedMaterial = material;
            child.AddComponent<PrototypeNightLandmarks>().owned = mesh;
        }

        Mesh owned;
        void OnDestroy() { if (owned != null) Destroy(owned); }

        /// Every box of every tile in the chunk, in the chunk's local space, or null.
        public static Mesh Build(ChunkData chunk, IReadOnlyDictionary<int, TileDefinition> definitions)
        {
            const int size = StreamedWorld.Size;
            var points = new List<Vector3>();
            var tints = new List<Color>();
            var indices = new List<int>();
            foreach (var p in chunk.tiles ?? System.Array.Empty<WorldTile>())
            {
                if (!definitions.TryGetValue(p.id, out var d) || d.boxes == null) continue;
                int x = p.x - chunk.cx * size, z = p.z - chunk.cz * size;
                float y = chunk.heights[z * (size + 1) + x];
                bool turn = (p.turns & 1) != 0;
                if (Visuals.TryGetValue(p.id, out var painted))
                {
                    foreach (var box in painted)
                    {
                        var offset = Turn(box.x, box.z, p.turns);
                        var color = new Color32((byte)(box.rgb >> 16), (byte)(box.rgb >> 8), (byte)box.rgb, 255);
                        Box(points, tints, indices, new Vector3(x + offset.x, y + box.@base, z + offset.y),
                            turn ? box.depth : box.width, turn ? box.width : box.depth, box.height, color);
                    }
                    continue;
                }
                foreach (var box in d.boxes)
                {
                    var color = new Color32((byte)(box.rgb >> 16), (byte)(box.rgb >> 8), (byte)box.rgb, 255);
                    Box(points, tints, indices, new Vector3(x, y + box.@base, z),
                        turn ? box.depth : box.width, turn ? box.width : box.depth, box.height, color);
                }
            }
            if (points.Count == 0) return null;
            var mesh = new Mesh { name = "Landmarks" };
            if (points.Count > 65000) mesh.indexFormat = UnityEngine.Rendering.IndexFormat.UInt32;
            mesh.SetVertices(points);
            mesh.SetColors(tints);
            mesh.SetTriangles(indices, 0);
            mesh.RecalculateBounds();
            return mesh;
        }

        // A box standing on its base: the top lit fully, each side shaded by the
        // way it faces, so walls read as solid from any angle.
        static void Box(List<Vector3> points, List<Color> tints, List<int> indices,
            Vector3 at, float width, float depth, float height, Color color)
        {
            var dx = Vector3.right * (width / 2);
            var dz = Vector3.forward * (depth / 2);
            var top = at + Vector3.up * height;
            var down = Vector3.down * height;
            Vector3 a = top - dx - dz, b = top - dx + dz, c = top + dx + dz, d = top + dx - dz;
            Quad(points, tints, indices, a, b, c, d, color);                          // top
            Quad(points, tints, indices, a, a + down, b + down, b, color * .62f);     // west
            Quad(points, tints, indices, b, b + down, c + down, c, color * .78f);     // north
            Quad(points, tints, indices, c, c + down, d + down, d, color * .88f);     // east
            Quad(points, tints, indices, d, d + down, a + down, a, color * .55f);     // south
        }

        static void Quad(List<Vector3> points, List<Color> tints, List<int> indices,
            Vector3 a, Vector3 b, Vector3 c, Vector3 d, Color color)
        {
            color.a = 1;
            int i = points.Count;
            points.Add(a); points.Add(b); points.Add(c); points.Add(d);
            for (int v = 0; v < 4; v++) tints.Add(color);
            indices.Add(i); indices.Add(i + 1); indices.Add(i + 2);
            indices.Add(i); indices.Add(i + 2); indices.Add(i + 3);
        }
    }
}
