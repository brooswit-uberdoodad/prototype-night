// A sigil wand's bolt (Assets/Scripts/PrototypeNightArcaneShape.cs) from the
// hand to its burst. Run with tools/controls/arcane-check.sh.
using System;
using PrototypeNight;

static class ArcaneCheck
{
    static int failed;
    static void Check(bool ok, string what) { if (!ok) { failed++; Console.WriteLine("FAIL " + what); } }

    static void Main()
    {
        const float flying = -1;
        // Leaving the hand it is there at once, and small enough to see past.
        var first = PrototypeNightArcaneShape.At(0, flying, 0);
        Check(first.visible && first.opacity == 1, "it shows as it leaves");
        Check(first.glow < .1f && first.tail == 0, "it starts small, with no tail behind the shooter");
        // In flight it is a spinning shard in a glow, with nothing burst yet.
        float spin = -1;
        for (int i = 0; i <= 60; i++)
        {
            var s = PrototypeNightArcaneShape.At(1.4f + i * .21f, flying, i * .016);
            Check(s.visible && s.opacity == 1, "it stays lit the whole way");
            Check(s.glow > .29f && s.glow < .39f && s.shard > .25f && s.shard < s.glow, "a whole bolt with its shard inside");
            Check(s.tail >= 1 && s.tail <= PrototypeNightArcaneShape.Tail, "a tail no longer than it flew");
            Check(s.spin != spin, "it spins");
            Check(s.burstOpacity == 0, "no burst while it flies");
            spin = s.spin;
        }
        // It bursts the same whatever stopped it, out to the server's radius
        // and no further, and is gone before the row is.
        float ring = 0;
        for (float t = 0; t < PrototypeNightArcaneShape.BurstSeconds; t += .02f)
        {
            var s = PrototypeNightArcaneShape.At(9, t, 1);
            Check(s.visible && s.burstOpacity > 0 && s.burst > ring, "the burst opens");
            Check(s.burst <= PrototypeNightArcaneShape.Burst, "it never shows further than it hurts");
            ring = s.burst;
        }
        Check(ring > PrototypeNightArcaneShape.Burst * .95f, "the burst shows all it hurts");
        Check(PrototypeNightArcaneShape.BurstSeconds < .3f, "it ends while the server still keeps the row");
        Check(!PrototypeNightArcaneShape.At(9, PrototypeNightArcaneShape.BurstSeconds, 1).visible, "then it is gone");
        Check(!PrototypeNightArcaneShape.At(float.NaN, flying, 0).visible, "a bad place draws nothing");
        if (failed > 0) Environment.Exit(1);
        Console.WriteLine("PASS the arcane shot: a spinning shard from the hand to a burst as wide as it hurts");
    }
}
