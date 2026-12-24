using StaticVoid;

namespace PrototypeNight
{
    // The Attack button for a melee weapon or bare fists, one frame at a time. A tap commits
    // one attack (an automatic wind-up, a fast cut, the recovery) even if let
    // go at once; holding keeps attacking, the next wind-up starting as soon as
    // the recovery allows, with no extra click and nothing piling up; letting
    // go stops any attack not yet begun, and a committed one completes. Losing
    // the pointer or focus, opening a panel, going down or changing the weapon
    // ends the loop and drops anything buffered, so the click that recaptures
    // the pointer never attacks. Sprinting ends the loop too, but a button
    // still down when its recovery is over starts it again; one let go before
    // that swings nothing, then or later. Bows never come through here: they keep their
    // own draw and reload. The engine's StaticVoidMeleeHold decides when a
    // held button presses again; tools/controls/melee-check.sh runs this
    // against a model of the server. Plain C#: no Unity.
    public sealed class PrototypeNightMeleeInput
    {
        readonly StaticVoidMeleeHold hold = new StaticVoidMeleeHold();
        string weapon;
        // Winded (sprinting, or just after it) with the button down: the loop
        // starts again once that is over, if the button never came up.
        bool resume;

        /// The button is held and the loop running.
        public bool Held => hold.Held;

        /// One frame. pressed: the Attack button went down this frame with the
        /// pointer already captured (PrototypeNightControls.Attacks); down: it
        /// is held now; wielded: the drawn melee weapon or "fists" (null for
        /// a bow, or hands that can't swing); seq and phase: this player's own attack row as the server last
        /// sent it; winded: sprinting or recovering from it, when no press is
        /// ever returned. Returns what to send: a press (SendWindUp) or a cancel.
        public StaticVoidMeleeHold.Act Frame(float now, bool pressed, bool down, bool captured, bool focused, bool alive,
            string wielded, uint seq, string phase, bool winded = false)
        {
            if (!captured || !focused || !alive || wielded == null || (weapon != null && wielded != weapon))
                return Lose(now, seq, phase);
            if (winded)
            {
                bool held = down && (pressed || resume || hold.Held);
                var end = Lose(now, seq, phase);
                resume = held;
                if (held) weapon = wielded;
                return end;
            }
            // A release is taken before the held loop decides to repeat, so a
            // mouse-up on the very frame the last strike lands never starts
            // another attack. The new attack row is still taken in.
            if (!pressed && !down)
            {
                resume = false;
                var up = hold.Up();
                hold.Update(now, seq, phase);
                return up;
            }
            // Still held after the recovery: the loop goes on as if its last
            // press were long past, so the update below presses again. That is
            // a repeat, not a tap: let go before it winds up and it is dropped.
            if (resume && !pressed) hold.Down(now - 2 * StaticVoidMeleeHold.RetrySeconds);
            resume = false;
            var repeat = hold.Update(now, seq, phase);
            if (repeat != StaticVoidMeleeHold.Act.None) return repeat;
            if (!pressed) return StaticVoidMeleeHold.Act.None;
            weapon = wielded;
            return hold.Down(now);
        }

        /// The loop ends and anything buffered is dropped (a panel opened,
        /// focus or the pointer went). Asks for one cancel however long it lasts.
        public StaticVoidMeleeHold.Act Lose(float now, uint seq, string phase)
        {
            weapon = null;
            resume = false;
            var act = hold.Lost();
            hold.Update(now, seq, phase);
            return act;
        }
    }
}
