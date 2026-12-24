using UnityEngine;

namespace PrototypeNight
{
    // Which input does what. Movement and fighting never share an input: Space
    // jumps, C crouches and Shift sprints (the engine's StaticVoidFirstPerson reads them),
    // Attack, the left mouse button, shoots or swings (a press commits one
    // melee attack; held, it keeps attacking; PrototypeNightMeleeInput), Block, the right mouse
    // button, holds a shield up, or kicks while the off hand is free, and B is the Bash
    // control (a shield bash with the shield up, else a kick whatever is in hand). A click only fights while the game
    // already has the pointer: the click that captures it
    // (PrototypeNightPointerLock) does nothing else. Checked by
    // tools/controls/check.mjs.
    public static class PrototypeNightControls
    {
        public const KeyCode Jump = KeyCode.Space;
#if UNITY_WEBGL && !UNITY_EDITOR
        // In a browser, Ctrl with W closes the tab, and the page doesn't (and
        // shouldn't) catch browser shortcuts. So crouch is C alone there. The
        // desktop app runs this same web build, so it crouches on C too.
        public const KeyCode Crouch = KeyCode.C;
        public const KeyCode CrouchAlt = KeyCode.C;
        public const string CrouchKeys = "C";
#else
        // In the Unity editor, Left Ctrl crouches too.
        public const KeyCode Crouch = KeyCode.LeftControl;
        public const KeyCode CrouchAlt = KeyCode.C;
        public const string CrouchKeys = "Ctrl or C";
#endif
        // Held while moving. How fast, and how long after it nobody can attack,
        // is the server's (server/rules.ts sprint).
        public const KeyCode Sprint = KeyCode.LeftShift;
        public const KeyCode SprintAlt = KeyCode.RightShift;
        public const KeyCode Attack = KeyCode.Mouse0;
        public const KeyCode Block = KeyCode.Mouse1;
        public const KeyCode Bash = KeyCode.B;
        /// Gets on the mount or catapult beside the player, and off it again.
        public const KeyCode Ride = KeyCode.T;
        /// Held: gathers at the tree, mine or deposit in reach that lies most the way you look, a stroke at a time.
        public const KeyCode Gather = KeyCode.Y;
        /// Turns to the shopkeeper or fence beside the player, and away again (StaticVoidTrading reads it).
        public const KeyCode Trade = KeyCode.K;

        /// The movement keys: none of them ever attacks.
        public static readonly KeyCode[] Movement = { Jump, Crouch, CrouchAlt, Sprint, SprintAlt };

        /// Whether this frame attacks: the Attack input went down while the
        /// pointer was already captured. Nothing else, Space included, attacks.
        public static bool Attacks(bool attackDown, bool captured) => attackDown && captured;

        /// Whether the shield should be up: Block held while the pointer is captured.
        public static bool Blocks(bool blockHeld, bool captured) => blockHeld && captured;

        /// Whether this frame kicks: Block went down while the pointer was captured
        /// and the off hand has nothing to do, a shield to raise included.
        public static bool Kicks(bool blockDown, bool offhandFree, bool captured) => blockDown && offhandFree && captured;

        /// Whether this frame bashes: Bash went down while the pointer was captured.
        public static bool Bashes(bool bashDown, bool captured) => bashDown && captured;

        /// Whether this frame gets on or off: Ride went down while the pointer was captured.
        public static bool Rides(bool rideDown, bool captured) => rideDown && captured;

        /// Whether this frame gathers: Gather held while the pointer is captured.
        public static bool Gathers(bool gatherHeld, bool captured) => gatherHeld && captured;

        /// Whether a key moves the player (and so must never attack).
        public static bool Moves(KeyCode key) => System.Array.IndexOf(Movement, key) >= 0;
    }
}
