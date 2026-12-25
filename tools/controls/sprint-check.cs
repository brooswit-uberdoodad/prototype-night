// Sprinting and the attack inputs, frame by frame: the real
// PrototypeNightEncounter, with the engine's real StaticVoidRoomSession and
// StaticVoidFirstPerson, against a model of the world server that takes only
// the exact next action number and refuses attacks while the player sprints
// and for the recovery after it. A held click, a bow shot, a bash and a guard
// must send nothing and use up no number meanwhile, and the first press after
// it must carry the server's next number and be taken. A melee button still
// down as the recovery ends swings on by itself; one let go, or lost to a
// panel, the pointer, focus, a death or another weapon, doesn't. 50 ms each way, 60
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
    // The panel's words for a click with a crossbow in hand, by what the server says of it.
    static void Prompts()
    {
        var g = new Game("crossbow", true);
        Expect(g.Prompt == "Left click to shoot", "a server without loading shoots at once");
        Func<string, bool, bool, string> told = (weapon, loading, loaded) => { g.Loading(weapon, loading, loaded); return g.Prompt; };
        Expect(told("crossbow", false, false) == "Left click to load", "it has to be loaded first");
        Expect(told("crossbow", true, false).StartsWith("Loading"), "it is being loaded");
        Expect(told("crossbow", false, true).StartsWith("Loaded"), "it is loaded");
        Expect(told("other", false, false) == "Left click to shoot", "what the server says of another weapon isn't said of this one");
        int sent = g.Count(Shoot);
        g.Loading("crossbow", false, false); g.Tap(Click); g.Run(.3f);
        Expect(g.Count(Shoot) == sent + 1, "the click that loads is a shot like any other to the server");
    }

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
        string weapon;
        uint health = 100;
        bool blocking;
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
                new StaticVoidPlayerState { identity = "me", roomId = session.roomId, health = health, actionSeq = acked } } };
            session.StaticVoidSession_OnSnapshot("");
        }
        void Items(bool blocking) { this.blocking = blocking; session.ApplyItems(new StaticVoidItemsFrame { roomId = session.roomId,
            items = off == "" ? new[] { new StaticVoidItemState { id = "1", def = weapon, owner = "me", slot = "kit0.mainHand" } } :
                new[] { new StaticVoidItemState { id = "1", def = weapon, owner = "me", slot = "kit0.mainHand" },
                new StaticVoidItemState { id = "2", def = off, owner = "me", slot = "kit0.offHand" } },
            stances = new[] { new StaticVoidStanceState { identity = "me", roomId = session.roomId, activeKit = armedSelected ? 0u : 1u,
                drawn = !forcedDisarm, handsFree = !armedSelected, twoHanded = armedSelected && twoHanded, blocking = blocking } } }); }
        string off = "shield";
        bool armedSelected = true, twoHanded, forcedDisarm;
        /// Kit 0 contains the weapon(s); Kit 1 is deliberately empty. Temporary
        /// disarm is not the same as choosing the empty kit.
        public void Hands(string offhand, bool both = false, bool armed = true, bool forced = false) { off = offhand; twoHanded = both; armedSelected = armed; forcedDisarm = forced; Items(false); Run(.1f); }
        void Row(double x, double z, uint sequence) => session.ApplyMotion(new StaticVoidMotionFrame { roomId = session.roomId,
            rows = new[] { new StaticVoidMotionState { identity = "me", roomId = session.roomId, x = x, z = z, sequence = sequence } } });
        void Attack(uint seq, string phase) => session.ApplyAttacks(new StaticVoidAttackFrame { roomId = session.roomId,
            rows = new[] { new StaticVoidAttack { target = "player", who = "me", roomId = session.roomId, seq = seq, phase = phase } } });

        public string Prompt => (string)typeof(PrototypeNightEncounter).GetProperty("ShootPrompt", Hidden).GetValue(encounter);
        public void Loading(string weapon, bool loading, bool loaded) => session.ApplyLoading(new StaticVoidLoadingFrame {
            rows = new[] { new StaticVoidLoading { weapon = weapon, part = .4, takes = 2.1e6, cools = 3e5, loading = loading, loaded = loaded } } });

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
        /// What takes a held attack away, and gives it back.
        public void Draw(string other) { weapon = other; Items(blocking); }
        public void Health(uint now) { health = now; Snapshot(Acked); }
        public void Focus(bool on) => typeof(PrototypeNightEncounter).GetMethod("OnApplicationFocus", Hidden).Invoke(encounter, new object[] { on });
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

    // A button still down as the recovery ends: one press by itself, with the
    // server's next number, taken at once, and it lands.
    static void Resumes(Game g, int sent, string what)
    {
        int strikes = g.Strikes;
        uint next = g.NextNumber;
        g.Run(.12f);
        Expect(g.Sent.Count == sent + 1 && g.Sent[sent].Key == WindUp && g.Sent[sent].Value == next,
            what + ": swings on by itself once, with the server's next number, " + next + " (sent " + (g.Sent.Count - sent) + ")");
        g.Run(.3f);
        Expect(g.Strikes == strikes + 1 && g.Refused == 0 && g.Stray == 0, what + ": and it lands");
    }

    static void Cases(bool walksFirst)
    {
        string order = walksFirst ? " [walks, then attacks]" : " [attacks, then walks]";

        // Without a sprint: a held click keeps swinging, every press in order.
        var plain = new Game("sword", walksFirst);
        plain.Press(Click); plain.Run(2.5f); plain.Release(Click); plain.Run(1);
        Expect(plain.Strikes >= 4 && plain.Refused == 0 && plain.Stray == 0 && !plain.Winded, "no sprint: a held click keeps swinging" + order + " (" + plain.Strikes + ")");

        // A click held from before the sprint, through it and the recovery: it
        // swings on by itself, from the server's next number.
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
        Expect(held.Sent.Count <= sent + 1 && held.Strikes == strikes, "held click: nothing swung while sprinting or recovering" + order);
        Resumes(held, sent, "held click" + order);
        int swings = held.Strikes;
        held.Run(2);
        Expect(held.Strikes >= swings + 3 && held.Refused == 0 && held.Stray == 0, "held click: and it keeps swinging" + order + " (" + (held.Strikes - swings) + ")");
        held.Release(Click); held.Run(.8f); strikes = held.Strikes; held.Run(1);
        Expect(held.Strikes == strikes, "held click: letting go stops it" + order);

        // Clicked during the sprint, or during the recovery, and never let go.
        foreach (bool recovering in new[] { false, true })
        {
            string what = "clicked while " + (recovering ? "recovering" : "sprinting") + " and still held" + order;
            var g = new Game("sword", walksFirst);
            g.Press(Shift); g.Run(.4f);
            if (recovering) { g.Release(Shift); g.Run(.15f); }
            g.Press(Click); g.Run(.05f); g.Release(Shift);
            Expect(g.Winded && g.Sent.Count == 0, what + ": nothing sent yet");
            g.Recover();
            Resumes(g, 0, what);
        }

        // Let go just before the recovery ends: nothing, then or later. So does
        // one that is down again only as a tap.
        foreach (bool tapped in new[] { false, true })
        {
            string what = "a held click let go during the recovery" + (tapped ? ", then tapped" : "") + order;
            var g = new Game("sword", walksFirst);
            g.Press(Click); g.Run(1.1f); g.Press(Shift); g.Run(.5f);
            int before = g.Sent.Count, landed = g.Strikes;
            g.Release(Shift); g.Run(.15f); g.Release(Click); g.Run(.05f);
            if (tapped) g.Tap(Click);
            Expect(g.Winded, what + ": still recovering");
            g.Recover(); g.Run(1);
            Expect(g.Sent.Count == before && g.Strikes == landed, what + ": nothing sent or swung" + " (" + (g.Sent.Count - before) + ")");
            First(g, Click, WindUp, what);
        }

        // A bow, wand or sling shoots once a click: holding one through it
        // shoots nothing.
        foreach (var bow in new[] { "bow", "longbow", "crossbow", "scattergun", "staff", "wand", "greatstaff", "greatwand", "sling" })
        {
            var g = new Game(bow, walksFirst);
            g.Press(Click); g.Run(.3f); g.Press(Shift); g.Run(.4f);
            Expect(g.Count(Shoot) == 1, "held " + bow + ": one shot" + order);
            g.Release(Shift); g.Run(.1f); g.Recover(); g.Run(1.5f);
            Expect(g.Sent.Count == 1, "held " + bow + ": no other shot after the recovery" + order + " (" + g.Sent.Count + ")");
            g.Release(Click); g.Run(.05f);
            First(g, Click, Shoot, "held " + bow + order);
        }

        // The same losses that end a held attack end one waiting out a sprint,
        // though the button never comes up, and whether or not it is over
        // before the recovery is. Only a new click swings again.
        var losses = new[] {
            new { name = "focus", lose = (Action<Game>)(g => g.Focus(false)), back = (Action<Game>)(g => g.Focus(true)) },
            new { name = "the pointer", lose = (Action<Game>)(g => PrototypeNightPointerLock.Captured = false), back = (Action<Game>)(g => PrototypeNightPointerLock.Captured = true) },
            new { name = "a panel", lose = (Action<Game>)(g => PrototypeNightPointerLock.PanelOpen = true), back = (Action<Game>)(g => PrototypeNightPointerLock.PanelOpen = false) },
            new { name = "a death", lose = (Action<Game>)(g => g.Health(0)), back = (Action<Game>)(g => g.Health(100)) },
            new { name = "another kit", lose = (Action<Game>)(g => g.Draw("axe")), back = (Action<Game>)(g => { }) },
            new { name = "another kit and back", lose = (Action<Game>)(g => g.Draw("axe")), back = (Action<Game>)(g => g.Draw("sword")) },
            new { name = "a bow", lose = (Action<Game>)(g => g.Draw("bow")), back = (Action<Game>)(g => g.Draw("sword")) } };
        foreach (var loss in losses)
            foreach (bool sprinting in new[] { true, false })
                foreach (bool brief in new[] { true, false })
                {
                    string what = "held, then " + loss.name + " while " + (sprinting ? "sprinting" : "recovering") + (brief ? ", briefly" : ", past the end") + order;
                    var g = new Game("sword", walksFirst);
                    g.Press(Click); g.Run(1.1f); g.Press(Shift); g.Run(.4f);
                    if (!sprinting) { g.Release(Shift); g.Run(.12f); }
                    int before = g.Sent.Count;
                    loss.lose(g); g.Run(.05f);
                    Expect(g.Winded, what + ": before it is over");
                    if (brief) loss.back(g);
                    g.Release(Shift); g.Run(.02f); g.Recover(); g.Run(.3f);
                    if (!brief) loss.back(g);
                    g.Run(1);
                    Expect(g.Sent.Count == before, what + ": nothing sent though still held (" + (g.Sent.Count - before) + ")");
                    g.Release(Click); g.Run(.05f);
                    First(g, Click, WindUp, what);
                }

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
            // A melee click held past the end swings on (above); the others don't.
            if (way.kind == WindUp) { g.Tap(way.key); g.Recover(); g.Run(.3f); }
            else { g.Press(way.key); g.Recover(); g.Run(.3f); g.Release(way.key); g.Run(.05f); }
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

        // The right button kicks, once a click, with a free off hand only.
        foreach (var hand in new[] {
            new { name = "a sword alone", off = "", both = false, armed = true, forced = false, kicks = 1 },
            new { name = "an empty kit selected", off = "shield", both = false, armed = false, forced = false, kicks = 1 },
            new { name = "a shield", off = "shield", both = false, armed = true, forced = false, kicks = 0 },
            new { name = "a disarmed shield kit", off = "shield", both = false, armed = true, forced = true, kicks = 0 },
            new { name = "a second blade", off = "knife", both = false, armed = true, forced = false, kicks = 0 },
            new { name = "both hands on the weapon", off = "", both = true, armed = true, forced = false, kicks = 0 } })
        {
            var g = new Game("sword", walksFirst);
            g.Hands(hand.off, hand.both, hand.armed, hand.forced);
            g.Press(Block); g.Run(.5f); g.Release(Block); g.Run(.2f);
            Expect(g.Count(Bash) == hand.kicks && g.Stray == 0, "right click with " + hand.name + ": " + g.Count(Bash) + " kicks" + order);
            Expect(g.GuardUps > 0 == (hand.off == "shield" && hand.armed && !hand.forced), "right click with " + hand.name + ": the shield" + order);
        }

        // An empty selected kit gives free hands that punch.
        var bare = new Game("sword", walksFirst);
        bare.Hands("", false, false);
        First(bare, Click, WindUp, "bare hands" + order);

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
        Prompts();
        if (failures > 0) return 1;
        Console.WriteLine("Sprint checks passed: a held click, a bow, a wand and a bash send nothing and use up no number while sprinting or recovering, and the first press after it is the server's next number and is taken. A melee button still held as the recovery ends swings on; one let go or lost doesn't. The panel says whether a click loads a crossbow or shoots it.");
        return 0;
    }
}
