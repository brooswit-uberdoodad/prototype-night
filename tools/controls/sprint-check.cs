// Sprinting and the attack inputs, frame by frame: the real
// PrototypeNightEncounter, with the engine's real StaticVoidRoomSession and
// StaticVoidFirstPerson, against a model of the world server that takes only
// the exact next action number and refuses attacks while the player sprints
// and for the recovery after it. A held click, a bow shot, a bash and a guard
// must send nothing and use up no number meanwhile, and the first press after
// it must carry the server's next number and be taken. 50 ms each way, 60
// frames a second. Run with tools/controls/sprint-check.sh ENGINE_CHECKOUT.
using System;
using System.Collections.Generic;
using System.Reflection;
using System.Runtime.InteropServices;
using PrototypeNight;
using StaticVoid;
using UnityEngine;

static class SprintCheck
{
    [DllImport("libbridge.so")] static extern int sent_count();
    [DllImport("libbridge.so")] static extern int sent_kind(int i);
    [DllImport("libbridge.so")] static extern int sent_detail(int i);
    [DllImport("libbridge.so")] static extern uint sent_number(int i);
    const int Tick = 1, Cancel = 2, Guard = 3, Choice = 4, WindUp = 5, Shoot = 6, Bash = 7;
    const KeyCode Click = PrototypeNightControls.Attack, B = PrototypeNightControls.Bash,
        Block = PrototypeNightControls.Block, Shift = PrototypeNightControls.Sprint;

    static int failures;
    static void Expect(bool ok, string what) { if (!ok) { Console.Error.WriteLine("FAIL " + what); failures++; } }

    const BindingFlags Hidden = BindingFlags.NonPublic | BindingFlags.Instance;
    static readonly MethodInfo Play = typeof(PrototypeNightEncounter).GetMethod("Update", Hidden),
        Walk = typeof(StaticVoidFirstPerson).GetMethod("Update", Hidden);
    static double At(StaticVoidFirstPerson p, string axis) => (double)typeof(StaticVoidFirstPerson).GetField(axis, Hidden).GetValue(p);

    // One player in the room, and the server they talk to.
    sealed class Game
    {
        const float Frame = 1 / 60f, Delay = .05f;
        const double Wind = .2, Rest = .35, Recovery = .35;
        readonly StaticVoidRoomSession session = new StaticVoidRoomSession { databaseUri = "wss://host.invalid", world = new StreamedWorld() };
        readonly StaticVoidFirstPerson player = new StaticVoidFirstPerson();
        readonly PrototypeNightEncounter encounter;
        readonly bool walksFirst;
        readonly string weapon;
        sealed class Msg { public float at; public Action act; }
        readonly List<Msg> up = new List<Msg>(), down = new List<Msg>();
        int read = sent_count();

        // The server: its action number, the attacks and choices it took, those
        // it refused in the lockout, and those with a number it wasn't waiting for.
        public uint Acked = 40; uint moved;
        public readonly List<int> Taken = new List<int>();
        public int Refused, Stray, Strikes, Sprints;
        double locked = -1, strikesAt = -1, readyAt = -1; bool waiting; uint attack; string phase = "";
        // What this client sent: attacks and choices, with the number each carried.
        public readonly List<KeyValuePair<int, uint>> Sent = new List<KeyValuePair<int, uint>>();
        public int GuardUps, GuardDowns;

        public Game(string weapon, bool walksFirst, bool sprints = true)
        {
            this.weapon = weapon; this.walksFirst = walksFirst;
            player.session = session;
            typeof(StaticVoidFirstPerson).GetMethod("Awake", Hidden).Invoke(player, null);
            JsonUtility.Next = new StaticVoidConnectionInfo { identity = "me" };
            session.StaticVoidSession_OnConnected("");
            PrototypeNightEncounter.Attach(session);
            encounter = (PrototypeNightEncounter)GameObject.Added;
            Snapshot(Acked); Items(false); Row(0, 0, 0); Attack(0, "");
            if (sprints) session.ApplySprint(new StaticVoidSprintFrame { rows = new[] { new StaticVoidSprintRule { speed = 6, recovery = Recovery * 1e6 } } });
            Input.held.Clear(); Input.down.Clear(); Input.vertical = 1;
            Run(.2f);
        }

        public bool Winded => session.Winded;
        public uint NextNumber => Acked + 1;
        public int Count(int kind) { int n = 0; foreach (var s in Sent) if (s.Key == kind) n++; return n; }

        void Snapshot(uint acked)
        {
            JsonUtility.Next = new StaticVoidRoomSnapshot { roomId = session.roomId, players = new[] {
                new StaticVoidPlayerState { identity = "me", roomId = session.roomId, health = 100, actionSeq = acked } } };
            session.StaticVoidSession_OnSnapshot("");
        }
        void Items(bool blocking) => session.ApplyItems(new StaticVoidItemsFrame { roomId = session.roomId,
            items = new[] { new StaticVoidItemState { id = "1", def = weapon, owner = "me", slot = "kit0.mainHand" },
                new StaticVoidItemState { id = "2", def = "shield", owner = "me", slot = "kit0.offHand" } },
            stances = new[] { new StaticVoidStanceState { identity = "me", roomId = session.roomId, drawn = true, blocking = blocking } } });
        void Row(double x, double z, uint sequence) => session.ApplyMotion(new StaticVoidMotionFrame { roomId = session.roomId,
            rows = new[] { new StaticVoidMotionState { identity = "me", roomId = session.roomId, x = x, z = z, sequence = sequence } } });
        void Attack(uint seq, string phase) => session.ApplyAttacks(new StaticVoidAttackFrame { roomId = session.roomId,
            rows = new[] { new StaticVoidAttack { target = "player", who = "me", roomId = session.roomId, seq = seq, phase = phase } } });

        void Tell(Action act) => down.Add(new Msg { at = Time.time + Delay, act = act });
        void TellAttack() { uint seq = attack; var now = phase; Tell(() => Attack(seq, now)); }

        void Begin(double now) { attack++; phase = "release"; strikesAt = Math.Max(now, readyAt) + Wind; TellAttack(); }
        void Arrive(int kind, uint number, int detail, double x, double z)
        {
            double now = Time.time;
            if (kind == Tick)
            {
                moved = number;
                if ((detail & StaticVoidWalk.Sprint) != 0)
                {
                    Sprints++;
                    locked = now + Recovery;
                    waiting = false;
                    if (phase == "release") { phase = "cancel"; TellAttack(); }
                }
                Tell(() => Row(x, z, number));
                return;
            }
            if (kind == Cancel) { waiting = false; return; }
            if (kind == Guard) { if (detail == 0 || now >= locked) Tell(() => Items(detail != 0)); return; }
            if (number != Acked + 1) { Stray++; return; }
            Acked = number;
            Tell(() => Snapshot(number));
            if (kind != Choice && now < locked) { Refused++; return; }
            Taken.Add(kind);
            if (kind != WindUp) return;
            if (phase == "release") waiting = true; else Begin(now);
        }

        void Read()
        {
            for (int count = sent_count(); read < count; read++)
            {
                int kind = sent_kind(read), detail = sent_detail(read);
                uint number = sent_number(read);
                if (kind == Guard) { if (detail != 0) GuardUps++; else GuardDowns++; }
                if (kind >= Choice) Sent.Add(new KeyValuePair<int, uint>(kind, number));
                double x = At(player, "x"), z = StaticVoidWalk.Quantize(At(player, "z"));
                up.Add(new Msg { at = Time.time + Delay, act = () => Arrive(kind, number, detail, x, z) });
            }
        }

        static void Deliver(List<Msg> line)
        {
            for (int i = 0; i < line.Count; i++) if (line[i].at <= Time.time) { var m = line[i]; line.RemoveAt(i--); m.act(); }
        }

        void Step()
        {
            Time.deltaTime = Frame;
            Time.time = Time.unscaledTime = Time.time + Frame;
            Deliver(up);
            if (phase == "release" && Time.time >= strikesAt)
            {
                phase = "strike"; Strikes++; readyAt = strikesAt + Rest; TellAttack();
                if (waiting) { waiting = false; Begin(Time.time); }
            }
            Deliver(down);
            if (walksFirst) { Walk.Invoke(player, null); Play.Invoke(encounter, null); }
            else { Play.Invoke(encounter, null); Walk.Invoke(player, null); }
            Read();
            Input.down.Clear();
        }

        public void Run(float seconds) { for (int n = (int)Math.Round(seconds / Frame); n > 0; n--) Step(); }
        public void Press(KeyCode key) { Input.held.Add(key); Input.down.Add(key); }
        public void Release(KeyCode key) { Input.held.Remove(key); }
        public void Tap(KeyCode key) { Press(key); Run(Frame * 2); Release(key); Run(Frame); }
        /// Frame by frame until the recovery is over here; how long that took.
        public float Recover() { float from = Time.time; while (Winded && Time.time < from + 5) Run(Frame); return Time.time - from; }
    }

    // A press right after the recovery: it carries the very number the server
    // waits for, and the server takes it as that action.
    static void First(Game g, KeyCode key, int kind, string what)
    {
        int sent = g.Sent.Count, taken = g.Taken.Count;
        uint next = g.NextNumber;
        g.Tap(key); g.Run(.12f);
        Expect(g.Sent.Count == sent + 1 && g.Sent[sent].Key == kind && g.Sent[sent].Value == next,
            what + ": the first press after the recovery carries the server's next number, " + next +
            (g.Sent.Count > sent ? " (got " + g.Sent[sent].Value + ")" : " (nothing sent)"));
        Expect(g.Taken.Count == taken + 1 && g.Taken[taken] == kind, what + ": and the server takes it");
        Expect(g.Refused == 0 && g.Stray == 0, what + ": none refused (" + g.Refused + "), none out of order (" + g.Stray + ")");
    }

    static void Cases(bool walksFirst)
    {
        string order = walksFirst ? " [walks, then attacks]" : " [attacks, then walks]";

        // Without a sprint: a held click keeps swinging, every press in order.
        var plain = new Game("sword", walksFirst);
        plain.Press(Click); plain.Run(2.5f); plain.Release(Click); plain.Run(1);
        Expect(plain.Strikes >= 4 && plain.Refused == 0 && plain.Stray == 0 && !plain.Winded, "no sprint: a held click keeps swinging" + order + " (" + plain.Strikes + ")");

        // A click held from before the sprint, through it and the recovery.
        var held = new Game("sword", walksFirst);
        held.Press(Click); held.Run(1.1f);
        Expect(held.Strikes >= 1, "held click: it was swinging" + order);
        held.Press(Shift); held.Run(.15f);
        int sent = held.Sent.Count, strikes = held.Strikes;
        held.Run(1);
        Expect(held.Winded && held.Sprints > 10, "held click: sprinting" + order);
        held.Release(Shift);
        float took = held.Recover();
        Expect(took > .3f && took < .5f, "held click: the recovery is about .35 s" + order + " (" + took + ")");
        held.Run(1.5f);
        Expect(held.Sent.Count == sent && held.Strikes == strikes, "held click: nothing sent or swung while sprinting, recovering, or after it with the same click" + order + " (" + (held.Sent.Count - sent) + ")");
        held.Release(Click); held.Run(.05f);
        First(held, Click, WindUp, "held click" + order);
        held.Run(1);
        Expect(held.Strikes == strikes + 1, "held click: the new click swings once" + order);

        // Each press during the sprint and during the recovery, many times over
        // and one held at its end, then the first real one.
        foreach (var way in new[] {
            new { name = "click", weapon = "sword", key = Click, kind = WindUp },
            new { name = "bow", weapon = "bow", key = Click, kind = Shoot },
            new { name = "wand", weapon = "wand", key = Click, kind = Shoot },
            new { name = "bash", weapon = "sword", key = B, kind = Bash },
            new { name = "bash with a bow", weapon = "bow", key = B, kind = Bash } })
        {
            string what = way.name + order;
            var g = new Game(way.weapon, walksFirst);
            First(g, way.key, way.kind, way.name + " before any sprint" + order);
            g.Run(.7f);
            int before = g.Sent.Count;
            g.Press(Shift); g.Run(.15f);
            for (int i = 0; i < 8; i++) { g.Tap(way.key); g.Run(.05f); }
            g.Release(Shift);
            // The key is up: the last sprinting tick may still be on its way.
            for (int i = 0; i < 3; i++) { g.Tap(way.key); g.Run(.03f); }
            Expect(g.Winded, what + ": still recovering");
            g.Press(way.key); g.Recover(); g.Run(.3f); g.Release(way.key); g.Run(.05f);
            Expect(g.Sent.Count == before, what + ": nothing sent or numbered from the sprint to the recovery's end (" + (g.Sent.Count - before) + ")");
            First(g, way.key, way.kind, what);

            // A press late in the recovery, and the real one the moment it is
            // over: too soon for a number lost to the first to be given back
            // (PrototypeNightSequence waits half a second).
            var late = new Game(way.weapon, walksFirst);
            late.Press(Shift); late.Run(.4f); late.Release(Shift); late.Run(.2f);
            late.Tap(way.key);
            Expect(late.Winded && late.Sent.Count == 0, what + ", late in the recovery: nothing sent");
            Expect(late.Recover() < .3f, what + ", late in the recovery: over soon");
            First(late, way.key, way.kind, what + ", at once");
        }

        // Getting up or calling the next foe isn't an attack: it goes, in order.
        var choice = new Game("sword", walksFirst);
        choice.Press(Shift); choice.Run(.4f); choice.Tap(Click);
        choice.Tap(KeyCode.R); choice.Tap(Click); choice.Run(.2f);
        Expect(choice.Count(Choice) == 1 && choice.Taken.Count == 1 && choice.Stray == 0, "a choice made while sprinting is taken" + order);
        choice.Release(Shift); choice.Run(.1f); choice.Recover();
        First(choice, Click, WindUp, "after that choice" + order);

        // A wind-up under way as the sprint starts is given up and never lands.
        var cut = new Game("sword", walksFirst);
        cut.Tap(Click); cut.Run(.05f); cut.Press(Shift); cut.Run(.8f); cut.Release(Shift); cut.Run(1);
        Expect(cut.Strikes == 0 && cut.Stray == 0, "a sprint gives up a wind-up" + order + " (" + cut.Strikes + ")");
        First(cut, Click, WindUp, "after a wind-up given up" + order);

        // A held shield goes up again by itself once recovered.
        var guard = new Game("sword", walksFirst);
        guard.Press(Block); guard.Run(.3f);
        int ups = guard.GuardUps;
        Expect(ups > 0, "guard: up" + order);
        guard.Press(Shift); guard.Run(.15f); ups = guard.GuardUps; guard.Run(.6f);
        Expect(guard.GuardUps == ups, "guard: not raised while sprinting" + order);
        guard.Release(Shift); guard.Run(.1f); guard.Recover(); guard.Run(.6f);
        Expect(guard.GuardUps > ups, "guard: up again after the recovery" + order);

        // A server with no sprint: Shift changes nothing.
        var old = new Game("sword", walksFirst, sprints: false);
        old.Press(Shift); old.Press(Click); old.Run(1.5f);
        Expect(old.Sprints == 0 && old.Strikes >= 2 && old.Stray == 0, "no sprint rule: Shift changes nothing" + order);
    }

    static int Main()
    {
        // Unity runs the two scripts in either order.
        Cases(true);
        Cases(false);
        if (failures > 0) return 1;
        Console.WriteLine("Sprint checks passed: a held click, a bow, a wand and a bash send nothing and use up no number while sprinting or recovering, and the first press after it is the server's next number and is taken.");
        return 0;
    }
}
