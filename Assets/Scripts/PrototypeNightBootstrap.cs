using StaticVoid;
using UnityEngine;

namespace PrototypeNight
{
    // Starts Prototype Night on the Static Void engine: the scene's camera is the
    // first-person player, the world server streams the terrain around it, and
    // PrototypeNightEncounter adds the game's one-creature fight.
    public sealed class PrototypeNightBootstrap : MonoBehaviour
    {
        // The tile catalog the world server is built with (STATIC_VOID_CATALOG in
        // ci/build-server.sh): the engine's sample objects plus this game's own.
        public TextAsset tiles;

        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
        private static void EnsureBootstrap()
        {
            if (FindObjectOfType<PrototypeNightBootstrap>() == null)
                new GameObject("Prototype Night").AddComponent<PrototypeNightBootstrap>();
        }

        private void Start()
        {
            if (tiles == null) tiles = Resources.Load<TextAsset>("PrototypeNightTiles");
            if (FindObjectOfType<StaticVoidFirstPerson>() == null)
            {
                var player = new GameObject("Main Camera", typeof(Camera), typeof(StaticVoidFirstPerson));
                player.tag = "MainCamera";
            }
            StaticVoidSessionMenu.Install(tiles, Vector3.right, PrototypeNightEncounter.Attach, Route());
            // This milestone's opt-in goals panel (G), from Resources/PlaytestGoals.json.
            PlaytestGoals.Install();
        }

        private static StaticVoidSessionMenu.BrowserRoute Route()
        {
#if STATIC_VOID_BROWSER && UNITY_WEBGL && !UNITY_EDITOR
            // One web build serves staging and production: the page's own host picks
            // the server, and its first DNS label names the database. The desktop
            // app's pages name their own server and database instead.
            var host = "prototype-night-staging.brooswit.nexus";
            if (System.Uri.TryCreate(Application.absoluteURL, System.UriKind.Absolute, out var page)
                && page.Scheme == "https" && !string.IsNullOrEmpty(page.Host))
                host = page.Host;
            return new StaticVoidSessionMenu.BrowserRoute(host, host.Split('.')[0], "/versions/{revision}/game/index.html");
#else
            return null;
#endif
        }
    }
}
