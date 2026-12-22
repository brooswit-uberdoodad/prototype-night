// The swipe's shape at the crescent's radius (Assets/Scripts/
// PrototypeNightCrescentShape.cs), including genuine short contacts under
// 0.3 cells. Run with tools/controls/crescent-check.sh.
using System;
using PrototypeNight;

static class CrescentCheck
{
    static int failed;
    static void Check(bool ok, string what) { if (!ok) { failed++; Console.WriteLine("FAIL " + what); } }

    static void Main()
    {
        const float arc = 120;
        // The reviewer's case: a target 0.6 cells away with a 0.4 radius stops
        // the shot at 0.2. Its launch and fade must still draw.
        var close = PrototypeNightCrescentShape.At(.2f, arc);
        Check(close.visible, "a contact at 0.2 cells draws");
        Check(close.lastAngle - close.firstAngle < arc, "a close contact narrows to a smear");
        Check(close.lastAngle - close.firstAngle >= PrototypeNightCrescentShape.Narrowest - 1e-4f, "a close smear keeps a visible width");
        Check(Math.Abs(close.firstAngle + close.lastAngle - arc) < 1e-3f, "a close smear stays centered on the swing");
        Check(close.thicknessScale < 1 && close.thicknessScale > 0, "a close smear thins");
        Check(close.lift > 0, "a close smear rises toward eye level");

        foreach (float r in new[] { .05f, .1f, .15f, .2f, .25f, .29f })
            Check(PrototypeNightCrescentShape.At(r, arc).visible, "a contact at " + r + " draws");

        // Just leaving the hand it draws nothing (a degenerate ring).
        Check(!PrototypeNightCrescentShape.At(.02f, arc).visible, "a crescent at 0.02 draws nothing");
        Check(!PrototypeNightCrescentShape.At(0, arc).visible, "a crescent at 0 draws nothing");
        Check(!PrototypeNightCrescentShape.At(float.NaN, arc).visible, "a bad radius draws nothing");

        // At and past 0.3 it is the full swing, as before.
        foreach (float r in new[] { .3f, .6f, 1.4f })
        {
            var far = PrototypeNightCrescentShape.At(r, arc);
            Check(far.visible && far.firstAngle == 0 && far.lastAngle == arc, "the full arc at " + r);
            Check(far.thicknessScale == 1 && far.lift == 0, "full thickness at cut height at " + r);
        }

        // Closer never draws wider or thicker than farther.
        float lastWidth = 0, lastThick = 0;
        for (float r = .04f; r <= .31f; r += .01f)
        {
            var s = PrototypeNightCrescentShape.At(r, arc);
            float width = s.lastAngle - s.firstAngle;
            Check(width >= lastWidth - 1e-4f && s.thicknessScale >= lastThick - 1e-4f, "grows smoothly at " + r);
            lastWidth = width; lastThick = s.thicknessScale;
        }

        // A narrow weapon's arc is never widened.
        var dagger = PrototypeNightCrescentShape.At(.1f, 30);
        Check(dagger.visible && dagger.firstAngle == 0 && dagger.lastAngle == 30, "a 30 degree arc stays 30 degrees");

        if (failed > 0) { Console.WriteLine(failed + " failed"); Environment.Exit(1); }
        Console.WriteLine("crescent shape: ok");
    }
}
