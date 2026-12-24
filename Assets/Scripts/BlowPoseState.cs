using System;

namespace PrototypeNight
{
    // Pure presentation state. Every limb receives its own server cue and
    // duration; an old result cannot truncate a newer blow on that limb.
    public sealed class BlowPoseState
    {
        public sealed class Limb
        {
            public uint seq, swing;
            public string weapon, outcome;
            public float began, active, recover, ended;
            public bool live;
            public void Begin(uint id, uint cut, string item, float now, float a, float r)
            {
                if (live && seq == id) return;
                seq=id; swing=cut; weapon=item; outcome=null; began=now;
                active=Math.Max(.001f,a); recover=Math.Max(.001f,r); ended=-1; live=true;
            }
            public bool On(float now) => live && now>=began && now-began<active+recover && (ended<0 || !string.IsNullOrEmpty(outcome));
            public void End(uint id,string result,float now)
            { if(live && seq==id && ended<0) { ended=now; outcome=result; } }
            public float Weight(float now)
            {
                if(!On(now)) return 0;
                float t=now-began;
                return t<active ? .25f+.75f*Smooth(t/active) : 1-Smooth((t-active)/recover);
            }
            public float Recoil(float now) => On(now) && ended>=0 && (outcome=="hit" || outcome=="kill" || outcome=="blocked" || outcome=="wall")
                ? 1-Clamp((now-ended)/.105f) : 0;
            static float Clamp(float x) => Math.Max(0,Math.Min(1,x));
            static float Smooth(float x) { x=Clamp(x); return x*x*(3-2*x); }
        }
        public readonly Limb Main=new Limb(), Off=new Limb(), Kick=new Limb(), Shield=new Limb();
        public Limb For(string part) => part=="main"?Main:part=="off"?Off:part=="kick"?Kick:part=="shield"?Shield:null;
        public bool? HandOf(uint swing) => swing==0 ? (bool?)null : Off.live && Off.swing==swing ? true : Main.live && Main.swing==swing ? false : (bool?)null;
        public void Clear() { Main.live=Off.live=Kick.live=Shield.live=false; }
    }
}
