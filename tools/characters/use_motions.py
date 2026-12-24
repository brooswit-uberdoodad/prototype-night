"""The off hand using an item: drinking, reading, throwing and putting down.

One clip a motion for people (`use_drink`, on the left arm, back and head; the
legs and the main hand go on with what they do) and one for the first-person arms
(`view.use_drink`). `active` is the moment of use: the engine plays a clip up to it
over the item's own cast, and on from it over its recovery, so a slow cast is a slow
drink. Every clip starts and ends with the hand down at the belt or below the view,
where the item is taken out and the hand returned to what it was doing.

The view's keys say where the palm is in camera space (x right, y up, z ahead, in
metres) and how the arm and wrist turn; reach() works out the arm's own offset.
"""
import math

MOTIONS = ('drink', 'read', 'throw', 'place')

# The view's left forearm (build.py): where it starts, how it rests, and the palm
# from there.
PIVOT, REST, WRIST, PALM = (-.2, -.3, .12), (-78, 0, 0), (0, -.25, 0), (0, -.09375, .03125)


def turn(e):
    """Unity's rotation for Euler angles: about z, then x, then y."""
    x, y, z = (math.radians(a) for a in e)
    c, s = math.cos, math.sin
    return mul(mul([[c(y), 0, s(y)], [0, 1, 0], [-s(y), 0, c(y)]], [[1, 0, 0], [0, c(x), -s(x)], [0, s(x), c(x)]]),
               [[c(z), -s(z), 0], [s(z), c(z), 0], [0, 0, 1]])


def mul(a, b):
    return [[sum(a[i][k] * b[k][j] for k in range(3)) for j in range(3)] for i in range(3)]


def on(m, p):
    return [sum(m[i][k] * p[k] for k in range(3)) for i in range(3)]


def reach(palm, arm, wrist):
    """How far the forearm is moved from its rest for the palm to be there."""
    a = mul(turn(REST), turn(arm))
    w, p = on(a, WRIST), on(mul(a, turn(wrist)), PALM)
    return tuple(palm[i] - PIVOT[i] - w[i] - p[i] for i in range(3))


# (time, palm, arm, wrist). The item stands up from the palm; a turn of the arm about x
# that is below zero lifts the hand and tips what is in it back towards the eye.
DOWN = (-.24, -.52, .34)
VIEW = {
    'drink': (1.2, .72, [
        (0, DOWN, (10, 0, 0), (0, 0, 0)),
        (.22, (-.13, -.19, .44), (4, 0, 6), (0, 0, 0)),
        (.36, (-.11, -.17, .42), (0, 0, 6), (-6, 0, 0)),
        (.58, (-.05, -.17, .36), (-28, 0, 4), (-30, 0, 0)),
        (.72, (-.03, -.12, .35), (-36, 0, 2), (-46, 0, 0)),
        (.84, (-.03, -.10, .35), (-38, 0, 2), (-52, 0, 0)),
        (.98, (-.12, -.20, .42), (-6, 0, 6), (-10, 0, 0)),
        (1.2, DOWN, (10, 0, 0), (0, 0, 0))]),
    'read': (1.2, .72, [
        (0, DOWN, (14, 0, 0), (0, 0, 0)),
        (.2, (-.10, -.21, .42), (-20, 0, 0), (10, 0, 0)),
        (.36, (-.045, -.17, .38), (-26, 0, 3), (12, 0, 0)),
        (.56, (-.095, -.165, .38), (-26, 0, -3), (12, 0, 0)),
        (.72, (-.06, -.13, .56), (-30, 0, 0), (34, 0, 0)),
        (.86, (-.06, -.135, .55), (-29, 0, 0), (30, 0, 0)),
        (1.2, DOWN, (14, 0, 0), (0, 0, 0))]),
    'throw': (.8, .36, [
        (0, DOWN, (0, 0, 0), (0, 0, 0)),
        (.12, (-.25, -.15, .40), (-24, 0, 8), (0, 0, 0)),
        (.24, (-.29, -.03, .34), (-52, 0, 14), (-24, 0, 0)),
        (.36, (-.12, -.03, .66), (-34, 12, -4), (58, 0, 0)),
        (.48, (.0, -.20, .68), (-12, 20, -14), (62, 0, 0)),
        (.8, DOWN, (10, 0, 0), (0, 0, 0))]),
    'place': (1.1, .66, [
        (0, DOWN, (6, 0, 0), (0, 0, 0)),
        (.24, (-.12, -.20, .42), (-20, 0, 4), (12, 0, 0)),
        (.4, (-.10, -.17, .46), (-22, 0, 2), (14, 0, 0)),
        (.66, (-.05, -.33, .66), (-4, 8, 0), (30, 0, 0)),
        (.78, (-.05, -.33, .64), (-2, 8, 0), (18, 0, 0)),
        (1.1, DOWN, (10, 0, 0), (0, 0, 0))]),
}

# bone: [(time, turn)]. Arms hang down; below zero about x swings one forward and up.
REST3 = (0, 0, 0)
BODY = {
    'drink': (1.2, .72, {
        'arm.l': [(0, REST3), (.3, (-42, 22, 0)), (.5, (-65, 45, -4)), (.72, (-86, 22, 23)), (.86, (-87, 21, 23)), (1.2, REST3)],
        'forearm.l': [(0, REST3), (.3, (-74, 0, 0)), (.5, (-96, 0, 0)), (.72, (-55, 0, 0)), (.86, (-55, 0, 0)), (1.2, REST3)],
        'hand.l': [(0, REST3), (.3, (28, 0, 0)), (.5, (44, 0, 0)), (.72, (-7, 0, 0)), (.86, (-12, 0, 0)), (1.2, REST3)],
        'head': [(0, REST3), (.4, REST3), (.72, (-22, 0, 0)), (.86, (-26, 0, 0)), (1.2, REST3)],
        'spine': [(0, REST3), (.72, (-6, 0, 0)), (.86, (-7, 0, 0)), (1.2, REST3)]}),
    'read': (1.2, .72, {
        'arm.l': [(0, REST3), (.24, (-46, 0, 24)), (.6, (-48, 0, 24)), (.72, (-84, 0, 12)), (.86, (-82, 0, 12)), (1.2, REST3)],
        'forearm.l': [(0, REST3), (.24, (-58, 0, 0)), (.6, (-60, 0, 0)), (.72, (-14, 0, 0)), (.86, (-16, 0, 0)), (1.2, REST3)],
        'hand.l': [(0, REST3), (.24, (18, 0, 0)), (.6, (18, 0, 0)), (.72, (8, 0, 0)), (.86, (8, 0, 0)), (1.2, REST3)],
        'head': [(0, REST3), (.24, (18, -12, 0)), (.42, (20, -2, 0)), (.6, (20, -14, 0)), (.72, (-4, 0, 0)), (1.2, REST3)],
        'spine': [(0, REST3), (.6, (4, 0, 0)), (.72, (6, 14, 0)), (.86, (6, 12, 0)), (1.2, REST3)]}),
    'throw': (.8, .36, {
        'arm.l': [(0, REST3), (.12, (-60, 0, -30)), (.24, (-150, 0, -34)), (.36, (-92, 0, 0)), (.48, (-38, 0, 24)), (.8, REST3)],
        'forearm.l': [(0, REST3), (.12, (-80, 0, 0)), (.24, (-78, 0, 0)), (.36, (-8, 0, 0)), (.48, (-12, 0, 0)), (.8, REST3)],
        'hand.l': [(0, REST3), (.24, (-20, 0, 0)), (.36, (26, 0, 0)), (.8, REST3)],
        'spine': [(0, REST3), (.24, (-8, -28, 0)), (.36, (10, 22, 0)), (.48, (14, 26, 0)), (.8, REST3)],
        'head': [(0, REST3), (.24, (4, 22, 0)), (.36, (-4, -16, 0)), (.48, (-6, -18, 0)), (.8, REST3)]}),
    'place': (1.1, .66, {
        'arm.l': [(0, REST3), (.28, (-40, 0, 14)), (.66, (-58, 0, 10)), (.78, (-60, 0, 10)), (1.1, REST3)],
        'forearm.l': [(0, REST3), (.28, (-60, 0, 0)), (.66, (-8, 0, 0)), (.78, (-8, 0, 0)), (1.1, REST3)],
        'hand.l': [(0, REST3), (.28, (10, 0, 0)), (.66, (-20, 0, 0)), (.78, (-34, 0, 0)), (1.1, REST3)],
        'spine': [(0, REST3), (.28, (8, 0, 0)), (.66, (46, 10, 0)), (.78, (46, 10, 0)), (1.1, REST3)],
        'head': [(0, REST3), (.28, (10, 0, 0)), (.66, (-12, 0, 0)), (.78, (-12, 0, 0)), (1.1, REST3)]}),
}


def use_states(prefix=''):
    return [{'state': 'use' + m.capitalize(), 'clip': f'{prefix}use_{m}'} for m in MOTIONS]


def use_clips(clip, track):
    out = []
    for m in MOTIONS:
        length, active, bones = BODY[m]
        out.append(clip(f'use_{m}', length, False,
                        *(track(b, [t for t, _ in keys], [e for _, e in keys]) for b, keys in bones.items()), active=active))
    for m in MOTIONS:
        length, active, keys = VIEW[m]
        times = [k[0] for k in keys]
        out.append(clip(f'view.use_{m}', length, False,
                        track('forearm.l', times, [k[2] for k in keys], [reach(*k[1:]) for k in keys]),
                        track('hand.l', times, [k[3] for k in keys]), active=active))
    return out
