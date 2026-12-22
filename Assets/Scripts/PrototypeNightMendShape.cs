using System;

namespace PrototypeNight
{
    // How a mending shot looks at one moment of its flight, so nobody takes it
    // for an arrow: a glowing green light with a bright cross in it, trailing
    // two winding ribbons, that opens into a ring where it mends somebody.
    // A shot that met nobody, or a wall, just goes out.
    // Plain C#, so tools/controls/mend-check.sh can run it.
    public struct PrototypeNightMendShape
    {
        // In cells. The light leaves close to the shooter's eyes, so it starts
        // small and is whole once it has flown Whole cells: a player who sends
        // one sees it go, never a screen full of green.
        public const float Halo = .30f, Cross = .21f, Tail = 1.7f, Whole = 1.1f, Smallest = .22f;
        public const float Ring = .85f;
        // How long it shows where it stopped. The server keeps a stopped shot's
        // row for .3 s.
        public const float BurstSeconds = .28f;

        public bool visible;
        public float halo, cross, tail;       // sizes in cells
        public float opacity;                 // of the light and its tail
        public float ring, ringOpacity;       // the ring where it mended

        // flown: cells since it left. sinceStop: seconds since it stopped,
        // below 0 while it flies. mended: it reached somebody who needed it.
        public static PrototypeNightMendShape At(float flown, float sinceStop, double seconds, bool mended)
        {
            var shape = new PrototypeNightMendShape();
            if (!(flown >= 0) || sinceStop >= BurstSeconds) return shape;
            float size = Smallest + (1 - Smallest) * Smooth(flown / Whole);
            float beat = 1 + .12f * (float)Math.Sin(seconds * 22);
            float over = sinceStop < 0 ? 0 : sinceStop / BurstSeconds;
            shape.visible = true;
            shape.opacity = 1 - over;
            shape.halo = Halo * size * beat * (mended ? 1 + over : 1 - .6f * over);
            shape.cross = Cross * size * (mended ? 1 + over : 1 - over);
            // The tail draws in to where it stopped.
            shape.tail = Math.Min(flown, Tail) * (1 - over);
            if (mended && sinceStop >= 0)
            {
                shape.ring = Halo + (Ring - Halo) * (1 - (1 - over) * (1 - over));
                shape.ringOpacity = 1 - over;
            }
            return shape;
        }

        static float Smooth(float x) { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); }
    }
}
