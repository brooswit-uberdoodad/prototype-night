// Riding, key by key: the real PrototypeNightEncounter, with the engine's real
// StaticVoidRoomSession and StaticVoidFirstPerson, against a small model of the
// world server with one ridable in it. T asks for the one beside the player and
// nothing else, with the server's next action number; up there W still walks and
// the left button launches (a catapult) or swings (a beast); T gets off; and the
// goals are told once what that ride came to. And on foot, Y held gathers a stroke
// at a time, no sooner than the server takes the next. Run with
// tools/controls/ride-check.sh ENGINE_CHECKOUT.
using System;
using System.Collections.Generic;
using System.Reflection;
using System.Runtime.InteropServices;
using PrototypeNight;
using StaticVoid;
using UnityEngine;

static class RideCheck
{
    [DllImport("libbridge.so")] static extern int sent_count();
    [DllImport("libbridge.so")] static extern int sent_kind(int i);
    [DllImport("libbridge.so")] static extern uint sent_number(int i);
    const int Tick = 1, WindUp = 5, Shoot = 6, Mount = 8, Dismount = 9, Gather = 10;
    const KeyCode T = PrototypeNightControls.Ride, Y = PrototypeNightControls.Gather, Click = PrototypeNightControls.Attack;
    const BindingFlags Hidden = BindingFlags.NonPublic | BindingFlags.Instance;
    static int failures;
    static void Expect(bool ok, string what) { if (!ok) { Console.Error.WriteLine("FAIL " + what); failures++; } }

    sealed class Game
    {
        const float Frame = 1 / 60f;
        readonly StaticVoidRoomSession session = new StaticVoidRoomSession { databaseUri = "wss://host.invalid", world = new StreamedWorld() };
        readonly StaticVoidFirstPerson player = new StaticVoidFirstPerson();
        readonly PrototypeNightEncounter encounter;
        readonly string kind;
        readonly double beside;
        string refuses, phase = "";
        bool up;
        uint acked = 7, attack;
        double x, z, strikesAt = -1;
        int read = sent_count();
        public readonly List<int> Sent = new List<int>();
        public int Stray;
        public double Z => z;

        public Game(string kind, double beside, string refuses = "")
        {
            this.kind = kind; this.beside = beside; this.refuses = refuses;
            player.session = session;
            typeof(StaticVoidFirstPerson).GetMethod("Awake", Hidden).Invoke(player, null);
            JsonUtility.Next = new StaticVoidConnectionInfo { identity = "me" };
            session.StaticVoidSession_OnConnected("");
            PrototypeNightEncounter.Attach(session);
            encounter = (PrototypeNightEncounter)GameObject.Added;
            Input.held.Clear(); Input.down.Clear(); Input.vertical = 0;
            PlaytestEvents.Told.Clear();
            session.ApplyItems(new StaticVoidItemsFrame { roomId = session.roomId,
                items = new[] { new StaticVoidItemState { id = "1", def = "sword", owner = "me", slot = "kit0.mainHand" } },
                stances = new[] { new StaticVoidStanceState { identity = "me", roomId = session.roomId, drawn = true } } });
            Move(0); Tell(); Run(.2f);
        }

        void Tell()
        {
            JsonUtility.Next = new StaticVoidRoomSnapshot { roomId = session.roomId, players = new[] {
                new StaticVoidPlayerState { identity = "me", roomId = session.roomId, health = 9, actionSeq = acked } } };
            session.StaticVoidSession_OnSnapshot("");
            session.ApplyRidables(new StaticVoidRidableFrame { roomId = session.roomId,
                kinds = new[] { new StaticVoidRidableKind { kind = "catapult", weapon = "catapult", pace = .75, seat = 1.6, tall = 2.5, health = 10 },
                    new StaticVoidRidableKind { kind = "ember-steed", weapon = "", pace = 1.5, seat = 1.4, tall = 2.4, health = 4 } },
                rows = new[] { new StaticVoidRidable { key = "it", kind = kind, rider = up ? "player:me" : "", refuses = refuses,
                    x = up ? x : beside, z = up ? z : 0, health = 4 } } });
            session.ApplyAttacks(new StaticVoidAttackFrame { roomId = session.roomId,
                rows = new[] { new StaticVoidAttack { target = "player", who = "me", roomId = session.roomId, seq = attack, phase = phase } } });
        }
        void Move(uint n) => session.ApplyMotion(new StaticVoidMotionFrame { roomId = session.roomId,
            rows = new[] { new StaticVoidMotionState { identity = "me", roomId = session.roomId, x = x, z = z, sequence = n } } });

        void Step()
        {
            Time.deltaTime = Frame;
            Time.time = Time.unscaledTime = Time.time + Frame;
            bool news = false;
            for (int count = sent_count(); read < count; read++)
            {
                int what = sent_kind(read); uint n = sent_number(read);
                if (what == Tick)
                {
                    x = Field("x"); z = StaticVoidWalk.Quantize(Field("z"));
                    Move(n); news |= up;
                    continue;
                }
                if (what < 4) continue;
                Sent.Add(what);
                if (n != acked + 1) { Stray++; continue; }
                acked = n; news = true;
                if (what == Mount && refuses == "") up = true;
                if (what == Dismount) up = false;
                if (what == Shoot && up) { attack++; phase = "release"; strikesAt = Time.time + 1.2; }
            }
            if (phase == "release" && Time.time >= strikesAt) { phase = "strike"; news = true; }
            if (news) Tell();
            typeof(PrototypeNightEncounter).GetMethod("Update", Hidden).Invoke(encounter, null);
            typeof(StaticVoidFirstPerson).GetMethod("Update", Hidden).Invoke(player, null);
            Input.down.Clear();
        }
        double Field(string axis) => (double)typeof(StaticVoidFirstPerson).GetField(axis, Hidden).GetValue(player);
        public void Run(float seconds) { for (int n = (int)Math.Round(seconds / Frame); n > 0; n--) Step(); }
        public void Tap(KeyCode key) { Input.held.Add(key); Input.down.Add(key); Run(Frame * 2); Input.held.Remove(key); Run(.1f); }
        public void Hold(KeyCode key, float seconds) { Input.held.Add(key); Run(seconds); Input.held.Remove(key); Run(.1f); }
        public double Walk(float seconds) { double from = z; Input.vertical = 1; Run(seconds); Input.vertical = 0; Run(.2f); return z - from; }
        public string All => string.Join(",", Sent);
    }

    static int Main()
    {
        var g = new Game("catapult", 1.5);
        g.Tap(T);
        Expect(g.All == "8", "T gets on the one beside: " + g.All);
        double gone = g.Walk(1.5f);
        Expect(gone > 3 && gone < 6.2, "W drives it, at its own pace: " + gone + " cells");
        g.Tap(Click); g.Run(1.5f);
        Expect(g.All == "8,6", "the left button launches, whatever is in hand: " + g.All);
        g.Tap(T);
        Expect(g.All == "8,6,9" && g.Stray == 0, "T gets off, and every number was the server's next: " + g.All);
        Expect(string.Join("|", PlaytestEvents.Told) == "ride.ended kind=catapult moved=yes shot=yes", "the goals hear of it once: " + string.Join("|", PlaytestEvents.Told));
        g.Tap(T);
        Expect(g.All == "8,6,9,8" || g.All == "8,6,9", "and on again when it is near: " + g.All);

        var still = new Game("catapult", 1);
        still.Tap(T); still.Tap(Click); still.Run(.3f); still.Tap(T);
        Expect(string.Join("|", PlaytestEvents.Told) == "ride.ended kind=catapult moved=no shot=no", "off before the stone leaves, and nowhere: " + string.Join("|", PlaytestEvents.Told));

        var beast = new Game("ember-steed", 1);
        beast.Tap(T); double ridden = beast.Walk(1.5f); beast.Tap(Click);
        Expect(ridden > 7, "a beast goes faster than anybody walks: " + ridden + " cells");
        Expect(beast.All == "8,5", "and its rider swings their own weapon: " + beast.All);

        foreach (var refused in new[] { "taken", "kept", "locked" })
        {
            var no = new Game("ember-steed", 1, refused);
            no.Tap(T);
            Expect(no.All == "", "nothing is asked of one that is " + refused + ": " + no.All);
        }
        var far = new Game("catapult", 5);
        far.Tap(T);
        Expect(far.All == "", "nor of one out of reach: " + far.All);

        var hands = new Game("catapult", 50);
        hands.Hold(Y, 2);
        Expect(hands.All == "10,10,10" && hands.Stray == 0, "Y held for 2 seconds is a stroke every 0.9, each with the server's next number: " + hands.All);
        hands.Tap(Y);
        Expect(hands.All == "10,10,10", "and another press right after it is no stroke sooner: " + hands.All);
        hands.Run(1); hands.Tap(Click);
        Expect(hands.All == "10,10,10,5" && hands.Stray == 0, "a swing after it has the next number: " + hands.All);
        PrototypeNightPointerLock.Captured = false; hands.Run(1); hands.Hold(Y, 1); PrototypeNightPointerLock.Captured = true;
        Expect(hands.All == "10,10,10,5", "without the pointer it gathers nothing: " + hands.All);

        if (failures > 0) return 1;
        Console.WriteLine("Ride checks passed: T gets on what is beside the player and free, W drives it, the left button launches its stone or swings, T gets off, and the goals are told once; Y held gathers a stroke at a time.");
        return 0;
    }
}
