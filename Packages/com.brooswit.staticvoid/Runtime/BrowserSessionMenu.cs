#if STATIC_VOID_BROWSER && UNITY_WEBGL && !UNITY_EDITOR
using UnityEngine;

namespace StaticVoid
{
    // The two explicit links on the browser landing page select the action.
    public sealed class BrowserSessionMenu : MonoBehaviour
    {
        StaticVoidFirstPerson player;
        StaticVoidRoomSession session;
        string status = "Connecting…";
        bool closed;
        System.Action<StaticVoidRoomSession> onSession;
        float deadline;

        private static uint expectedSeed;
        private static float cellSize;
        private static Vector3 initialFacing;
        public static void Install(string host, string database, uint seed, float tileSize,
                                   Vector3 facing, string pageTemplate, System.Action<StaticVoidRoomSession> bind = null)
        {
            BrowserSessionAddress.Authority = host;
            BrowserSessionAddress.Database = database;
            BrowserSessionAddress.PageTemplate = pageTemplate;
            expectedSeed = seed;
            cellSize = tileSize;
            initialFacing = facing;
            if (BrowserSessionAddress.Requested(Application.absoluteURL))
                new GameObject("StaticVoidBrowser").AddComponent<BrowserSessionMenu>().onSession = bind;
        }

        void Start()
        {
            player = FindObjectOfType<StaticVoidFirstPerson>();
            if (player != null) player.enabled = false;
            var uri = BrowserSessionAddress.Endpoint(Application.absoluteURL);
            if (uri == null || player == null) { Fail(); return; }
            session = gameObject.AddComponent<StaticVoidRoomSession>();
            player.session = session;
            player.transform.rotation = Quaternion.LookRotation(initialFacing);
            session.databaseName = BrowserSessionAddress.Database;
            session.databaseUri = uri;
            var view = gameObject.AddComponent<StaticVoidReplicatedMovement>();
            view.enabled = false;
            view.tileSize = cellSize;
            view.session = session;
            view.localPlayer = player.transform;
            view.enabled = true;
            session.ConnectionFailed += error => Fail(error == "Room intent rejected");
            session.StateChanged += snapshot => {
                if (closed) return;
                foreach (var row in snapshot.players ?? System.Array.Empty<StaticVoidPlayerState>())
                    if (row.roomId == session.roomId && row.identity == session.Identity && !string.IsNullOrEmpty(row.identity))
                    {
                        if (snapshot.seed != expectedSeed) { Fail(); return; }
                        player.enabled = true;
                        deadline = 0;
                        status = "";
                        return;
                    }
                // Clear input while the transport performs its one bounded retry.
                // Calling Disconnect here would cancel the in-memory identity.
                if (player.enabled) {
                    player.enabled = false;
                    status = "Reconnecting…";
                    deadline = Time.realtimeSinceStartup + 15;
                }
            };
            deadline = Time.realtimeSinceStartup + 15;
            onSession?.Invoke(session);
            session.Connect();
        }

        void Update()
        {
            if (!closed && deadline > 0 && Time.realtimeSinceStartup >= deadline) Fail();
        }

        void Fail(bool rejected = false)
        {
            if (closed) return;
            closed = true;
            if (player != null) player.enabled = false;
            status = rejected ? (Application.absoluteURL.EndsWith("=host") ?
                "Session already active. Choose Join." : "No active session. Choose Host.") :
                "Online unavailable. Return to the menu and try again.";
            if (session != null) session.Disconnect();
        }

        void OnGUI()
        {
            if (status != "") GUI.Box(new Rect(12, 12, 490, 44), status);
        }
    }
}
#endif
