using System.Collections.Generic;

namespace PrototypeNight
{
    // Numbers this player's actions for the world server, which takes only the
    // exact next number (its acknowledged actionSeq plus one). A press soon
    // after another (a chained swing) counts on the ones already sent before
    // the snapshot catches up. If the oldest send the server hasn't taken has
    // waited half a second, it never arrived (the bridge skipped it, or the
    // server refused it) and every number after it was refused too, so the
    // count starts again from what the server took. The wait runs from that
    // oldest send, never from the newest, so a stream of presses can't keep a
    // gap open. Plain C#, so tools/controls/sequence-check.sh can run it.
    public sealed class PrototypeNightSequence
    {
        public const float Wait = .5f;
        const int Most = 64;

        struct Sent
        {
            public uint seq;
            public float at;
        }

        readonly List<Sent> sent = new List<Sent>();

        /// The number for an action sent now, given the server's acknowledged
        /// actionSeq and the time in seconds.
        public uint Next(uint acked, float now)
        {
            sent.RemoveAll(s => s.seq <= acked);
            if (sent.Count > 0 && (now - sent[0].at >= Wait || sent.Count >= Most)) sent.Clear();
            var next = sent.Count > 0 ? sent[sent.Count - 1].seq + 1 : acked + 1;
            sent.Add(new Sent { seq = next, at = now });
            return next;
        }

        /// How many sends the server hasn't acknowledged yet (for checks).
        public int Unacknowledged => sent.Count;
    }
}
