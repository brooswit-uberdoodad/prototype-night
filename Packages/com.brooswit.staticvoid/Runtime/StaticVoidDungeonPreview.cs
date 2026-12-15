using UnityEngine;

namespace StaticVoid
{
    public sealed class StaticVoidDungeonPreview : MonoBehaviour
    {
        [Min(0)] public int seed = 12345;
        [Min(3)] public int width = 24;
        [Min(3)] public int height = 24;
        [Min(1)] public int roomCount = 6;
        public float tileSize = 2f;
        public float wallHeight = 3f;
        public float wallThickness = .2f;
        public bool buildRuntime = true;
        public bool placeMainCameraAtSafeSpawn = true;
        public Vector3 SafeSpawnWorld { get; private set; }
        public Vector3 SafeLookDirection { get; private set; }
        public int FloorMeshCount { get; private set; }

        private GameObject runtimeRoot;
        private string builtSignature;
        private static bool startupLogged;
        private Material floorMaterial;
        private Material wallMaterial;

        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
        private static void EnsurePlayableScene()
        {
            var previews = FindObjectsOfType<StaticVoidDungeonPreview>();
            var preview = previews.Length > 0 ? previews[0] : null;
            for (var i = 1; i < previews.Length; i++) previews[i].enabled = false;
            if (preview == null)
            {
                var root = new GameObject("Static Void Runtime");
                preview = root.AddComponent<StaticVoidDungeonPreview>();
                preview.buildRuntime = false;
            }
            preview.BuildRuntime();
            var camera = EnsureSingleCamera();
            preview.PlaceCamera(camera);
            if (!HasSceneBootstrap()) LogStartup(preview);
        }

        private static Camera EnsureSingleCamera()
        {
            var cameras = FindObjectsOfType<Camera>();
            Camera selected = null;
            for (var i = 0; i < cameras.Length; i++)
                if (cameras[i].CompareTag("MainCamera")) { selected = cameras[i]; break; }
            if (selected == null && cameras.Length > 0) selected = cameras[0];
            if (selected == null)
            {
                var cameraObject = new GameObject("Main Camera");
                selected = cameraObject.AddComponent<Camera>();
            }
            for (var i = 0; i < cameras.Length; i++) cameras[i].enabled = cameras[i] == selected;
            selected.gameObject.SetActive(true);
            selected.enabled = true;
            selected.gameObject.name = "Main Camera";
            selected.tag = "MainCamera";
            selected.clearFlags = CameraClearFlags.SolidColor;
            selected.backgroundColor = new Color(.025f, .035f, .06f, 1f);
            selected.rect = new Rect(0f, 0f, 1f, 1f);
            selected.cullingMask = ~0;
            selected.targetDisplay = 0;
            selected.nearClipPlane = .03f;
            selected.farClipPlane = 500f;
            selected.fieldOfView = 70f;
            return selected;
        }

        private static bool HasSceneBootstrap()
        {
            foreach (var behaviour in FindObjectsOfType<MonoBehaviour>())
                if (behaviour.GetType().Name == "PrototypeNightBootstrap") return true;
            return false;
        }

        public static void LogStartup(StaticVoidDungeonPreview preview)
        {
            if (startupLogged) return;
            startupLogged = true;
            var camera = EnsureSingleCamera();
            Debug.Log($"Prototype Night startup: floors={preview.FloorMeshCount} camera={camera.name} enabled={camera.enabled}");
        }

        private void Start()
        {
            if (buildRuntime) BuildRuntime();
        }

        public void BuildRuntime()
        {
            var signature = $"{seed}:{width}:{height}:{roomCount}:{tileSize}:{wallHeight}:{wallThickness}";
            if (runtimeRoot != null && signature == builtSignature) return;
            if (runtimeRoot != null) Destroy(runtimeRoot);
            var layout = SeededDungeonGenerator.Generate(seed, width, height, roomCount);
            runtimeRoot = new GameObject("Static Void Dungeon");
            runtimeRoot.transform.SetParent(transform, false);
            builtSignature = signature;
            FloorMeshCount = 0;
            floorMaterial = Resources.Load<Material>("StaticVoidFloor");
            wallMaterial = Resources.Load<Material>("StaticVoidWall");
            var spawnFound = SeededDungeonGenerator.TryFindSafeSpawn(layout, out var spawnX, out var spawnY);
            if (spawnFound)
            {
                var spawnCenter = new Vector3(spawnX * tileSize, 0, spawnY * tileSize);
                SafeSpawnWorld = transform.position + spawnCenter + Vector3.up * 1.6f;
                SafeLookDirection = FindLookDirection(layout, spawnX, spawnY);
            }
            for (var y = 0; y < layout.Height; y++)
                for (var x = 0; x < layout.Width; x++)
                {
                    if (!layout.IsWalkable(x, y)) continue;
                    var center = new Vector3(x * tileSize, 0, y * tileSize);
                    CreateBlock("Floor", center + Vector3.down * .1f, new Vector3(tileSize, .2f, tileSize), true);
                    if (!layout.IsWalkable(x - 1, y)) CreateBlock("Wall", center + Vector3.left * tileSize / 2f + Vector3.up * (wallHeight / 2f), new Vector3(wallThickness, wallHeight, tileSize + wallThickness), false);
                    if (!layout.IsWalkable(x + 1, y)) CreateBlock("Wall", center + Vector3.right * tileSize / 2f + Vector3.up * (wallHeight / 2f), new Vector3(wallThickness, wallHeight, tileSize + wallThickness), false);
                    if (!layout.IsWalkable(x, y - 1)) CreateBlock("Wall", center + Vector3.back * tileSize / 2f + Vector3.up * (wallHeight / 2f), new Vector3(tileSize + wallThickness, wallHeight, wallThickness), false);
                    if (!layout.IsWalkable(x, y + 1)) CreateBlock("Wall", center + Vector3.forward * tileSize / 2f + Vector3.up * (wallHeight / 2f), new Vector3(tileSize + wallThickness, wallHeight, wallThickness), false);
                }
            EnsureLighting();
            if (placeMainCameraAtSafeSpawn && spawnFound) PlaceCamera(Camera.main ?? FindObjectOfType<Camera>());
        }

        private Vector3 FindLookDirection(DungeonLayout layout, int x, int y)
        {
            foreach (var direction in new[] { Vector2Int.right, Vector2Int.up, Vector2Int.left, Vector2Int.down })
                if (layout.IsWalkable(x + direction.x, y + direction.y))
                    return new Vector3(direction.x, 0, direction.y).normalized;
            return Vector3.forward;
        }

        public void PlaceCamera(Camera camera)
        {
            if (camera == null || SafeLookDirection == Vector3.zero) return;
            camera.transform.SetPositionAndRotation(SafeSpawnWorld, Quaternion.LookRotation(SafeLookDirection, Vector3.up));
        }

        private void CreateBlock(string name, Vector3 localPosition, Vector3 localScale, bool floor)
        {
            var block = GameObject.CreatePrimitive(PrimitiveType.Cube);
            block.name = name;
            block.transform.SetParent(runtimeRoot.transform, false);
            block.transform.localPosition = localPosition;
            block.transform.localScale = localScale;
            var renderer = block.GetComponent<MeshRenderer>();
            if (renderer != null)
            {
                var material = floor ? floorMaterial : wallMaterial;
                if (material != null) renderer.sharedMaterial = material;
                else Debug.LogError("Static Void flat-color material is missing from Resources.");
            }
            if (floor) FloorMeshCount++;
        }

        private void EnsureLighting()
        {
            if (FindObjectOfType<Light>() != null) return;
            var lightObject = new GameObject("Static Void Key Light");
            lightObject.transform.SetParent(runtimeRoot.transform, false);
            lightObject.transform.rotation = Quaternion.Euler(50f, -30f, 0f);
            var light = lightObject.AddComponent<Light>();
            light.type = LightType.Directional;
            light.intensity = 1.1f;
            RenderSettings.ambientLight = new Color(.18f, .2f, .28f);
        }

        private void OnDrawGizmos()
        {
            var layout = SeededDungeonGenerator.Generate(seed, width, height, roomCount);
            Gizmos.color = new Color(0.2f, 0.8f, 1f, 0.35f);
            for (var y = 0; y < layout.Height; y++)
                for (var x = 0; x < layout.Width; x++)
                    if (layout.IsWalkable(x, y))
                        Gizmos.DrawCube(transform.position + new Vector3(x * tileSize, 0, y * tileSize), new Vector3(tileSize * .9f, .2f, tileSize * .9f));
        }
    }
}
