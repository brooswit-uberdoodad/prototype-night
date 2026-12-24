using System;

namespace PrototypeNight
{
    // A continuous visual clock. Seconds are from the shared server, not the computer's local date.
    // No world generation, simulation, visibility or gameplay code consumes this value.
    public static class PrototypeNightDayCycle
    {
        public const double DaySeconds = 24 * 60;
        public static double Hour(double serverMicros)
        {
            double seconds = serverMicros / 1e6 % DaySeconds;
            return (seconds < 0 ? seconds + DaySeconds : seconds) / 60;
        }

        public struct Rgb
        {
            public float r, g, b;
            public Rgb(float r, float g, float b) { this.r = r; this.g = g; this.b = b; }
            public static Rgb Blend(Rgb a, Rgb b, float t) => new Rgb(Lerp(a.r,b.r,t), Lerp(a.g,b.g,t), Lerp(a.b,b.b,t));
        }
        public struct Frame
        {
            public Rgb horizon, zenith, tint;
            public float ambient, sun, moon, stars, x, y, z;
        }
        struct Key
        {
            public double hour;
            public Frame frame;
            public Key(double h, Rgb horizon, Rgb zenith, Rgb tint, float ambient, float sun, float moon, float stars)
            {
                hour = h;
                frame = new Frame { horizon = horizon, zenith = zenith, tint = tint, ambient = ambient, sun = sun, moon = moon, stars = stars };
            }
        }
        static readonly Rgb nightHorizon = new Rgb(.12f,.16f,.24f), nightZenith = new Rgb(.035f,.055f,.11f), nightTint = new Rgb(.78f,.86f,1f);
        static readonly Key[] keys = {
            new Key(0, nightHorizon, nightZenith, nightTint, .44f, 0, .14f, 1),
            new Key(4.5, new Rgb(.20f,.22f,.32f), new Rgb(.06f,.09f,.17f), new Rgb(.83f,.88f,.99f), .46f, 0, .10f, .75f),
            new Key(6, new Rgb(.76f,.43f,.32f), new Rgb(.24f,.35f,.52f), new Rgb(1f,.86f,.74f), .54f, .28f, .02f, .08f),
            new Key(8, new Rgb(.71f,.80f,.87f), new Rgb(.25f,.53f,.79f), new Rgb(1f,.97f,.91f), .59f, .43f, 0, 0),
            new Key(12, new Rgb(.68f,.80f,.91f), new Rgb(.23f,.51f,.80f), new Rgb(1f,1f,1f), .59f, .47f, 0, 0),
            new Key(16, new Rgb(.73f,.79f,.84f), new Rgb(.26f,.48f,.72f), new Rgb(1f,.95f,.88f), .57f, .43f, 0, 0),
            new Key(18, new Rgb(.81f,.38f,.24f), new Rgb(.25f,.28f,.46f), new Rgb(1f,.80f,.67f), .51f, .28f, .02f, .08f),
            new Key(19.5, new Rgb(.25f,.20f,.31f), new Rgb(.08f,.08f,.17f), new Rgb(.85f,.86f,1f), .46f, 0, .10f, .75f),
            new Key(24, nightHorizon, nightZenith, nightTint, .44f, 0, .14f, 1),
        };
        static float Lerp(float a, float b, float t) => a + (b-a)*t;
        public static Frame At(double serverMicros)
        {
            var hour = Hour(serverMicros);
            int i = 1;
            while (i < keys.Length - 1 && hour > keys[i].hour) i++;
            var a = keys[i-1]; var b = keys[i];
            var t = (float)((hour - a.hour)/(b.hour - a.hour));
            t = t*t*(3-2*t);
            double orbit = (hour - 6) * Math.PI / 12;
            const double tilt = .28;
            double equator = Math.Sqrt(1 - tilt*tilt);
            return new Frame {
                horizon = Rgb.Blend(a.frame.horizon,b.frame.horizon,t), zenith = Rgb.Blend(a.frame.zenith,b.frame.zenith,t),
                tint = Rgb.Blend(a.frame.tint,b.frame.tint,t), ambient = Lerp(a.frame.ambient,b.frame.ambient,t),
                sun = Lerp(a.frame.sun,b.frame.sun,t), moon = Lerp(a.frame.moon,b.frame.moon,t), stars = Lerp(a.frame.stars,b.frame.stars,t),
                x = (float)(Math.Cos(orbit)*equator), y = (float)(Math.Sin(orbit)*equator), z = (float)tilt,
            };
        }
    }
}
