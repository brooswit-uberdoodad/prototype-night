"""What somebody gets up on, with nobody on it: each town's beast and the catapult.

The engine draws 'ridable:KIND' (server/world.json ridables). A town's own rider
on its own beast is one rig (riders.py) and so is drawn as 'npc:RIDER+KIND'; for
everybody else the engine raises their own rig onto this one: astride the beast,
or standing on the catapult's deck, DECK voxels up.

A ridable is no person, so its rig has bones of its own. The catapult is a
placeholder for JW's art pass. What the server and the clips count on is the
deck's height, the breastwork (a hit above it lands on the pilot alone) and
that the arm swings beside the pilot, not through them.

Measures are in voxels from the ground, x to the right of the middle, z forward.
"""
from math import cos, radians, sin

from riders import FLOOR, SEAT, rider_joints, rider_states

DECK, GUARD = 11, 25                      # the pilot's feet, and how high the breastwork covers them
AXLE_X, AXLE_Y, AXLE_Z = 10, 16, 5        # what the arm turns on
CUP = 19                                  # from there back to the middle of the cup
WHEEL, WHEEL_X, WHEEL_Z = 4, 11, 9
REST, DRAWN, LOOSED = 26, -5, 96          # the arm's angle: at ease, wound down, stopped by the pad

DYE = {'w': '#8f6a42', 'W': '#6a4a2c', 'p': '#7a5836', 'i': '#8b9096', 'I': '#565c63', 'u': '#c9b48a', 'k': '#9c8760',
       'l': '#7a4d30', 'L': '#523322', 'c': '#8d8a84', 'C': '#6b6964', 'g': '#b98f3f'}


# ---- The beasts ----
def steed_rig(camp, humanoid, v, parts, character_rig, models):
    """The rider's rig without the rider: the same beast on the same joints. The
    rider's own joints stay, with nothing on them, because they share the clips."""
    rig = character_rig(f'{camp}_steed', joints=rider_joints(humanoid, v), models=models)
    shown = ('idle', 'walk', 'run', 'jump', 'hurt', 'death', 'flinch', 'stagger', 'knockdown')
    return {**rig, 'parts': [{**p, 'model': parts[p['name']]} for p in rig['parts'] if p['name'] in parts],
            'sockets': [], 'states': [s for s in rider_states(rig['states']) if s['state'] in shown]}


# ---- The catapult ----
def catapult_art(Model):
    made = []

    def model(name, w, h, d, pivot):
        m = Model(f'catapult_{name}', w, h, d, pivot)
        m.dye = dict(DYE)
        made.append(m)
        return m

    X, Z = 12, 14
    frame = model('frame', 2 * X, GUARD + 1, 2 * Z, [X, 0, Z])

    def b(ch, x0, x1, y0, y1, z0, z1):  # voxels, both ends included, mirrored by hand where it matters
        frame.fill(ch, x0 + X, x1 + X, y0, y1, z0 + Z, z1 + Z)

    for x in (-10, 8):                              # two long beams, iron at their ends
        b('w', x, x + 1, 4, 6, -14, 13)
        b('W', x, x + 1, 4, 4, -14, 13)
        for z in (-14, 13):
            b('I', x, x + 1, 4, 6, z, z)
    for z in (-12, -3, 5, 11):                      # and what holds them apart
        b('W', -8, 7, 4, 5, z, z + 1)
    for z in (-9, 8):                               # wheel axles
        b('I', -11, 10, 3, 4, z, z)
    for x in (-6, 4):                               # the deck, on four posts
        for z in (-7, 5):
            b('W', x, x + 1, 6, 8, z, z + 1)
    for i, z in enumerate(range(-8, 8, 2)):
        b('w' if i % 2 else 'p', -6, 5, 9, 10, z, z + 1)
    b('i', -6, -6, 10, 10, -8, 7)
    b('i', 5, 5, 10, 10, -8, 7)
    for x in range(-6, 6, 2):                       # breastwork in front, boards of uneven height
        top = GUARD - (1 if x in (-6, 4) else 0)
        b('w' if x % 4 else 'p', x, x + 1, 9, top, 7, 7)
    b('I', -6, 5, 13, 13, 8, 8)
    b('I', -6, 5, 21, 21, 8, 8)
    for x in (-5, -1, 3):
        b('g', x, x, 13, 13, 8, 8)
        b('g', x, x, 21, 21, 8, 8)
    b('p', -6, -6, 11, 18, 2, 6)                    # and a cheek board each side
    b('p', 5, 5, 11, 18, 2, 6)
    b('W', -6, -6, 19, 19, 2, 6)
    b('W', 5, 5, 19, 19, 2, 6)
    for x in (8, 11):                               # the arm's two uprights, braced
        b('w', x, x, 5, 19, AXLE_Z - 1, AXLE_Z + 1)
        b('I', x, x, AXLE_Y - 1, AXLE_Y + 1, AXLE_Z - 1, AXLE_Z + 1)
        for i in range(6):
            b('W', x, x, 6 + 2 * i, 7 + 2 * i, AXLE_Z - 8 + i, AXLE_Z - 8 + i)
            b('W', x, x, 7 + 2 * i, 8 + 2 * i, 13 - i, 13 - i)
    for x in (8, 11):
        b('w', x, x, 19, 23, AXLE_Z + 1, AXLE_Z + 3)
    b('l', 8, 11, 21, 23, AXLE_Z + 3, AXLE_Z + 4)   # the pad that stops it
    b('L', 8, 11, 21, 21, AXLE_Z + 3, AXLE_Z + 4)
    b('W', -11, -7, 7, 7, -7, 4)                    # a rack of stones on the other side
    b('w', -11, -11, 8, 9, -7, 4)
    b('w', -7, -7, 8, 9, -7, 4)
    b('w', -11, -7, 8, 9, -7, -7)
    b('w', -11, -7, 8, 9, 4, 4)
    for z in (-6, -2, 1):
        b('c', -10, -8, 8, 11, z, z + 2)
        b('C', -10, -8, 8, 8, z, z + 2)
        frame.fill('.', 2, 2, 11, 11, z + Z, z + Z).fill('.', 4, 4, 11, 11, z + 2 + Z, z + 2 + Z)

    wheel = model('wheel', 2, 2 * WHEEL, 2 * WHEEL, [1, WHEEL, WHEEL])
    for y in range(2 * WHEEL):
        for z in range(2 * WHEEL):
            r = ((y - 3.5) ** 2 + (z - 3.5) ** 2) ** .5
            if r < 4.3:
                wheel.fill('I' if r > 3.4 else 'w' if y in (3, 4) else 'p' if z in (3, 4) else 'W', 0, 1, y, y, z, z)
    wheel.fill('g', 0, 1, 3, 4, 3, 4)

    arm = model('arm', 4, 6, 28, [2, 2, 22])
    arm.fill('w', 1, 2, 1, 2, 5, 26).fill('W', 1, 2, 1, 1, 5, 26)
    arm.fill('I', 1, 2, 1, 3, 20, 23)                  # where it turns
    arm.fill('I', 0, 3, 0, 3, 25, 27).fill('i', 0, 3, 3, 3, 25, 27)  # the weight on its short end
    for z in (9, 14, 18):
        arm.fill('u', 1, 2, 1, 2, z, z)
    arm.fill('l', 0, 3, 1, 2, 0, 5).fill('L', 0, 3, 1, 1, 0, 5)      # the cup
    arm.fill('l', 0, 0, 3, 3, 0, 5).fill('l', 3, 3, 3, 3, 0, 5).fill('l', 0, 3, 3, 4, 0, 0)

    stone = model('stone', 4, 4, 4, [2, 2, 2]).fill('c').fill('C', y1=0)
    for x in (0, 3):
        for z in (0, 3):
            stone.fill('.', x, x, 0, 0, z, z).fill('.', x, x, 3, 3, z, z)

    drum = model('drum', 6, 4, 4, [3, 2, 2]).fill('u', 1, 4).fill('k', 2, 2).fill('k', 4, 4)
    drum.fill('I', 0, 0, 1, 2, 0, 3).fill('I', 0, 0, 0, 3, 1, 2).fill('I', 5, 5, 1, 2, 0, 3).fill('I', 5, 5, 0, 3, 1, 2)
    # Original voxel-art finish: aged oak, cool forged-metal edging, and an
    # ochre enamel sun crest. These are surface colors only; model silhouettes,
    # every occupied voxel, attachment, and animation remain unchanged.
    accents = {'w': '#a4774a', 'W': '#59412e', 'p': '#90613d', 'i': '#a9b4ba',
               'I': '#444b54', 'g': '#d9ac57', 'm': '#b8c2c6', 'M': '#62707b',
               'q': '#47372b', 'f': '#764437', 'F': '#a95a3f', 's': '#b0a494',
               'S': '#6b625b', 'T': '#8c6c55', 'P': '#c39664'}
    for mesh in made:
        mesh.dye.update(accents)
        for y, layer in enumerate(mesh.grid):
            for z, row in enumerate(layer):
                for x, ch in enumerate(row):
                    if ch not in ('w', 'W', 'p', 'c', 'C', 'I', 'i'):
                        continue
                    # Irregular but deterministic grain and weathering, not a
                    # noisy checkerboard. Recolor existing solid pixels only.
                    key = (x * 11 + y * 7 + z * 3) % 23
                    if ch in ('w', 'p') and key in (0, 1):
                        row[x] = 'P'
                    elif ch in ('w', 'p') and key == 8:
                        row[x] = 'T'
                    elif ch == 'I' and key in (0, 3):
                        row[x] = 'M'
                    elif ch in ('c', 'C') and key in (0, 4, 9):
                        row[x] = 's' if ch == 'c' else 'S'
    # Painted heraldic shield: a blocky sun with a dark enamel ground. It
    # reads at gameplay distance and remains on the existing outer surface.
    icon = (
        '..fff..', '.ffgff.', 'ffgggff', 'fgggggf', 'ffgggff', '.ffgff.', '..fff..',
    )
    for row, pixels in enumerate(icon):
        for col, ch in enumerate(pixels):
            x, y, z = col + 9, 16 + row, 21
            if ch != '.' and frame.grid[y][z][x] != '.':
                frame.grid[y][z][x] = ch
    # A thin bright edge over the painted central panel and dark board seams.
    for y in range(11, 24):
        for x in (8, 15):
            if frame.grid[y][21][x] in ('w', 'p', 'W', 'P', 'T'):
                frame.grid[y][21][x] = 'q'
    for z in (1, 5, 11, 16, 22, 26):
        for x in (2, 3, 20, 21):
            if frame.grid[6][z][x] != '.':
                frame.grid[6][z][x] = 'm'
    # Decorative wheel-face inlay: bright radial marks break up the dark
    # painted surface. The original voxel occupancy and pivot do not change.
    for y in range(wheel.h):
        for z in range(wheel.d):
            dy, dz = y - 3.5, z - 3.5
            radius = (dy * dy + dz * dz) ** .5
            for x in range(wheel.w):
                if wheel.grid[y][z][x] == '.':
                    continue
                if radius > 3.4:
                    wheel.grid[y][z][x] = 'm' if (y + z) % 4 == 0 else 'M'
                elif radius < 1.5:
                    wheel.grid[y][z][x] = 'g' if (y + z) % 2 == 0 else 'i'
                elif min(abs(dy), abs(dz), abs(abs(dy) - abs(dz))) < .6:
                    wheel.grid[y][z][x] = 'P'
                else:
                    wheel.grid[y][z][x] = 'q'
    return made


def catapult_rig(v, bone, part):
    wheels = [(f'wheel.{end}{side}', x, z) for end, z in (('f', WHEEL_Z), ('b', -WHEEL_Z + 1)) for side, x in (('l', -WHEEL_X), ('r', WHEEL_X))]
    names = {'idle': 'idle', 'walk': 'roll', 'run': 'roll', 'jump': 'idle', 'attack': 'loose', 'shoot': 'loose', 'windup': 'draw',
             'hurt': 'hurt', 'flinch': 'hurt', 'stagger': 'hurt', 'knockdown': 'hurt', 'death': 'break'}
    return {
        'id': 'catapult', 'walkSpeed': 0.3, 'runSpeed': 4.5,
        'bones': [bone('body', '', v(0, 0, 0)), *(bone(name, 'body', v(x, WHEEL, z)) for name, x, z in wheels),
                  bone('arm', 'body', v(AXLE_X, AXLE_Y, AXLE_Z)), bone('drum', 'body', v(AXLE_X, 8, -11)),
                  bone('stone', 'body', v(AXLE_X, AXLE_Y, AXLE_Z))],
        'parts': [part('frame', 'body', 'catapult_frame'), *(part(name, name, 'catapult_wheel') for name, _, _ in wheels),
                  part('arm', 'arm', 'catapult_arm'), part('drum', 'drum', 'catapult_drum'), part('stone', 'stone', 'catapult_stone')],
        'sockets': [], 'states': [{'state': s, 'clip': f'catapult.{c}'} for s, c in names.items()],
    }


def catapult_clips(clip, track):
    def lies(angle):
        """Where the stone is, from the axle, in the cup of an arm at this angle."""
        a, up, back = radians(angle), 3, -CUP
        return (0, (up * cos(a) - back * sin(a)) / 16, (up * sin(a) + back * cos(a)) / 16)

    def swing(keys):
        """The arm through (time, angle) keys, and the stone along in its cup."""
        return [track('arm', [t for t, _ in keys], [(a, 0, 0) for _, a in keys]),
                track('stone', [t for t, _ in keys], [(a, 0, 0) for _, a in keys], [lies(a) for _, a in keys])]

    quarter = [0, .13, .26, .39, .52]
    wheels = ['wheel.fl', 'wheel.fr', 'wheel.bl', 'wheel.br']
    # Flung out of the cup near the top, the stone is the server's from there on:
    # the one here waits under the ground until the arm is down for the next.
    up = [(0, DRAWN), (.05, 30), (.09, 62), (.12, 82)]
    gone = (0, -6, 0)
    arm = up + [(.15, LOOSED), (.23, LOOSED - 12), (.31, LOOSED), (.75, LOOSED - 2), (1.5, REST)]
    return [
        clip('catapult.idle', 2.0, True, *swing([(0, REST), (1.0, REST), (2.0, REST)])),
        clip('catapult.roll', .52, True, *swing([(0, REST), (.13, REST + 2), (.26, REST), (.39, REST + 2), (.52, REST)]),
             *(track(w, quarter, [(90 * i, 0, 0) for i in range(5)]) for w in wheels),
             track('body', quarter, [(0, 0, 0), (0, 0, .8), (0, 0, 0), (0, 0, -.8), (0, 0, 0)])),
        # Wound down hand over hand, a stop between each pull; then it holds.
        clip('catapult.draw', 1.0, False,
             *swing([(0, REST), (.2, 16), (.3, 16), (.5, 6), (.6, 6), (.85, DRAWN), (1.0, DRAWN)]),
             track('drum', [0, .2, .3, .5, .6, .85, 1.0], [(0, 0, 0), (-100, 0, 0), (-100, 0, 0), (-200, 0, 0), (-200, 0, 0), (-300, 0, 0), (-300, 0, 0)])),
        clip('catapult.loose', 1.5, False,
             track('arm', [t for t, _ in arm], [(a, 0, 0) for _, a in arm]),
             track('stone', [t for t, _ in up] + [.121, 1.499, 1.5], [(a, 0, 0) for _, a in up] + [(REST, 0, 0)] * 3,
                   [lies(a) for _, a in up] + [gone, gone, lies(REST)]),
             track('body', [0, .15, .24, .4, 1.5], [(0, 0, 0), (4, 0, 0), (-2, 0, 0), (0, 0, 0), (0, 0, 0)]),
             track('drum', [0, .15, 1.5], [(-300, 0, 0), (-120, 0, 0), (0, 0, 0)])),
        clip('catapult.hurt', .35, False, track('body', [0, .08, .2, .35], [(0, 0, 0), (-2, 0, 2.5), (1, 0, -1.5), (0, 0, 0)])),
        # The frame drops on a broken axle, the arm falls and the wheels lie out.
        clip('catapult.break', 1.1, False,
             track('body', [0, .25, .5, .7, 1.1], [(0, 0, 0), (0, 0, -7), (6, 0, -10), (5, 0, -9), (5, 0, -9)],
                   [(0, 0, 0), (0, -.1, 0), (0, -.26, 0), (0, -.24, 0), (0, -.24, 0)]),
             track('arm', [0, .3, .6, .75, 1.1], [(REST, 0, 0), (40, 0, 0), (-26, 0, 6), (-20, 0, 6), (-24, 0, 6)]),
             track('stone', [0, .2, .21, 1.1], [(0, 0, 0)] * 4, [lies(REST), lies(34), gone, gone]),
             track('wheel.fr', [0, .3, .7, 1.1], [(0, 0, 0), (0, 0, 20), (0, 0, 62), (0, 0, 58)], [(0, 0, 0), (.05, 0, 0), (.3, .02, .1), (.3, .02, .1)]),
             track('wheel.bl', [0, .4, .8, 1.1], [(0, 0, 0), (0, 0, -14), (0, 0, -34), (0, 0, -30)], [(0, 0, 0), (-.04, 0, 0), (-.12, .05, 0), (-.12, .05, 0)])),
    ]
