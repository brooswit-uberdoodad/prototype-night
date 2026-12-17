using StaticVoid;
using UnityEngine;

namespace PrototypeNight
{
    public sealed class PrototypeNightBootstrap : MonoBehaviour
    {
        [Min(0)] public int seed = 20261214;
        [Min(3)] public int width = 24;
        [Min(3)] public int height = 24;
        [Min(1)] public int roomCount = 6;
        public float tileSize = 2f;

#if PROTOTYPE_NIGHT_SPLIT_GALLERY
#if !STATIC_VOID_DESKTOP_LAN || STATIC_VOID_DESKTOP_SOLO || STATIC_VOID_BROWSER
#error Split Gallery is a private LAN layout only
#endif
        // The hosted builder reads this same game-owned seed. Never select it
        // from a player request, saved room, or server snapshot.
        private const int SplitGallerySeed = 20262426;
#endif

        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
        private static void EnsureBootstrap()
        {
            if (FindObjectOfType<PrototypeNightBootstrap>() == null)
                new GameObject("Prototype Night").AddComponent<PrototypeNightBootstrap>();
        }

#if PROTOTYPE_NIGHT_BUILD_LABEL
        private void OnGUI()
        {
            // Read the player's compiled version, never a URL or a launcher label.
            var text = new GUIContent(Application.version);
            var size = GUI.skin.box.CalcSize(text);
            GUI.Box(new Rect(8, Screen.height - size.y - 8, size.x, size.y), text);
        }
#endif

        private void Start()
        {
#if PROTOTYPE_NIGHT_SPLIT_GALLERY
            if (seed != 20261214 || width != 24 || height != 24 || roomCount != 6 || tileSize != 2f)
                throw new System.InvalidOperationException("Split Gallery requires the reviewed base scene.");
            seed = SplitGallerySeed;
#endif
            var scene = StaticVoidDungeonPreview.EnsurePlayableScene(seed, width, height, roomCount, tileSize);
            Debug.Log($"Prototype Night startup: floors={scene.preview.FloorMeshCount} camera={scene.camera.name} enabled={scene.camera.enabled}");
            StaticVoidSessionMenu.BrowserRoute online = null;
#if STATIC_VOID_BROWSER && UNITY_WEBGL && !UNITY_EDITOR
            online = new StaticVoidSessionMenu.BrowserRoute("prototype-night-staging.brooswit.nexus",
                "prototype-night-staging", "/versions/{revision}/game/index.html");
#endif
            StaticVoidSessionMenu.Install((uint)seed, tileSize, Vector3.right, room =>
            {
                var encounter = room.gameObject.AddComponent<KnightEncounter>();
                encounter.Bind(room, tileSize);
#if PROTOTYPE_NIGHT_ENCOUNTER_LOOP && (STATIC_VOID_DESKTOP_LAN || STATIC_VOID_BROWSER) && !STATIC_VOID_DESKTOP_SOLO
                encounter.Track(SeededDungeonGenerator.Generate(seed, width, height, roomCount), scene.camera.transform);
#endif
            }, online);
        }
    }
}
