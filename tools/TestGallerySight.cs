// Pure HUD check. The paired Node test compares this matrix with primaryAction.
using System;
using StaticVoid;
using PrototypeNight;

class TestGallerySight
{
    static void Main()
    {
        var map = SeededDungeonGenerator.Generate(20262426,24,24,6);
        var trail = new DungeonTrail(map);
        var player = new StaticVoidPlayerState { roomId="alpha",health=3,loadout=2,equipment="Bow",x=9,y=11 };
        var target = new StaticVoidEntityState { roomId="alpha",health=4,x=10,y=11 };
        Action quiet = () => {
            if (trail.RangedWarning(player,target) != null) throw new Exception("unexpected warning");
        };
        player.health = 0; quiet(); player.health = 3;
        target.health = 0; quiet(); target.health = 4;
        target.roomId = "beta"; quiet(); target.roomId = "alpha";
        player.equipment = "Knife"; quiet();
        player.loadout = 1; player.equipment = "Sword"; quiet();
        player.loadout = 3; player.equipment = "Burst"; quiet();
        for (uint role=2;role<=3;role++) {
            player.loadout=role; player.equipment=role==2 ? "Bow" : "Spark";
            for (int a=0;a<map.Walkable.Length;a++) {
                if (!map.Walkable[a]) continue;
                player.x=a%map.Width; player.y=a/map.Width;
                for (int b=0;b<map.Walkable.Length;b++) {
                    if (a==b || !map.Walkable[b]) continue;
                    target.x=b%map.Width; target.y=b/map.Width;
                    string hint=trail.RangedWarning(player,target);
                    Console.WriteLine("{0},{1},{2},{3}",role,a,b,hint==null?"clear":
                        hint.StartsWith("Wall")?"wall":hint.StartsWith("Too close")?"close":
                        hint.StartsWith("Out of range")?"far":"unexpected");
                }
            }
        }
    }
}
