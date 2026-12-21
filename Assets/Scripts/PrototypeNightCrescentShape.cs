using System;

namespace PrototypeNight
{
    // How the swipe ribbon is shaped at the crescent's current radius (its
    // horizontal travel from the swinger's chest, never more than the server's
    // authoritative contact). Far out it is the full swing arc at full
    // thickness. Closer than Close, a full arc would wrap around the
    // swinger's head, so it becomes a short smear in front of them instead:
    // the arc narrows toward Narrowest degrees about its middle, the ribbon
    // thins, and it rises toward eye level so a first-person view sees it.
    // The radius itself is never pushed out, so a point-blank hit still draws
    // at the contact and never past the wall or target. Only a crescent that
    // has barely left the hand (under Tiniest) draws nothing.
    // Plain C#, so tools/controls/crescent-check.sh can run it.
    public struct PrototypeNightCrescentShape
    {
        public const float Close = .3f;
        public const float Tiniest = .04f;
        public const float Narrowest = 36f;
        public const float ThinnestScale = .45f;

        public bool visible;
        public float firstAngle, lastAngle;   // degrees along the swing arc, 0..arc
        public float thicknessScale;          // times the ribbon's normal thickness
        public float lift;                    // 0 at the cut's height, 1 at eye level

        public static PrototypeNightCrescentShape At(float radius, float arc)
        {
            var shape = new PrototypeNightCrescentShape();
            if (!(radius >= Tiniest) || !(arc > 0)) return shape;
            float near = Clamp01(radius / Close);
            float shown = Math.Min(arc, Lerp(Math.Min(Narrowest, arc), arc, near));
            shape.visible = true;
            shape.firstAngle = (arc - shown) * .5f;
            shape.lastAngle = shape.firstAngle + shown;
            shape.thicknessScale = Lerp(ThinnestScale, 1, near);
            shape.lift = 1 - near;
            return shape;
        }

        static float Clamp01(float x) => x < 0 ? 0 : x > 1 ? 1 : x;
        static float Lerp(float a, float b, float t) => a + (b - a) * t;
    }
}
