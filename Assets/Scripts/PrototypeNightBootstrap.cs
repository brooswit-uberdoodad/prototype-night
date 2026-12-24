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
            var player = FindObjectOfType<StaticVoidFirstPerson>();
            if (player == null)
            {
                var camera = new GameObject("Main Camera", typeof(Camera), typeof(StaticVoidFirstPerson));
                camera.tag = "MainCamera";
                player = camera.GetComponent<StaticVoidFirstPerson>();
            }
            gameObject.AddComponent<PrototypeNightDaylight>().Bind(player.GetComponent<Camera>());
            // Space jumps, C crouches (Left Ctrl too in the editor) and Shift sprints; attacking has its own input
            // (PrototypeNightControls), so neither ever triggers the other.
            player.jumpKey = PrototypeNightControls.Jump;
            player.crouchKey = PrototypeNightControls.Crouch;
            player.crouchKeyAlt = PrototypeNightControls.CrouchAlt;
            player.sprintKey = PrototypeNightControls.Sprint;
            player.sprintKeyAlt = PrototypeNightControls.SprintAlt;
            // Rigged voxel players, creature and first-person arms from
            // Resources/PrototypeNightCharacters.json (tools/characters/build.py),
            // drawn with the landmarks' vertex-colour material. Before the menu so
            // the first session gets them.
            StaticVoidCharacters.Install(Resources.Load<TextAsset>("PrototypeNightCharacters"),
                Resources.Load<Material>("PrototypeNightLandmarks"));
            // The lit ground (Resources/PrototypeNightGround.mat); without it the engine's flat floor.
            StaticVoidSessionMenu.Install(tiles, Vector3.right, PrototypeNightEncounter.Attach, Route(),
                Resources.Load<Material>("PrototypeNightGround"));
            // Far land and sea in worlds that have them (server/world.json,
            // terrain.profile): the engine's shaders in this game's light and dusk.
            StaticVoidSessionMenu.Distant(Resources.Load<Material>("PrototypeNightDistant"),
                Resources.Load<Material>("PrototypeNightSea"), Resources.Load<Material>("PrototypeNightDistantBuilt"));
            // The opt-in goals panel (G): the town list by default, or another
            // milestone's list (Combat) picked under the open panel.
            PrototypeNightGoalLists.Install();
            // Display only: the tile pieces the engine doesn't draw, and the compass strip
            // (with the rival towns, and the lodge while that goal is tracked).
            PrototypeNightLandmarks.Install();
            PrototypeNightCompass.Install();
            // A short notice near a rival town, and the Towns goal list's events.
            PrototypeNightTowns.Install();
            PrototypeNightOutpostArt.Install();
            // Click the game to capture the mouse; Esc or the goals panel releases it.
            PrototypeNightPointerLock.Install();
            // Ground items, the equipment screen (I) and weapon kits, from
            // Resources/PrototypeNightItems.json; the server's rules.ts says
            // which items exist and how they're held.
            StaticVoidInventory.Install(Resources.Load<TextAsset>("PrototypeNightItems"));
            // Its hint names the key that gathers what is in reach (PrototypeNightEncounter
            // reads the key). After Install, so that a session has its inventory by then.
            StaticVoidSessionMenu.SessionStarted += (session, world) =>
            {
                if (session != null && session.TryGetComponent<StaticVoidInventory>(out var inventory)) inventory.gather = PrototypeNightControls.Gather;
            };
            // Display only: swing trails, hit and wall effects, and a drawn
            // bow's string and nocked arrow (PrototypeNightCombatFeel).
            PrototypeNightCombatFeel.Install();
            // Swing and hit sounds for every character: the engine says when and
            // where, Resources/PrototypeNightCombatSounds.json which clips
            // (Resources/CombatSounds), how loud and how far.
            StaticVoidCombatSounds.Install(Resources.Load<TextAsset>("PrototypeNightCombatSounds"));
            // The sound of an item used, by everybody: which clips for which
            // items is Resources/PrototypeNightUseSounds.json's.
            StaticVoidUseSounds.Install(Resources.Load<TextAsset>("PrototypeNightUseSounds"));
            // And how every character moves: feet, takeoffs, landings, ledges
            // and climbing, from Resources/PrototypeNightMovementSounds.json
            // (Resources/MovementSounds).
            StaticVoidMovementSounds.Install(Resources.Load<TextAsset>("PrototypeNightMovementSounds"));
            // And what every character draws, stows, swaps, puts on, takes off
            // and moves, from Resources/PrototypeNightGearSounds.json.
            StaticVoidGearSounds.Install(Resources.Load<TextAsset>("PrototypeNightGearSounds"));
        }

        private static StaticVoidSessionMenu.BrowserRoute Route()
        {
#if STATIC_VOID_BROWSER && UNITY_WEBGL && !UNITY_EDITOR
            // One web build serves staging, production and the CI smoke: the page's
            // own host picks the server, and Resources/PrototypeNightRoutes.json
            // names that host's database (the database each deploy actually
            // publishes to, checked by ci/browser-routes.mjs). A host not listed
            // gets staging's route, which BrowserSessionAddress refuses because
            // it isn't the page's host. The desktop app's pages name their own
            // server and database instead. Only staging's route has the playtest
            // room (?online=playtest); elsewhere that address is refused.
            var routes = Routes();
            var route = routes[0];
            if (System.Uri.TryCreate(Application.absoluteURL, System.UriKind.Absolute, out var page) && page.Scheme == "https")
                foreach (var r in routes)
                    if (r.host == page.Host) route = r;
            return new StaticVoidSessionMenu.BrowserRoute(route.host, route.database, "/versions/{revision}/game/index.html", route.playtest);
#else
            return null;
#endif
        }

        [System.Serializable] private sealed class HostRoute { public string host, database; public bool playtest; }
        [System.Serializable] private sealed class RouteTable { public int format; public HostRoute[] routes; }

        // The first route is staging's, the fallback.
        private static HostRoute[] Routes()
        {
            var text = Resources.Load<TextAsset>("PrototypeNightRoutes");
            var table = text == null ? null : JsonUtility.FromJson<RouteTable>(text.text);
            if (table == null || table.format != 1 || table.routes == null || table.routes.Length == 0)
                throw new System.InvalidOperationException("Resources/PrototypeNightRoutes.json is missing or not format 1");
            foreach (var r in table.routes)
                if (string.IsNullOrEmpty(r.host) || string.IsNullOrEmpty(r.database))
                    throw new System.InvalidOperationException("Resources/PrototypeNightRoutes.json has an empty host or database");
            return table.routes;
        }
    }
}
