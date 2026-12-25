using System;
using PrototypeNight;
using StaticVoid;

static class DayCycleCheck
{
    static void Need(bool b, string label) { if (!b) throw new Exception(label); }
    static bool Close(double a,double b,double e=1e-5) => Math.Abs(a-b)<e;
    static double Mic(double hour) => hour*60*1e6;
    public static void Main()
    {
        Need(Close(PrototypeNightDayCycle.DaySeconds,1440),"24 real minutes");
        Need(Close(PrototypeNightDayCycle.Hour(Mic(25)),1),"wrap");
        Need(Close(PrototypeNightDayCycle.Hour(-Mic(1)),23),"negative wrap");
        // Join now, reconnect after 90 seconds. Another client joins with a different monotonic origin.
        var a=new ServerClock(); var b=new ServerClock(); double stamp=1700000000000000;
        a.Hear(stamp,4); b.Hear(stamp+90e6,906);
        Need(Close(a.At(100),b.At(912)),"same server time despite different local uptime");
        Need(Close(PrototypeNightDayCycle.Hour(a.At(100)),PrototypeNightDayCycle.Hour(b.At(912))),"same phase across joins");
        a.Forget(); a.Hear(stamp+96e6,101); Need(Close(a.At(101),b.At(912)),"reconnect same phase");
        var paused = new ServerClock(); paused.Hear(Mic(24)-2e6,40);
        Need(Close(PrototypeNightDayCycle.Hour(paused.At(42)),0),"background elapsed crosses midnight exactly");
        Need(Close(PrototypeNightDayCycle.Hour(paused.At(102)),1),"phase continues while inactive");
        var night=PrototypeNightDayCycle.At(Mic(0)); var dawn=PrototypeNightDayCycle.At(Mic(6));
        var day=PrototypeNightDayCycle.At(Mic(12)); var dusk=PrototypeNightDayCycle.At(Mic(18));
        Need(night.y<-.95 && day.y>.95 && Math.Abs(dawn.y)<1e-5 && Math.Abs(dusk.y)<1e-5,"sun path");
        Need(night.stars==1 && day.stars==0 && night.moon>0 && day.sun>0,"night/day lighting");
        Need(night.ambient>=.4 && day.ambient>night.ambient,"night remains readable");
        Need(dawn.horizon.r>dawn.horizon.b && dusk.horizon.r>dusk.horizon.b && day.horizon.b>day.horizon.r,"dawn/day/dusk hue");
        var prev=night;
        for(int s=1;s<=1440;s++) {
            var f=PrototypeNightDayCycle.At(s*1e6);
            Need(f.ambient>=.4 && f.ambient<=.7 && f.sun>=0 && f.moon>=0,"safe light range");
            Need(Close(f.x*f.x+f.y*f.y+f.z*f.z,1),"normalized sun direction");
            Need(Math.Abs(prev.horizon.r-f.horizon.r)<.02 && Math.Abs(prev.zenith.b-f.zenith.b)<.02 && Math.Abs(prev.sun-f.sun)<.02,"smooth phase transitions and midnight");
            prev=f;
        }
        Need(Close(night.horizon.r,prev.horizon.r)&&Close(night.y,prev.y)&&Close(night.stars,prev.stars),"exact full-cycle wrap");
        Console.WriteLine("PASS 24-minute cycle, all 1440 real seconds, smooth wrap, phase matching, reconnect and night readability");
    }
}
