// Compile with the real generator + session contracts and the replay LAN defines.
using System;
using PrototypeNight;
using StaticVoid;

class TestDungeonTrail
{
    static void Check(bool ok, string message)
    {
        if (!ok) throw new Exception(message);
    }

    static void Main()
    {
        const int seed = 20261214;
        var layout = SeededDungeonGenerator.Generate(seed,24,24,6);
        var trail = new DungeonTrail(layout);
        var other = new DungeonTrail(layout);
        var slime = new StaticVoidEntityState { x=16,y=5,health=3 };
        Check(trail.Observe(seed,7,5,false) && trail.NewChamber, "first room");
        string start = trail.Place;
        other.Observe(seed,16,5,false);
        Check(other.Place != start && trail.Objective(slime) == "Find the slime", "no unvisited landmark");
        trail.Observe(seed,7,5,false);
        Check(!trail.NewChamber && trail.Discovered == 1, "duplicate");
        for (int x=8;x<=15;x++) {
            trail.Observe(seed,x,5,false);
            if (x == 13) Check(trail.Place == "Passage" && trail.Discovered == 1, "narrow corridor");
        }
        Check(trail.Place == other.Place && trail.Discovered == 2, "stable names across players");
        Check(trail.Objective(slime) == "Hunt the slime here", "known goal");
        Check(trail.ReturnHint(90,slime) == "Backtrack: behind" &&
              trail.ReturnHint(270,slime) == "Backtrack: ahead" &&
              trail.ReturnHint(0,slime) == "Backtrack: left", "camera-relative");
        slime.x=14;
        Check(trail.ReturnHint(90,slime) == "Trail blocked", "occupied route");
        slime.x=16;
        for(int x=14;x>=7;x--) trail.Observe(seed,x,5,false);
        Check(trail.Place == start && trail.Discovered == 2 && !trail.NewChamber &&
              trail.ReturnHint(0,slime) == "Trail start", "no double count or trail loop");
        Check(trail.Objective(slime) == "Hunt: "+other.Place, "rediscovered destination");
        trail.Observe(seed,8,6,false);
        Check(trail.ReturnHint(0,slime) == "Backtrack: back-left", "legal diagonal");
        trail.Observe(seed,7,5,true);
        Check(trail.ReturnHint(0,slime) == "Trail start" && trail.Discovered == 2, "recovery");
        trail.Observe(seed,11,8,false);
        Check(trail.ReturnHint(0,slime) == "Trail start", "gap");
        trail.Observe(seed,10,7,false); // wall, not a visited tile
        Check(trail.Discovered == 0, "bad position");
        trail.Observe(seed,11,11,false);
        trail.Observe(seed,10,12,false);
        Check(trail.ReturnHint(0,slime) == "Trail start", "corner cut");
        slime.health=0;
        Check(trail.Objective(slime) == "Explore or replay", "no stale hunt");
        Check(!trail.Observe(7319,7,5,false) && trail.Discovered==0, "wrong seed");
        Console.WriteLine("PASS real seeded chambers, discovery, objective masking, legal backtracking, resets and gaps");
    }
}
