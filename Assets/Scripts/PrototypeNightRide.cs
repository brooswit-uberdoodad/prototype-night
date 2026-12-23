namespace PrototypeNight
{
    /// One ride as the server's frames tell it: what this player was up on,
    /// whether it went anywhere and how many times it shot. Nothing here is a key
    /// press, so a refused one counts for nothing. tools/controls/ride-check.sh
    /// plays it through.
    public sealed class PrototypeNightRide
    {
        public struct Done
        {
            public string kind;
            public bool moved;
            public int shots;
        }

        /// How many cells from where they got on count as having gone somewhere.
        public const double Moved = 3;

        string key;
        double x, z;
        uint counted;
        Done ride;

        /// Every frame: whether the player is up, on which one and where, and the
        /// newest attack the server shows of theirs. True once, as they get off.
        public bool Frame(bool up, string on, string kind, string weapon, double atX, double atZ, uint seq, string phase, out Done done)
        {
            done = ride;
            bool ended = key != null && (!up || on != key);
            if (ended) key = null;
            if (up && key == null)
            {
                key = on;
                x = atX;
                z = atZ;
                counted = seq;
                ride = new Done { kind = kind };
            }
            if (!up) return ended;
            if ((atX - x) * (atX - x) + (atZ - z) * (atZ - z) >= Moved * Moved) ride.moved = true;
            // The stone leaves as the attack goes from drawing to loosing.
            if (!string.IsNullOrEmpty(weapon) && seq != counted && phase == "strike")
            {
                counted = seq;
                ride.shots++;
            }
            return ended;
        }
    }
}
