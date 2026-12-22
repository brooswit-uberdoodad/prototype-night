using System;

namespace PrototypeNight
{
    // How a sigil wand's bolt looks at one moment of its flight, so nobody
    // takes it for an arrow or a mending light: a violet shard that spins in a
    // dark glow with a jagged spark behind it, and bursts where it stops, in
    // somebody, against a wall or at the end of its reach, as far round as the
    // server's burst hurts.
    // Plain C#, so tools/controls/arcane-check.sh can run it.
    public struct PrototypeNightArcaneShape
    {
        // In cells. Like the mending light it leaves close to the shooter's
        // eyes, so it starts small and is whole once it has flown Whole cells.
        public const float Glow = .34f, Shard = .30f, Tail = 1.3f, Whole = 1.3f, Smallest = .18f;
        // The wand's burst radius (server/rules.ts).
        public const float Burst = 1.6f;
        // How long the burst shows. The server keeps a stopped shot's row for .3 s.
        public const float BurstSeconds = .28f;

        public bool visible;
        public float glow, shard, tail;       // sizes in cells
        public float opacity;                 // of the bolt and its tail
        public float spin;                    // of the shard, in radians
        public float burst, burstOpacity;     // the ring it bursts into

        // flown: cells since it left. sinceStop: seconds since it stopped,
        // below 0 while it flies.
        public static PrototypeNightArcaneShape At(float flown, float sinceStop, double seconds)
        {
            var shape = new PrototypeNightArcaneShape();
            if (!(flown >= 0) || sinceStop >= BurstSeconds) return shape;
            float size = Smallest + (1 - Smallest) * Smooth(flown / Whole);
            float over = sinceStop < 0 ? 0 : sinceStop / BurstSeconds;
            shape.visible = true;
            shape.spin = (float)(seconds * 14 % (2 * Math.PI));
            // The shard is gone in the burst's first half.
            shape.opacity = Math.Max(0, 1 - 2 * over);
            shape.glow = Glow * size * (1 + .10f * (float)Math.Sin(seconds * 31));
            shape.shard = Shard * size;
            shape.tail = Math.Min(flown, Tail) * (1 - over);
            if (sinceStop >= 0)
            {
                // Quick at first, so what it hurt is inside it at once.
                shape.burst = Glow + (Burst - Glow) * (1 - (1 - over) * (1 - over) * (1 - over));
                shape.burstOpacity = 1 - over;
            }
            return shape;
        }

        static float Smooth(float x) { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); }
    }
}
