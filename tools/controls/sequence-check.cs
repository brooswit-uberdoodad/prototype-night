// The client's action numbering (Assets/Scripts/PrototypeNightSequence.cs)
// against a model of the world server, which takes only the exact next number
// and whose snapshot reaches the client 100 ms after a send. Run with
// tools/controls/sequence-check.sh.
using System;
using System.Collections.Generic;
using PrototypeNight;

static class SequenceCheck
{
    sealed class World
    {
        public uint taken;                       // the server's actionSeq
        readonly List<(float at, uint seq)> arriving = new List<(float, uint)>();
        readonly List<(float at, uint seq)> acks = new List<(float, uint)>();
        public uint seen;                        // the client's snapshot of it
        public int refused;
        public void Send(float now, uint seq, bool skipped = false) { if (!skipped) arriving.Add((now + .05f, seq)); }
        public void Run(float now)
        {
            arriving.Sort((a, b) => a.at.CompareTo(b.at));
            while (arriving.Count > 0 && arriving[0].at <= now)
            {
                var s = arriving[0].seq; arriving.RemoveAt(0);
                if (s == taken + 1) { taken = s; acks.Add((now + .05f, s)); } else refused++;
            }
            while (acks.Count > 0 && acks[0].at <= now) { seen = Math.Max(seen, acks[0].seq); acks.RemoveAt(0); }
        }
    }

    static void Check(bool ok, string what) { if (!ok) { Console.Error.WriteLine("FAIL " + what); Environment.Exit(1); } }

    // Presses every `gap` seconds for `seconds`; returns the world.
    static World Presses(float gap, float seconds, Func<int, bool> skip)
    {
        var w = new World(); var q = new PrototypeNightSequence();
        int i = 0;
        for (float t = 0; t < seconds; t += .01f)
        {
            w.Run(t);
            if (t >= i * gap - 1e-4f) { w.Send(t, q.Next(w.seen, t), skip(i)); i++; }
        }
        w.Run(seconds + 1);
        return w;
    }

    static void Main()
    {
        // Chained presses faster than the snapshot: every one is taken.
        var fast = Presses(.03f, 1f, _ => false);
        Check(fast.refused == 0, $"chained presses all taken (refused {fast.refused})");
        Check(fast.taken == 34, $"34 presses taken, got {fast.taken}");

        // A skipped send in the middle of presses every 80 ms for 3 s: the gap
        // closes half a second after the skipped send, and the stream goes on.
        var w = new World(); var q = new PrototypeNightSequence();
        uint takenAtSkip = 0; float recoveredAt = -1; int i = 0;
        for (float t = 0; t < 3f; t += .01f)
        {
            w.Run(t);
            if (recoveredAt < 0 && takenAtSkip > 0 && w.taken > takenAtSkip) recoveredAt = t;
            if (t >= i * .08f - 1e-4f)
            {
                var seq = q.Next(w.seen, t);
                bool skipped = i == 5;
                if (skipped) takenAtSkip = w.taken;
                w.Send(t, seq, skipped);
                i++;
            }
        }
        w.Run(4f);
        Check(recoveredAt > 0, "the server takes presses again after a skipped send while presses keep coming");
        Check(recoveredAt - 5 * .08f < .5f + .2f, $"within the half-second wait (took {recoveredAt - 5 * .08f:0.00} s)");
        Check(w.taken >= (uint)(i - 12), $"later presses are all taken ({w.taken} of {i})");
        Check(w.refused <= 7, $"only the presses inside the wait are refused ({w.refused})");

        // A skipped send then presses spaced wider than the wait: the next press already recovers.
        var slow = Presses(.6f, 3f, k => k == 1);
        Check(slow.refused == 0, $"a press after the wait starts from what the server took (refused {slow.refused})");

        // Acknowledgement in the middle of a chain keeps counting on from it.
        var p = new PrototypeNightSequence();
        Check(p.Next(4, 0) == 5 && p.Next(4, .1f) == 6 && p.Next(5, .2f) == 7 && p.Next(7, .3f) == 8, "counts on from partial acknowledgements");
        // The wait runs from the oldest unacknowledged send, not the newest.
        var o = new PrototypeNightSequence();
        o.Next(4, 0); // 5, never arrives
        for (float t = .1f; t < .5f; t += .1f) o.Next(4, t);
        Check(o.Next(4, .5f) == 5, "presses don't keep a gap alive past the oldest send's wait");
        Console.WriteLine("PASS sequence: chained presses are all taken; a skipped send closes within half a second of it while presses keep coming; partial acknowledgements count on");
    }
}
