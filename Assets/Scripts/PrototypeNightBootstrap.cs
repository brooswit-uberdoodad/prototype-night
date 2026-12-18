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
#if STATIC_VOID_BROWSER && UNITY_WEBGL && !UNITY_EDITOR
            // One web build serves staging and production: the page's own host picks
            // the server, and its first DNS label names the database.
            var host = "prototype-night-staging.brooswit.nexus";
            if (System.Uri.TryCreate(Application.absoluteURL, System.UriKind.Absolute, out var page)
                && page.Scheme == "https" && !string.IsNullOrEmpty(page.Host))
                host = page.Host;
            BrowserSessionMenu.Install(host, host.Split('.')[0],
                (uint)seed, tileSize, Vector3.right, "/versions/{revision}/game/index.html");
#endif
        }
    }
}
