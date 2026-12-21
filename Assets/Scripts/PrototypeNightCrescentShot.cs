using StaticVoid;
using UnityEngine;

namespace PrototypeNight
{
    // A melee swing's crescent, drawn from its own projectile row (Static
    // Void's StaticVoidShots asks PrototypeNightCombatFeel.CreateCrescent for
    // it): each frame it hands the server's pose to the combat feel, which
    // draws the swing's bright ribbon where the crescent is. Display only.
    public sealed class PrototypeNightCrescentShot : MonoBehaviour, IStaticVoidShotView
    {
        public PrototypeNightCombatFeel feel;
        internal Mesh mesh;
        internal MeshRenderer shown;
        internal double stoppedAt = -1;

        public void Fly(StaticVoidShotState row, Vector3 from, Vector3 at, Vector3 along, bool flying, double seconds)
        {
            if (feel != null) feel.DrawCrescent(this, row, from, at, along, flying, seconds);
            else if (shown != null) shown.enabled = false;
        }

        void OnDestroy() { if (mesh != null) Destroy(mesh); }
    }
}
