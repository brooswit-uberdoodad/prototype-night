// The game's melee input (Assets/Scripts/PrototypeNightMeleeInput.cs, with the
// engine's StaticVoidMeleeHold) against a model of the world server's one-press
// melee: a press winds up at once (or, during a recovery, as soon as it ends;
// one buffered at most), the cut lands by itself, cuts alternate sides
// whatever the movement, and a cancel drops only an attack not yet begun.
// 50 ms each way, 60 frames a second, the sword's timing from server/rules.ts
// (wind-up 200 ms, cut 20 ms, recovery 330 ms). Run with
// tools/controls/melee-check.sh ENGINE_CHECKOUT.
using System;
using System.Collections.Generic;
using PrototypeNight;
using StaticVoid;

static class MeleeCheck
{
    const double Windup = .2, Active = .02, Recovery = .33, Cycle = Windup + Active + Recovery;
    static int failures;
    static void Expect(bool ok, string what) { if (!ok) { Console.Error.WriteLine("FAIL " + what); failures++; } }

    sealed class Server
    {
        public uint Seq; public string Phase = "";
        public double StartsAt, StrikeAt, ReadyAt; public bool Queued;
        public readonly List<double> Strikes = new List<double>();
        public readonly List<string> Sides = new List<string>();
        string last = "";
        public void Press(double now)
        {
            bool pending = Phase == "release";
            if (pending && StartsAt > now) return;                   // one waiting already: dropped
            if (pending) { Queued = true; return; }                  // during a wind-up: buffer one
            Begin(Math.Max(now, ReadyAt));                           // now, or as the recovery ends
        }
        void Begin(double at) { Seq++; Phase = "release"; StartsAt = at; StrikeAt = at + Windup; }
        public void Cancel(double now)
        {
            if (Phase == "release" && StartsAt > now) Phase = "cancel"; else Queued = false;
        }
        public void Step(double now)
        {
            if (Phase != "release" || now < StrikeAt) return;
            Phase = "strike"; Strikes.Add(StrikeAt);
            last = last == "rl" ? "lr" : "rl"; Sides.Add(last);     // strafe never picks the side
            ReadyAt = StrikeAt + Active + Recovery;
            if (Queued) { Queued = false; Begin(ReadyAt); }
        }
    }

    sealed class Game
    {
        public readonly Server S = new Server();
        public readonly PrototypeNightMeleeInput Input = new PrototypeNightMeleeInput();
        public double Now; public const double Frame = 1 / 60.0, Delay = .05;
        public bool Down, Captured = true, Focused = true, Alive = true;
        // The game may not read the attack row again until it has focus back.
        public bool FrozenWhileAway;
        public string Wielded = "sword";
        public int Strafe, Presses, Cancels;
        bool pressedThisFrame;
        sealed class Msg { public double At; public Action<double> Act; public uint Seq; public string Phase; }
        readonly List<Msg> up = new List<Msg>(), down = new List<Msg>();
        uint seenSeq; string seenPhase = "", sentPhase = ""; uint sentSeq;

        // The Attack button goes down: it counts as a press only if the pointer
        // was already captured (PrototypeNightControls.Attacks).
        public void Press() { Down = true; pressedThisFrame = Captured; }
        public void Release() { Down = false; }
        // The click that recaptures the pointer: the button goes down, but the
        // frame it lands in still has no captured pointer, so it only captures.
        public void Recapture() { Down = true; pressedThisFrame = false; Captured = true; }

        public void Run(double seconds)
        {
            double end = Now + seconds;
            while (Now < end - 1e-9)
            {
                Now += Frame;
                for (int i = 0; i < up.Count; i++) if (up[i].At <= Now) { up[i].Act(up[i].At); up.RemoveAt(i--); }
                S.Step(Now);
                if (S.Seq != sentSeq || S.Phase != sentPhase)
                {
                    sentSeq = S.Seq; sentPhase = S.Phase;
                    down.Add(new Msg { At = Now + Delay, Seq = S.Seq, Phase = S.Phase });
                }
                if (Focused || !FrozenWhileAway)
                for (int i = 0; i < down.Count; i++) if (down[i].At <= Now) { seenSeq = down[i].Seq; seenPhase = down[i].Phase; down.RemoveAt(i--); }
                var act = Input.Frame((float)Now, pressedThisFrame, Down, Captured, Focused, Alive, Wielded, seenSeq, seenPhase);
                pressedThisFrame = false;
                if (act == StaticVoidMeleeHold.Act.Press) { Presses++; up.Add(new Msg { At = Now + Delay, Act = S.Press }); }
                if (act == StaticVoidMeleeHold.Act.Cancel) { Cancels++; up.Add(new Msg { At = Now + Delay, Act = S.Cancel }); }
            }
        }
    }

    static bool Spaced(List<double> t, double gap)
    {
        for (int i = 1; i < t.Count; i++) if (Math.Abs(t[i] - t[i - 1] - gap) > Game.Frame + 1e-6) return false;
        return true;
    }
    static bool Alternating(List<string> sides)
    {
        for (int i = 1; i < sides.Count; i++) if (sides[i] == sides[i - 1]) return false;
        return true;
    }

    static int Main()
    {
        // Tap once: let go on the next frame, still one wind-up, cut and recovery.
        var tap = new Game();
        tap.Press(); tap.Run(Game.Frame); tap.Release(); tap.Run(3);
        Expect(tap.S.Strikes.Count == 1, "tap once: one strike (got " + tap.S.Strikes.Count + ")");
        Expect(tap.Presses == 1 && tap.Cancels == 0, "tap once: one press, no cancel");

        // Held: a strike every 550 ms with no extra click and no backlog.
        var held = new Game();
        held.Press(); held.Run(2.85);
        Expect(held.S.Strikes.Count == 5, "held repeat: five strikes in 2.85 s (got " + held.S.Strikes.Count + ")");
        Expect(Spaced(held.S.Strikes, Cycle), "held repeat: back to back, one wind-up + cut + recovery apart");
        Expect(held.Presses <= held.S.Strikes.Count + 1, "held repeat: one press per attack, nothing piled up");

        // Held while strafing left, right and back: the cuts keep alternating.
        var strafing = new Game();
        strafing.Press();
        for (int i = 0; i < 16; i++) { strafing.Strafe = i % 4 < 2 ? -1 : 1; strafing.Run(.2); }
        Expect(strafing.S.Sides.Count >= 4 && Alternating(strafing.S.Sides), "held while strafing: cuts alternate (" + string.Join(",", strafing.S.Sides) + ")");

        // Release stops: let go in a recovery, the waiting repeat never swings.
        var letGo = new Game();
        letGo.Press(); letGo.Run(.4); // the first lands at .3, the repeat waits until about .62
        letGo.Release(); letGo.Run(3);
        Expect(letGo.S.Strikes.Count == 1, "release stops: nothing after letting go in the recovery (got " + letGo.S.Strikes.Count + ")");

        // Let go during a repeat's wind-up: that committed attack completes.
        var late = new Game();
        late.Press(); late.Run(.70); // the second wind-up is under way, before the cut
        late.Release(); late.Run(3);
        Expect(late.S.Strikes.Count == 2, "release mid wind-up: the committed attack lands, nothing after (got " + late.S.Strikes.Count + ")");

        // Recapture: the pointer goes while the button is still held (Esc);
        // nothing swings while away, and the click that recaptures it, kept
        // down afterwards, never attacks. A new click does.
        var lost = new Game();
        lost.Press(); lost.Run(.4);
        lost.Captured = false; lost.Run(1.5);
        lost.Release(); lost.Run(.2);
        int whileAway = lost.S.Strikes.Count;
        lost.Recapture(); lost.Run(2);
        Expect(whileAway == 1 && lost.S.Strikes.Count == 1, "recapture: no attack while away or on the capturing click (got " + lost.S.Strikes.Count + ")");
        lost.Release(); lost.Run(.1); lost.Press(); lost.Run(.05); lost.Release(); lost.Run(1);
        Expect(lost.S.Strikes.Count == 2, "recapture: the next real click swings");

        // Focus lost with a tap waiting out a recovery: it is dropped, whether
        // the server's row already showed it or the tap is still in flight,
        // and whether or not the game reads the attack row while away.
        foreach (var settle in new[] { .1, Game.Frame })
        foreach (var frozen in new[] { false, true })
        {
            var away = new Game { FrozenWhileAway = frozen };
            away.Press(); away.Run(Game.Frame); away.Release(); away.Run(.32);
            away.Press(); away.Run(Game.Frame); away.Release(); away.Run(settle);
            away.Focused = false; away.Run(1.5); away.Focused = true; away.Run(1);
            string when = (settle > .05 ? " (after the server showed it" : " (still in flight") + (frozen ? ", row frozen while away)" : ")");
            Expect(away.S.Strikes.Count == 1, "focus lost: the waiting tap never lands" + when + " (got " + away.S.Strikes.Count + ")");
            Expect(away.Cancels == 1, "focus lost: one cancel for the whole loss" + when + " (got " + away.Cancels + ")");
        }

        // A weapon change mid-hold ends the loop; a bow never swings at all.
        var swap = new Game();
        swap.Press(); swap.Run(.4); swap.Wielded = "katana"; swap.Run(2);
        Expect(swap.S.Strikes.Count == 1, "weapon change: the held loop ends (got " + swap.S.Strikes.Count + ")");
        var bow = new Game { Wielded = null };
        bow.Press(); bow.Run(2);
        Expect(bow.S.Strikes.Count == 0 && bow.Presses == 0, "a bow (or hands that hold on to something) never sends a melee press");

        // Going down ends the loop.
        var down = new Game();
        down.Press(); down.Run(.4); down.Alive = false; down.Run(2);
        Expect(down.S.Strikes.Count == 1, "going down: the held loop ends");

        // Frame by frame: the button comes up on the very frame the server's
        // row turns from release to strike, which would let a held repeat
        // fire. It must not press; a tap and a committed wind-up still finish.
        const StaticVoidMeleeHold.Act P = StaticVoidMeleeHold.Act.Press;
        var edge = new PrototypeNightMeleeInput();
        Expect(edge.Frame(0f, true, true, true, true, true, "sword", 0, "") == P, "release on the strike frame: the first click presses");
        Expect(edge.Frame(.1f, false, true, true, true, true, "sword", 1, "release") == StaticVoidMeleeHold.Act.None, "release on the strike frame: winding up, nothing more");
        var onStrike = edge.Frame(.3f, false, false, true, true, true, "sword", 1, "strike");
        Expect(onStrike != P, "release on the strike frame: letting go as the strike lands sends no new attack (got " + onStrike + ")");
        Expect(!edge.Held, "release on the strike frame: the loop is over");
        Expect(edge.Frame(.4f, false, false, true, true, true, "sword", 1, "strike") == StaticVoidMeleeHold.Act.None, "release on the strike frame: nothing on the next frame either");
        // A held repeat's own press, then letting go on the frame its row lands
        // as release: the committed wind-up is left to finish (no cancel).
        var held2 = new PrototypeNightMeleeInput();
        held2.Frame(0f, true, true, true, true, true, "sword", 0, "");
        held2.Frame(.1f, false, true, true, true, true, "sword", 1, "release");
        Expect(held2.Frame(.3f, false, true, true, true, true, "sword", 1, "strike") == P, "held: the strike frame presses the next attack");
        var committed = held2.Frame(.75f, false, false, true, true, true, "sword", 2, "release");
        Expect(committed != P, "held: letting go as the repeat's wind-up shows sends no further press");

        // A sprint: one cancel, no press while it lasts, then a press at once if
        // the button never came up. That press is a repeat: let go before it
        // winds up (the weapon may still be recovering) and it is dropped.
        var spent = new PrototypeNightMeleeInput();
        const StaticVoidMeleeHold.Act C = StaticVoidMeleeHold.Act.Cancel, None = StaticVoidMeleeHold.Act.None;
        spent.Frame(10f, true, true, true, true, true, "sword", 1, "strike");
        Expect(spent.Frame(10.1f, false, true, true, true, true, "sword", 1, "strike", true) == C, "a sprint: drops what was waiting");
        Expect(spent.Frame(10.2f, false, true, true, true, true, "sword", 1, "strike", true) == None, "a sprint: asks once");
        Expect(spent.Frame(10.3f, false, true, true, true, true, "sword", 1, "strike") == P, "after a sprint, still held: presses at once");
        Expect(spent.Frame(10.31f, false, true, true, true, true, "sword", 1, "strike") == None, "after a sprint, still held: one press");
        Expect(spent.Frame(10.32f, false, false, true, true, true, "sword", 1, "strike") == C, "after a sprint, let go before it winds up: dropped");

        if (failures > 0) return 1;
        Console.WriteLine("PASS melee input: tap once, held repeat 0.55 s apart with no backlog, alternating cuts while strafing, release stops in a recovery, " +
            "completes mid wind-up, recapture never attacks, letting go on the strike frame starts nothing, focus loss drops a waiting tap (shown or still in flight), weapon change, bows and going down end the loop");
        return 0;
    }
}
