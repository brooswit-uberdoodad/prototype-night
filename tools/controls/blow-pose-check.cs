using System;
using PrototypeNight;
class BlowPoseCheck
{
    static void Must(bool yes,string why) { if(!yes) throw new Exception(why); }
    static void Main()
    {
        var p=new BlowPoseState();
        Must(p.For("mount")==null && p.HandOf(0)==null,"a mount is not a human attack");
        var r=p.For("main"); var l=p.For("off");
        r.Begin(1,4,"fists",0,.07f,.23f); l.Begin(2,5,"knife",.04f,.07f,.23f);
        Must(p.HandOf(4)==false && p.HandOf(5)==true,"actual selected hands");
        Must(r.On(.05f) && l.On(.05f),"overlapping independent limbs");
        Must(r.Weight(.07f)>.98f && r.Weight(.29f)<.02f,"quick extension and slower recovery");
        r.End(1,"hit",.07f); l.End(2,"miss",.08f);
        Must(r.Recoil(.07f)>.99f && l.Recoil(.08f)==0,"contact-only recoil");
        l.Begin(3,6,"knife",.12f,.07f,.23f); l.End(2,"blocked",.13f);
        Must(l.On(.15f) && l.Recoil(.15f)==0 && p.HandOf(6)==true,"late previous result cannot affect newer swing");
        l.Begin(3,6,"knife",.15f,.07f,.23f); Must(l.began==.12f,"duplicate begin is not a restart");
        l.End(3,"",.16f); Must(!l.On(.17f),"interrupted cue stops immediately");
        // Immediate server result still shows a short real kick or shield bash.
        p.Kick.Begin(4,0,"kick",1,.075f,.27f); p.Kick.End(4,"wall",1);
        p.Shield.Begin(5,0,"shield",1,.055f,.19f); p.Shield.End(5,"blocked",1);
        Must(p.Kick.On(1.05f) && p.Shield.On(1.05f) && p.Kick.Recoil(1.01f)>0,"same-frame beginning/end still shows the cue");
        Must(!p.Kick.On(1.36f) && !p.Shield.On(1.26f),"no lingering kick or bash");
        p.Clear(); Must(!r.On(.085f) && !l.On(.15f) && p.HandOf(4)==null,"room clear resets all limbs");
        r.Begin(1,4,"fists",2,.07f,.23f); Must(r.On(2.01f),"same sequence after reconnect can be new");
        Console.WriteLine("PASS independent blow pose timing, limb selection, stale/duplicate cue, hit/miss/interrupt and reconnect");
    }
}
