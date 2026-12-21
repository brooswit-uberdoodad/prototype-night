using UnityEngine;

namespace PrototypeNight
{
    // Which input does what. Movement and fighting never share an input: Space
    // jumps and C crouches (the engine's StaticVoidFirstPerson reads them),
    // Attack, the left mouse button, shoots or readies a melee swing (held,
    // it stays readied; let go, it swings once), Block, the right mouse
    // button, holds a shield up, and B is the Bash control (a shield bash
    // with the shield up, else a kick). A click only fights while the game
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
        public const KeyCode Attack = KeyCode.Mouse0;
        public const KeyCode Block = KeyCode.Mouse1;
        public const KeyCode Bash = KeyCode.B;

        /// The movement keys: none of them ever attacks.
        public static readonly KeyCode[] Movement = { Jump, Crouch, CrouchAlt };

        /// Whether this frame attacks: the Attack input went down while the
        /// pointer was already captured. Nothing else, Space included, attacks.
        public static bool Attacks(bool attackDown, bool captured) => attackDown && captured;

        /// Whether this frame lets go of a readied melee attack: the Attack
        /// input came up. A wind-up whose pointer was lost was already dropped,
        /// so this needs no pointer state; only a held attack is released.
        public static bool Releases(bool attackUp, bool held) => attackUp && held;

        /// Whether a readied melee attack must be dropped instead: the pointer
        /// or focus went, a panel opened, or the drawn weapon changed.
        public static bool CancelsAttack(bool held, bool captured, bool focused, bool sameWeapon) =>
            held && (!captured || !focused || !sameWeapon);

        /// Whether the shield should be up: Block held while the pointer is captured.
        public static bool Blocks(bool blockHeld, bool captured) => blockHeld && captured;

        /// Whether this frame bashes: Bash went down while the pointer was captured.
        public static bool Bashes(bool bashDown, bool captured) => bashDown && captured;

        /// Whether a key moves the player (and so must never attack).
        public static bool Moves(KeyCode key) => System.Array.IndexOf(Movement, key) >= 0;
    }
}
