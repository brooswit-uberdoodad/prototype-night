using System.Reflection;
using StaticVoid;
using UnityEngine;
#if UNITY_WEBGL && !UNITY_EDITOR
using System.Runtime.InteropServices;
#endif

namespace PrototypeNight
{
    // Captures the mouse during play so looking around keeps going past the edge
    // of the page. Only a deliberate left click on the game while you're playing
    // captures it: not a click on the Goals button or panel, not while the panel is
    // open, and not before the server has let you in. Esc (the browser's own) and
    // the Goals panel (G or its button) release it, and so do the equipment
    // screen (I) and the trade screen (K), so the panel, its note fields and the page stay usable. It is never taken back by itself: after Esc, or
    // after closing the panel, click the game again.
    //
    // Mouse look stays the engine's (StaticVoidFirstPerson reads Mouse X/Y); while
    // the pointer is locked the browser reports relative movement, so the turn no
    // longer stops at the edge of the canvas. While the Goals panel is open, look is
    // held still so moving to its buttons and note fields doesn't turn the camera.
    //
    // The panel opens and closes three ways (G, its HUD button, Close). Rather than
    // mirror those, this reads the panel's own open flag every frame, before the
    // player's Update (execution order below), so all three stay in step.
    [DefaultExecutionOrder(-100)]
    public sealed class PrototypeNightPointerLock : MonoBehaviour
    {
        // The engine's Goals button while the panel is closed: Rect(Screen.width - 130, 10, 120, 26)
        // in PlaytestGoals.OnGUI. Checked here as well as the click being used, since
        // the order in which separate scripts' OnGUI see a click isn't guaranteed.
        const float GoalsButtonLeft = 130f, GoalsButtonBottom = 40f;
        // A request the browser didn't grant (no gesture, denied, page not focused)
        // is dropped after this, so the next click asks again.
        const float GrantWait = 3f;

        // PlaytestGoals keeps whether its panel is open private; read it rather than
        // guess from key presses. If a later engine renames it, the G key still releases.
        static readonly FieldInfo GoalsOpenField =
            typeof(PlaytestGoals).GetField("open", BindingFlags.Instance | BindingFlags.NonPublic);

        StaticVoidFirstPerson player;
        PlaytestGoals goals;
        bool wanted;  // asked for the lock and not released since
        bool held;    // the lock was seen held since it was asked for
        float askedAt;
        StaticVoidFirstPerson stilled;  // the player whose look is held while the panel is open
        float lookSpeed;                // its look speed before that

        static PrototypeNightPointerLock current;

        /// Whether the game has the pointer now: asked for by a click and seen
        /// held by the browser since, with neither the Goals panel, the
        /// equipment screen nor the trade screen open. False on the frame of the capturing click, and
        /// on the frame a panel opens (before Update releases the lock), so neither
        /// that click nor a click in a panel ever attacks (PrototypeNightControls.Attacks).
        public static bool Captured =>
            current != null && current.wanted && current.held && !current.GoalsOpen() && !current.InventoryOpen() && !current.TradingOpen();

        public static bool InPlay => current != null && current.Playing();
        public static bool PanelOpen => current != null && (current.GoalsOpen() || current.InventoryOpen() || current.TradingOpen());

        public static PrototypeNightPointerLock Install()
        {
            var existing = FindAnyObjectByType<PrototypeNightPointerLock>();
            if (existing != null) return existing;
            var go = new GameObject("Prototype Night Pointer Lock");
            DontDestroyOnLoad(go);
            return go.AddComponent<PrototypeNightPointerLock>();
        }

        void Awake()
        {
            current = this;
#if UNITY_WEBGL && !UNITY_EDITOR
            // Unity 6 keeps its cursor lock after the browser drops it (Esc, blur) and
            // takes it back on the next click anywhere. Unsticky follows the browser.
            WebGLInput.stickyCursorLock = false;
#endif
        }

        void Update()
        {
            HoldLookWhileGoalsOpen();
            if (!wanted) return;
            if (Locked()) held = true;
            // Held, then gone: Esc, the page losing focus, or the browser ended it. Stay free.
            else if (held || Time.realtimeSinceStartup - askedAt > GrantWait) { Release(); return; }
            if (!Playing() || GoalsOpen() || InventoryOpen() || TradingOpen() || Input.GetKeyDown(KeyCode.Escape) || Input.GetKeyDown(KeyCode.G))
                Release();
        }

        void OnGUI()
        {
            // Behind the engine's panel and buttons, so a click they take arrives here as used.
            GUI.depth = 100;
            var e = Event.current;
            if (e.type != EventType.MouseDown || e.button != 0 || wanted) return;
            if (GUIUtility.hotControl != 0 || !Playing() || GoalsOpen() || InventoryOpen() || TradingOpen()) return;
            if (e.mousePosition.x >= Screen.width - GoalsButtonLeft && e.mousePosition.y <= GoalsButtonBottom) return;
            Capture();
        }

        // The page losing focus ends the browser's lock; Update would also see it gone.
        void OnApplicationFocus(bool focused)
        {
            if (!focused && wanted) Release();
        }

        void OnDisable()
        {
            if (wanted) Release();
            Unhold();
        }

        void HoldLookWhileGoalsOpen()
        {
            bool open = GoalsOpen();
            if (open && stilled == null && Playing())
            {
                stilled = player;
                lookSpeed = player.lookSpeed;
                player.lookSpeed = 0f;
            }
            else if (!open) Unhold();
        }

        void Unhold()
        {
            if (stilled != null) stilled.lookSpeed = lookSpeed;
            stilled = null;
        }

        // Playing: the engine enables the first-person player once the server admits
        // you, and disables it while reconnecting or after the session fails.
        bool Playing()
        {
            if (player == null) player = FindAnyObjectByType<StaticVoidFirstPerson>();
            return player != null && player.isActiveAndEnabled;
        }

        bool GoalsOpen()
        {
            if (goals == null) goals = FindAnyObjectByType<PlaytestGoals>();
            return goals != null && goals.isActiveAndEnabled && GoalsOpenField != null &&
                   (bool)GoalsOpenField.GetValue(goals);
        }

        // The equipment screen (StaticVoidInventory) needs the pointer while open;
        // it holds mouse look itself.
        StaticVoidInventory inventory;
        bool InventoryOpen()
        {
            if (inventory == null) inventory = FindAnyObjectByType<StaticVoidInventory>();
            return inventory != null && inventory.isActiveAndEnabled && inventory.IsOpen;
        }

        // So does the trade screen (StaticVoidTrading), which stands beside the inventory
        // where the game has traders.
        StaticVoidTrading trading;
        bool TradingOpen()
        {
            if (trading == null && (inventory == null || !inventory.TryGetComponent(out trading))) return false;
            return trading.isActiveAndEnabled && trading.IsOpen;
        }

        void Capture()
        {
            wanted = true;
            held = false;
            askedAt = Time.realtimeSinceStartup;
            // Unity's own lock puts its mouse input in relative mode; the direct request
            // makes sure the browser sees it inside this click's gesture.
            Cursor.lockState = CursorLockMode.Locked;
            Cursor.visible = false;
            RequestBrowserLock();
        }

        void Release()
        {
            wanted = false;
            held = false;
            // None, not left Locked: a lock Unity still wanted would come back on the next click anywhere.
            Cursor.lockState = CursorLockMode.None;
            Cursor.visible = true;
            ExitBrowserLock();
        }

#if UNITY_WEBGL && !UNITY_EDITOR
        [DllImport("__Internal")] static extern void PrototypeNightPointer_Request();
        [DllImport("__Internal")] static extern void PrototypeNightPointer_Exit();
        [DllImport("__Internal")] static extern int PrototypeNightPointer_Locked();
        static void RequestBrowserLock() => PrototypeNightPointer_Request();
        static void ExitBrowserLock() => PrototypeNightPointer_Exit();
        static bool Locked() => PrototypeNightPointer_Locked() != 0;
#else
        static void RequestBrowserLock() { }
        static void ExitBrowserLock() { }
        static bool Locked() => Cursor.lockState == CursorLockMode.Locked;
#endif
    }
}
