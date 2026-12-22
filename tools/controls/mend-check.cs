// A mending shot's shape (Assets/Scripts/PrototypeNightMendShape.cs) from the
// hand to where it mends. Run with tools/controls/mend-check.sh.
using System;
using PrototypeNight;

static class MendCheck
{
    static int failed;
    static void Check(bool ok, string what) { if (!ok) { failed++; Console.WriteLine("FAIL " + what); } }

    static void Main()
    {
        const float flying = -1;
        // Leaving the hand it is there at once, and small enough to see past.
        var first = PrototypeNightMendShape.At(0, flying, 0, false);
        Check(first.visible && first.opacity == 1, "it shows as it leaves");
        Check(first.halo < .1f && first.tail == 0, "it starts small, with no tail behind the shooter");
        // In flight it is a round light, far wider than an arrow's three voxels.
        for (int i = 0; i <= 40; i++)
        {
            var s = PrototypeNightMendShape.At(1.2f + i * .22f, flying, i * .016, false);
            Check(s.visible && s.opacity == 1, "it stays lit the whole way");
            Check(s.halo > .25f && s.halo < .36f && s.cross > .18f && s.cross < s.halo, "a whole light with its cross inside");
            Check(s.tail > 1 && s.tail <= PrototypeNightMendShape.Tail, "a tail no longer than it flew");
            Check(s.ringOpacity == 0, "no ring before it mends");
        }
        // Where it mends somebody it opens into a ring and is gone before the row is.
        float ring = 0;
        for (float t = 0; t < PrototypeNightMendShape.BurstSeconds; t += .02f)
        {
            var s = PrototypeNightMendShape.At(6, t, 1, true);
            Check(s.visible && s.ringOpacity > 0 && s.ring > ring, "the ring opens");
            ring = s.ring;
            Check(PrototypeNightMendShape.At(6, t, 1, false).ringOpacity == 0, "no ring where it met nobody");
        }
        Check(ring > .75f, "the ring grows round a whole chest");
        Check(PrototypeNightMendShape.BurstSeconds < .3f, "it ends while the server still keeps the row");
        Check(!PrototypeNightMendShape.At(6, PrototypeNightMendShape.BurstSeconds, 1, true).visible, "then it is gone");
        Check(!PrototypeNightMendShape.At(float.NaN, flying, 0, false).visible, "a bad place draws nothing");
        if (failed > 0) Environment.Exit(1);
        Console.WriteLine("PASS the mending shot: a light from the hand to a ring where it mends");
    }
}
