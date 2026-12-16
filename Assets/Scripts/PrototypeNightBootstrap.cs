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

        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
        private static void EnsureBootstrap()
        {
            if (FindObjectOfType<PrototypeNightBootstrap>() == null)
                new GameObject("Prototype Night").AddComponent<PrototypeNightBootstrap>();
        }

        private void Start()
        {
            var scene = StaticVoidDungeonPreview.EnsurePlayableScene(seed, width, height, roomCount, tileSize);
            Debug.Log($"Prototype Night startup: floors={scene.preview.FloorMeshCount} camera={scene.camera.name} enabled={scene.camera.enabled}");
#if STATIC_VOID_DESKTOP_LAN && UNITY_WEBGL && !UNITY_EDITOR
            PrivateSessionMenu.Install((uint)seed, tileSize, Vector3.right,
                room => room.gameObject.AddComponent<KnightEncounter>().Bind(room, tileSize));
#elif STATIC_VOID_DESKTOP_SOLO && UNITY_WEBGL && !UNITY_EDITOR
            BrowserSessionMenu.InstallSolo((uint)seed, tileSize, Vector3.right,
                room => room.gameObject.AddComponent<KnightEncounter>().Bind(room, tileSize));
#elif STATIC_VOID_BROWSER && UNITY_WEBGL && !UNITY_EDITOR
            BrowserSessionMenu.Install("prototype-night-staging.brooswit.nexus", "prototype-night-staging",
                (uint)seed, tileSize, Vector3.right, "/versions/{revision}/game/index.html",
                room => room.gameObject.AddComponent<KnightEncounter>().Bind(room, tileSize));
#endif
        }
    }
}
