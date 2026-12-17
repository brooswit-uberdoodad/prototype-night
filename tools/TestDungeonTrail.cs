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
#if PROTOTYPE_NIGHT_SPLIT_GALLERY
        var gallery = new DungeonTrail(SeededDungeonGenerator.Generate(20262426,24,24,6));
        Check(gallery.Observe(20262426,9,11,false), "late join");
        var room = new StaticVoidEntityState { x=10,y=11,health=0,objective=3 };
        Check(gallery.Objective(room) == "North loop complete!", "room credit without local trail");
        Check(trail.Objective(room) == "Explore or replay", "not a gallery");
        room.objective = 0;
        string[] goals = { "Loop: head north from start", "Loop: cross east", "Loop: south to junction" };
        for (uint n=0;n<3;n++) {
            room.objective = n;
            Check(gallery.Objective(room) == goals[n], "next gate");
        }
        gallery.Observe(20262426,19,11,false);
        Check(gallery.Objective(room) == goals[2], "no local completion");
        room.health = 4;
        room.objective = 0;
        Check(!gallery.Objective(room).Contains("oop"), "return to fight");
        Console.WriteLine("PASS Split Gallery objective text, late join, no local completion, replay");
        room.health = 0;
        var partner = new DungeonTrail(SeededDungeonGenerator.Generate(20262426,24,24,6));
        Check(partner.Observe(20262426,8,10,false), "stationary peer");
        gallery.Clear();
        for (int y=11;y<=15;y++) {
            Check(gallery.Observe(20262426,9,y,false), "north approach");
            Check(gallery.GalleryHint(90,room) == "Loop: North (left)", "initial east facing");
        }
        room.objective = 1;
        Check(gallery.Observe(20262426,9,16,false), "first checkpoint");
        Check(gallery.GalleryHint(0,room) == "Loop: North 1 tile (ahead)", "do not send east too early");
        Check(partner.GalleryHint(0,room) == goals[1], "peer off route sees party goal only");
        for (int x=9;x<=18;x++) {
            Check(gallery.Observe(20262426,x,17,false), "east passage");
            Check(gallery.GalleryHint(0,room) == "Loop: East (right)", "turn east");
        }
        string[] directions = { "right","ahead-right","ahead","ahead-left","left","back-left","behind","back-right" };
        for (int i=0;i<8;i++)
            Check(gallery.GalleryHint(i*45,room) == "Loop: East (" + directions[i] + ")", "yaw sector");
        room.objective = 2;
        for (int y=17;y>=12;y--) {
            Check(gallery.Observe(20262426,19,y,false), "south passage");
            Check(gallery.GalleryHint(90,room) == "Loop: South (right)", "turn south");
        }
        Check(gallery.Observe(20262426,19,11,false), "junction");
        Check(gallery.GalleryHint(180,room) == goals[2], "arrival alone grants nothing");
        room.objective = 3;
        Check(gallery.GalleryHint(180,room) == "North loop complete!" &&
            partner.GalleryHint(90,room) == "North loop complete!", "confirmed completion for both");
        room.health = 4;
        room.objective = 0;
        Check(gallery.GalleryHint(0,room) == gallery.Objective(room), "combat clears navigation");
        Console.WriteLine("PASS camera-relative gallery turns, through-passage, stationary peer, confirmed completion and replay");
#endif
    }
}
