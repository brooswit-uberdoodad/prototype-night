using System;
using StaticVoid;
using UnityEngine;

namespace PrototypeNight
{
    // First-person presentation only. The server's blow sequence selects the
    // limb; neither the animation nor an input prediction can cause a hit.
    [DefaultExecutionOrder(90)]
    public sealed class PrototypeNightBlowPose : MonoBehaviour
    {
        readonly BlowPoseState poses = new BlowPoseState();
        BlowPoseState.Limb main => poses.Main;
        BlowPoseState.Limb off => poses.Off;
        BlowPoseState.Limb kick => poses.Kick;
        BlowPoseState.Limb shield => poses.Shield;
        StaticVoidRoomSession session;
        VoxelCharacter rig;
        GameObject leg;
        Transform shin, foot;
        MeshFilter shoe;
        string boot;
        uint windSeq;
        string windPart, windWeapon;
        float windStart, windEnd;

        public void Bind(StaticVoidRoomSession next)
        {
            if(session==next) return;
            Unbind(); session=next;
            if(session==null) return;
            session.Blows.Mine+=Blow; session.Blows.Cleared+=Clear; session.AttacksChanged+=Attack;
        }
        void Unbind()
        {
            if(session!=null) { session.Blows.Mine-=Blow; session.Blows.Cleared-=Clear; session.AttacksChanged-=Attack; }
            session=null; Clear();
        }
        void OnDisable() { Unbind(); if(leg!=null) Destroy(leg); leg=null; rig=null; }
        void Clear() { poses.Clear(); windPart=null; windSeq=0; if(leg!=null) leg.SetActive(false); }
        void Blow(BlowEvent e)
        {
            var limb=poses.For(e.part);
            if(limb==null) return; // a mount's own strike is not a human limb
            float now=Time.unscaledTime;
            if(e.stage==BlowEvent.Ended) { limb.End(e.seq,e.outcome,now); return; }
            if(e.stage!=BlowEvent.Begun) return;
            float active=.065f,recover=.23f;
            if(session.TryMeleeTiming(e.weapon,out var t)) { active=Mathf.Clamp(t.ActiveSeconds,.045f,.09f); recover=Mathf.Clamp(t.RecoverySeconds,.14f,.65f); }
            if(e.part==BlowEvent.Kick) { active=.075f; recover=.27f; }
            if(e.part==BlowEvent.Shield) { active=.055f; recover=.19f; }
            limb.Begin(e.seq,e.swing,e.weapon,now,active,recover);
            if(windPart==e.part) windPart=null;
        }
        void Attack(StaticVoidAttackFrame f)
        {
            if(f==null) return;
            if(f.initial) { windPart=null; foreach(var a in f.rows??Array.Empty<StaticVoidAttack>()) if(a.target=="player" && a.who==session.Identity) windSeq=a.seq; return; }
            foreach(var a in f.rows??Array.Empty<StaticVoidAttack>())
            {
                if(a.target!="player" || a.who!=session.Identity) continue;
                if(a.phase=="cancel" || a.phase=="loaded") { if(a.seq==windSeq) windPart=null; continue; }
                if(a.phase!="windup" && a.phase!="release" || a.seq==windSeq || a.side=="shot") continue;
                bool left=a.side=="lr" && (a.weapon=="fists" || !string.IsNullOrEmpty(rig?.Look?.offHand));
                if(a.weapon!="fists" && !left) continue;
                windSeq=a.seq; windWeapon=a.weapon; windPart=left?BlowEvent.Off:BlowEvent.Main;
                windStart=Time.unscaledTime+(float)(a.delay/1e6); windEnd=windStart+Mathf.Max(.04f,(float)(a.windup/1e6));
            }
        }
        VoxelCharacter ViewRig()
        {
            var camera=Camera.main;
            if(camera==null) return null;
            if(rig!=null && rig.transform.IsChildOf(camera.transform)) return rig;
            if(leg!=null) Destroy(leg); leg=null;
            foreach(var v in camera.GetComponentsInChildren<VoxelCharacter>()) if(v.Rig?.id==StaticVoidCharacters.ViewModel) return v;
            return null;
        }
        void LateUpdate()
        {
            rig=ViewRig(); if(rig==null || !rig.gameObject.activeInHierarchy) { Clear(); return; }
            float now=Time.unscaledTime;
            bool r=main.On(now), l=off.On(now), k=kick.On(now), b=shield.On(now);
            bool specialR=r && main.weapon=="fists", wind=windPart!=null && now>=windStart && now<windEnd+.15f;
            if(l || specialR || wind)
            {
                // The engine's generic right-hand sweep has a root yaw. An
                // offhand punch/cut must not drag the other arm across the view.
                if(!r || specialR) { var root=rig.Bone("view"); if(root!=null) root.localRotation=Quaternion.identity; }
                if((l || wind && windPart==BlowEvent.Off) && !r) RestArm(false);
                if(wind && !l && !specialR) Wind(windPart==BlowEvent.Off,windWeapon,Mathf.Clamp01((now-windStart)/Mathf.Max(.04f,windEnd-windStart)));
                if(specialR) Arm(main,false,now);
                if(l) Arm(off,true,now);
            }
            if(b) Bash(shield,now);
            if(k) Kick(kick,now); else if(leg!=null) leg.SetActive(false);
        }
        // Swing rows and blow rows can arrive in either order. A known cue is
        // authoritative; before it arrives, the dual-weapon side is the only
        // safe fallback (a single weapon may still have side lr).
        public bool LeftOf(StaticVoidSwing swing, VoxelCharacter model)
        {
            var hand=poses.HandOf(swing.seq);
            return hand.HasValue ? hand.Value : swing.side=="lr" && model?.Look?.offHand==swing.weapon && !string.IsNullOrEmpty(swing.weapon);
        }
        void RestArm(bool left)
        {
            var f=rig.Bone(left?"forearm.l":"forearm.r"); var h=rig.Bone(left?"hand.l":"hand.r");
            if(f==null || h==null) return;
            f.localPosition=new Vector3(left?-.2f:.2f,-.30f,.12f); f.localRotation=Quaternion.Euler(-78,0,0); h.localRotation=Quaternion.identity;
        }
        void PoseArm(bool left,Vector3 position,Vector3 rotation,Vector3 wrist,float weight)
        {
            var f=rig.Bone(left?"forearm.l":"forearm.r"); var h=rig.Bone(left?"hand.l":"hand.r");
            if(f==null || h==null) return;
            float s=left?-1:1; var root=rig.transform;
            f.position=root.TransformPoint(Vector3.Lerp(new Vector3(s*.20f,-.30f,.12f),position,weight));
            f.rotation=root.rotation*Quaternion.Slerp(Quaternion.Euler(-78,0,0),Quaternion.Euler(rotation),weight);
            h.localRotation=Quaternion.Slerp(Quaternion.identity,Quaternion.Euler(wrist),weight);
        }
        void Wind(bool left,string weapon,float t)
        {
            float s=left?-1:1; bool fist=weapon=="fists";
            PoseArm(left,new Vector3(s*(fist?.26f:.37f),-.31f,.03f),new Vector3(fist?-56:-48,-s*24,s*27),new Vector3(12,s*9,-s*12),Mathf.SmoothStep(0,1,t));
        }
        void Arm(BlowPoseState.Limb limb,bool left,float now)
        {
            float s=left?-1:1, weight=limb.Weight(now), recoil=limb.Recoil(now);
            if(limb.weapon=="fists")
                PoseArm(left,new Vector3(s*.075f,-.17f,.47f-.105f*recoil),new Vector3(-95,s*7,-s*7),new Vector3(-8,s*5,s*4),weight);
            else
            {
                // Left-hand cut goes across from left to right, then drops to
                // the ready pose. The weapon stays attached to its real socket.
                float cut=Mathf.SmoothStep(0,1,Mathf.Clamp01((now-limb.began)/limb.active));
                float lower=Mathf.Clamp01((now-limb.began-limb.active)/.09f);
                PoseArm(left,new Vector3(s*Mathf.Lerp(.34f,-.18f,cut),-.16f-.19f*lower,.31f+.13f*cut-.09f*recoil),
                    new Vector3(-43-22*cut,-s*Mathf.Lerp(42,-37,cut),s*Mathf.Lerp(48,-32,cut)),new Vector3(-12,s*12,-s*20),weight);
            }
        }
        void Bash(BlowPoseState.Limb limb,float now)
        {
            bool left=rig.HeldIn("shield.l")!=null; if(!left && rig.HeldIn("shield.r")==null) return;
            var f=rig.Bone(left?"forearm.l":"forearm.r"); if(f==null) return;
            // Add to the raised shield pose, without rotating the camera or
            // removing the guard's ordinary block-hit recoil.
            f.position+=rig.transform.forward*(.23f-.08f*limb.Recoil(now))*limb.Weight(now);
            f.rotation=Quaternion.AngleAxis(-8*limb.Weight(now),rig.transform.right)*f.rotation;
        }
        Transform MeshPart(string name,string model,Transform parent,out MeshFilter mesh)
        {
            var go=new GameObject(name); go.layer=StaticVoidCharacters.ViewModelLayer; go.transform.SetParent(parent,false);
            mesh=go.AddComponent<MeshFilter>(); mesh.sharedMesh=rig.Library.Mesh(model);
            go.AddComponent<MeshRenderer>().sharedMaterial=rig.Library.material; return go.transform;
        }
        void Kick(BlowPoseState.Limb limb,float now)
        {
            if(leg==null)
            {
                leg=new GameObject("First-person kick"); leg.layer=StaticVoidCharacters.ViewModelLayer; leg.transform.SetParent(rig.transform,false);
                shin=MeshPart("Shin","shin_r",leg.transform,out _); foot=MeshPart("Foot","foot_r",leg.transform,out shoe); boot="foot_r";
            }
            string model="foot_r";
            foreach(var id in rig.Look?.worn??Array.Empty<string>()) if(rig.Library.items.TryGetValue(id,out var item))
                foreach(var swap in item.parts??Array.Empty<PartSwapData>()) if(swap.part=="foot.r") model=swap.model;
            if(model!=boot) { boot=model; shoe.sharedMesh=rig.Library.Mesh(boot)??rig.Library.Mesh("foot_r"); }
            float w=limb.Weight(now), recoil=limb.Recoil(now); leg.SetActive(true);
            shin.localPosition=new Vector3(.12f,Mathf.Lerp(-1.05f,-.44f,w),.20f+.19f*w-.10f*recoil);
            shin.localRotation=Quaternion.Euler(Mathf.Lerp(-22,-85,w),-5,5);
            foot.localPosition=shin.localPosition+shin.localRotation*new Vector3(0,-.375f,0);
            foot.localRotation=Quaternion.Euler(-10+25*(1-w),-5,5);
        }
    }
}
