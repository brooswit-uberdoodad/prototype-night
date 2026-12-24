"""The rival towns' riders: one character on the base skeleton, saddle and all.

Each town's soldiers ride a two-legged beast, so rider and mount fit the rig
every character has. From the hips up it is the rider, who wears the town's real
coat and helmet and swings with the shared clips. The leg bones hold the two
halves of the beast's body with the rider's own legs astride it and never turn;
the shin and foot bones are the beast's legs. Only the clips that would move a
standing person's legs are the riders' own.

Measures are in voxels from the ground, x to the right of the middle, z forward.
"""
from looks import cut, dyes

SEAT = 21                 # the rider's hips: how high the saddle is
FLOOR, BACK, FRONT, WIDE = 10, -15, 15, 8   # the box a body half is carved in
KNEE, KNEE_X, KNEE_Z = 15, 2, -1            # where the beast's leg leaves the body
HOCK, HOCK_Z = 7, -4                        # and where it bends the other way

DYE = {
    # A long-tailed runner the colour of cold slag, still glowing underneath.
    'ember': {'c': '#4d434a', 'C': '#352d35', '7': '#756160', '9': '#c0562f', 'A': '#d9b078', 'k': '#2a2229',
              'r': '#ffb04a', 'Q': '#ad5440', 'g': '#d38753', 'l': '#7b5139', 'L': '#49302d',
              'p': '#765039', 'P': '#513b30', 'b': '#80492f', 'B': '#332b35'},
    # A wading bird in slate and foam, with a long bill and a crest.
    'tide': {'c': '#7894a3', 'C': '#4f6a7a', '7': '#b9ccd1', '9': '#e6e6da', 'A': '#dca548', 'k': '#8c6a3a',
             'r': '#1d2a33', 'Q': '#2f6f78', 'g': '#d6b77d', 'l': '#8a6a48', 'L': '#4a4238',
             'p': '#4d6763', 'P': '#2e4a4e', 'b': '#6a5a45', 'B': '#2f3436'},
    **dyes('MOUNT'),
}


def rider_art(faction, Model, ridden=True):
    """The models, and which part of the rig each fills. Not ridden: the beast's
    body alone, under its saddle, on the legs it always has."""
    made, parts, ember = [], {}, cut(faction) == 'ember'

    def pair(name, right, slot):
        left = right.mirror(f'{faction}_mount_{name}_l')
        for side, m in (('r', right), ('l', left)):
            m.dye = dict(DYE[faction])
            made.append(m)
            parts[f'{slot}.{side}'] = m.id

    body = Model(f'{faction}_mount_body_r' if ridden else f'{faction}_steed_body_r', WIDE, 24, FRONT - BACK, [0, SEAT - FLOOR, -BACK])

    def b(ch, x0, x1, y0, y1, z0, z1):  # voxels, both ends included
        body.fill(ch, x0, x1, y0 - FLOOR, y1 - FLOOR, z0 - BACK, z1 - BACK)

    if ember:
        b('c', 0, 3, 13, 19, -9, 7)
        b('C', 0, 2, 20, 20, -8, 6)
        b('9', 0, 2, 12, 12, -7, 6)
        b('9', 3, 3, 13, 13, -6, 5)
        for z in (-8, -5, 5):
            b('9', 3, 3, 14, 16, z, z)              # cracks the heat shows through
        for i, z in enumerate(range(-15, -9)):      # a tail that thickens to the rump
            b('c', 0, i // 3, 17 - i // 3, 18 + i // 3, z, z)
        b('9', 0, 0, 17, 17, -15, -14)
        for i in range(9):                          # neck
            y = 17 + i
            b('c', 0, 1, y, y, 5 + i // 3, 9 + i // 3)
            b('9', 0, 0, y, y, 9 + i // 3, 9 + i // 3)
        b('c', 0, 2, 25, 28, 7, 12)                 # head, jaw, brow, horns, eye
        b('C', 0, 2, 29, 29, 7, 11)
        b('c', 0, 1, 25, 27, 13, 14)
        b('9', 0, 1, 25, 25, 10, 14)
        b('k', 0, 1, 26, 26, 14, 14)
        b('r', 2, 2, 27, 27, 11, 11)
        b('A', 2, 2, 29, 30, 6, 7)
        b('A', 2, 2, 31, 31, 5, 5)
        for z in (-7, -4, 4):
            b('A', 0, 0, 21, 21, z, z)              # a ridge, where nobody sits
        # Obsidian carapace plates and ember vents, sculpted rather than painted stripes.
        for z in (-8, -5, -2, 1, 4, 7):
            b('C', 3, 4, 17, 18, z, z+1)
            b('7', 4, 4, 18, 18, z, z)
            b('9', 3, 3, 16, 16, z+1, z+1)
        for z,y in [(-14,19),(-12,20),(-10,21),(-8,22),(-6,22)]:
            b('C',0,1,y-1,y,z,z)
            b('A',0,0,y,y,z,z)
        # Thick neck scales and hooked cheek plates; nostrils and a slit eye.
        for y,z in [(20,7),(22,8),(24,9),(26,10)]:
            b('7',2,2,y,y+1,z-1,z)
            b('C',2,3,y,y,z,z+1)
        b('C',0,2,28,28,12,13)
        b('7',2,3,28,28,10,11)
        b('k',2,2,25,26,12,13)
        b('A',1,1,25,25,13,13)
        b('C',0,1,26,27,14,14)
        b('r',2,2,27,27,11,11)
        b('A',2,2,30,31,6,6)
        b('A',3,3,29,30,7,7)
    else:
        b('9', 0, 2, 13, 13, -6, 6)
        b('7', 0, 3, 14, 19, -8, 7)
        b('c', 0, 2, 20, 20, -8, 6)
        b('c', 3, 3, 15, 19, -9, 4)                 # folded wing, darker at the tips
        b('C', 3, 3, 14, 16, -11, -5)
        b('C', 0, 2, 17, 19, -12, -9)
        b('9', 0, 1, 16, 17, -11, -9)
        neck = [(8, 5), (8, 6), (8, 7), (9, 8), (9, 8), (9, 8), (9, 7), (9, 6), (8, 5), (8, 5), (8, 5)]
        for i, (front, back) in enumerate(neck):    # an S of a neck
            b('7', 0, 1, 17 + i, 17 + i, back, front + 1)
            b('9', 0, 0, 17 + i, 17 + i, front + 1, front + 1)
        b('9', 0, 1, 28, 30, 5, 10)
        b('C', 0, 1, 31, 31, 3, 9)                  # crest swept back
        b('C', 0, 0, 30, 31, 1, 3)
        b('r', 1, 1, 30, 30, 9, 9)
        b('A', 0, 0, 28, 29, 11, 14)                # bill
        b('k', 0, 0, 28, 28, 13, 14)
        # Layered flight feathers swept over the flank, with a pale leading edge.
        for i in range(5):
            z=-10+i*3
            b('C',3,4,15+i//2,17+i//2,z,z+1)
            b('c',4,4,17+i//2,18+i//2,z+1,z+1)
            b('7',3,3,19,19,z+1,z+2)
        # A tapered feather fan extends from the rump rather than a reptile tail.
        for z,x,y in [(-15,0,17),(-14,1,17),(-13,2,18),(-12,3,18)]:
            b('C',0,x,y,y+1,z,z)
            b('7',x,x,y+1,y+1,z,z)
        # Long bill, eye stripe and separate backward crest feathers.
        b('c',1,1,29,30,7,9)
        b('r',1,1,30,30,9,9)
        b('A',0,1,29,29,11,12)
        b('A',0,0,29,29,13,14)
        b('C',0,0,31,32,4,5)
        b('C',1,1,30,31,2,4)
        b('7',1,1,29,29,5,6)
        for y,z in [(20,9),(23,10),(26,9)]:
            b('c',1,1,y,y,z-1,z)
    # Saddle cloth, girth, saddle and the rider's own legs, the same on both.
    b('Q', 0, 3, 20, 20, -5, 4)
    b('Q', 4, 4, 15, 20, -5, 4)
    b('g', 4, 4, 14, 14, -5, 4)
    b('L', 4, 4, 13, 19, -1, 0)
    b('l', 0, 3, 21, 21, -4, 3)
    b('l', 0, 2, 22, 23, -4, -4)
    b('l', 0, 1, 22, 23, 3, 3)
    if ridden:
        b('p', 3, 6, 17, 21, -2, 2)
        b('P', 3, 6, 17, 17, -2, 1)
        b('p', 4, 7, 15, 19, 2, 5)
        b('p', 5, 7, 12, 15, 2, 5)
        b('b', 5, 7, 11, 13, 2, 5)
        b('b', 5, 7, 11, 12, 6, 7)
        b('B', 5, 7, 10, 10, 2, 7)
        b('g', 5, 7, 10, 10, 4, 4)                  # stirrup
    # Saddle blanket seam and leather buckle. Kept clear of moving shins.
    for z in (-5,4):
        b('g',4,4,15,19,z,z)
    if ember:
        b('g',4,4,18,18,-4,-3)
        b('g',4,4,17,17,-3,-2)
    else:
        b('g',4,4,16,16,-4,-2)
        b('g',4,4,17,17,-3,-3)
    if ridden:
        b('L',5,5,15,17,4,4)
        b('g',7,7,12,12,5,6)
    # Reins from the bit to just in front of the rider's left hand.
    b('L', 2, 2, 24, 24, 3, 6)
    if not ridden:
        left = body.mirror(f'{faction}_steed_body_l')
        for m in (body, left):
            m.dye = dict(DYE[faction])
        return [body, left], {'leg.upper.r': body.id, 'leg.upper.l': left.id,
                              **{f'{slot}.{s}': f'{faction}_mount_{name}_{s}' for slot, name in (('leg.lower', 'shin'), ('foot', 'foot')) for s in 'lr'}}
    pair('body', body, 'leg.upper')

    # The beast's thigh leans back as it goes down, the shank comes forward again.
    shin = Model(f'{faction}_mount_shin_r', 4, 11, 8, [2, 9, 5])
    main, shade = ('c', 'C') if ember else ('c', 'A')
    for y in range(11):                             # 0 is the hock, 9 the joint
        z = 1 + round(y * 3 / 9) if y <= 9 else 4
        thick = 1 if y < 3 else 2 if y < 6 else 3
        x0, x1 = (1, 2) if y < 6 else (0, 3)
        shin.fill(shade if y < 4 else main, x0, x1, y, y, max(0, z - (thick > 2)), min(7, z + thick))
    for y in range(2,10,2):
        z=1+round(y*3/9)
        if ember:
            shin.fill('7',2,2,y,y,z,z+1)
        else:
            shin.fill('A',2,2,y,y,z,z)
    if ember:
        shin.fill('C',0,0,7,9,4,5)
    else:
        shin.fill('A',1,1,3,5,3,3)
    pair('shin', shin, 'leg.lower')
    foot = Model(f'{faction}_mount_foot_r', 5, 8, 11, [2.5, 7, 3])
    for y in range(8):
        z = 2 + round((7 - y) * 3 / 7)
        foot.fill(shade, 1, 3, y, y, z, z + 1)
        foot.fill('.', 1, 1, y, y, z, z + 1) if y > 5 else None
    foot.fill(shade, 0, 4, 0, 1, 4, 7)
    for x in (0, 2, 4):
        foot.fill('A' if ember else 'k', x, x, 0, 0, 8, 9 if x != 2 else 10)
    foot.fill('.', 1, 1, 0, 1, 7, 7).fill('.', 3, 3, 0, 1, 7, 7)
    foot.fill('A' if ember else 'k', 2, 2, 0, 0, 2, 3)
    # Toes retain existing length but now have articulated knuckles and claw tips.
    for x in (0,2,4):
        foot.fill('7' if ember else 'c',x,x,1,1,6,7)
        foot.fill('A' if ember else 'k',x,x,0,0,8,8)
    pair('foot', foot, 'foot')
    return made, parts


def rider_joints(humanoid, v):
    """Where the base bones sit on a rider: the upper body as it was, raised."""
    joints = {b['name']: b['pivot'] for b in humanoid['bones']}
    joints['hips'] = v(0, SEAT, 0)
    for side, s in (('l', -1), ('r', 1)):
        joints[f'leg.{side}'] = v(0, 0, 0)
        joints[f'shin.{side}'] = v(s * KNEE_X, KNEE - SEAT, KNEE_Z)
        joints[f'foot.{side}'] = v(0, HOCK - KNEE, HOCK_Z - KNEE_Z)
    return joints


# The states whose shared clip would swing a person's thighs.
OWN = {'idle': 'rider.idle', 'walk': 'rider.walk', 'run': 'rider.run', 'jump': 'rider.jump', 'death': 'rider.death',
       'crouch': 'rider.idle', 'crouchWalk': 'rider.walk', 'stagger': 'rider.stagger', 'knockdown': 'rider.knockdown',
       'kick': 'attack'}


def rider_states(states):
    return [dict(s, clip=OWN.get(s['state'], s['clip'])) for s in states]


def rider_clips(clip, track):
    def gait(name, length, amount, lift, bob, lean):
        """Two legs half a stride apart. A foot stays level while it carries
        weight and folds forward under the body on its way to the next step."""
        half, tracks = length / 2, []
        for side, late in (('l', False), ('r', True)):
            shin = [(-amount, 0, 0), (amount, 0, 0), (0, 0, 0), (-amount, 0, 0)]
            foot = [(amount * .7, 0, 0), (-amount * .5, 0, 0), (-lift, 0, 0), (amount * .7, 0, 0)]
            times = [0, half, half * 1.5, length]
            if late:  # the same keys, half a stride on
                shin = [shin[1], shin[2], shin[0], shin[1]]
                foot = [foot[1], foot[2], foot[0], foot[1]]
                times = [0, half / 2, half, length]
            tracks += [track(f'shin.{side}', times, shin), track(f'foot.{side}', times, foot)]
        beat = [0, length / 4, half, length * .75, length]
        return clip(name, length, True, *tracks,
                    track('hips', beat, [(lean, 0, 0), (lean + 2, 0, 0)] * 2 + [(lean, 0, 0)],
                          [(0, 0, 0), (0, bob, 0), (0, 0, 0), (0, bob, 0), (0, 0, 0)]),
                    track('spine', beat, [(4, 0, 0), (0, 0, 0)] * 2 + [(4, 0, 0)]), *reins(length, 4))

    def reins(length, give):
        """Left hand on the reins, weapon held low and clear of the neck."""
        t = [0, length / 2, length]
        return [track('arm.l', t, [(-34, 0, 14), (-34 - give, 0, 14), (-34, 0, 14)]),
                track('forearm.l', t, [(-42, 0, 0)] * 3),
                track('arm.r', t, [(-8, 0, 16), (-8 + give, 0, 18), (-8, 0, 16)]),
                track('forearm.r', t, [(-34, 0, 0)] * 3)]

    def fold(times, down, back=False):
        """Both legs fold until the beast's belly is near the ground."""
        shin, foot = [(0, 0, 0)] + [(62, 0, 0)] * down, [(0, 0, 0)] + [(-124, 0, 0)] * down
        if back:
            shin.append((0, 0, 0)), foot.append((0, 0, 0))
        return [track(f'{b}.{s}', times, k) for s in 'lr' for b, k in (('shin', shin), ('foot', foot))]

    return [
        clip('rider.idle', 2.8, True,
             track('hips', [0, 1.4, 2.8], [(0, 0, 0), (0, 0, 0), (0, 0, 0)], [(0, 0, 0), (0, .015, 0), (0, 0, 0)]),
             track('spine', [0, 1.4, 2.8], [(0, 0, 0), (2, 0, 0), (0, 0, 0)]), *reins(2.8, 2)),
        gait('rider.walk', .8, 22, 38, .03, 0),
        gait('rider.run', .5, 38, 66, .08, 3),
        clip('rider.jump', .55, False, *fold([0, .2, .55], 1, True),
             track('spine', [0, .15, .55], [(0, 0, 0), (12, 0, 0), (0, 0, 0)])),
        # Rocked back on its haunches; the rider hangs on.
        clip('rider.stagger', .6, False,
             track('hips', [0, .15, .6], [(0, 0, 0), (-12, 0, 3), (0, 0, 0)], [(0, 0, 0), (0, -.04, -.16), (0, 0, 0)]),
             track('spine', [0, .15, .6], [(0, 0, 0), (-16, 10, 0), (0, 0, 0)]),
             track('head', [0, .15, .6], [(0, 0, 0), (-14, 0, 0), (0, 0, 0)]),
             track('arm.r', [0, .15, .6], [(0, 0, 0), (-50, 0, 45), (0, 0, 0)]),
             track('shin.l', [0, .15, .6], [(0, 0, 0), (-24, 0, 0), (0, 0, 0)]),
             track('shin.r', [0, .15, .6], [(0, 0, 0), (20, 0, 0), (0, 0, 0)])),
        # Down on its belly with the rider slumped over the neck.
        clip('rider.knockdown', 1.5, False, *fold([0, .3, 1.5], 2),
             track('hips', [0, .3, 1.5], [(0, 0, 0), (0, 0, 7), (0, 0, 7)], [(0, 0, 0), (0, -.56, 0), (0, -.56, 0)]),
             track('spine', [0, .3, 1.5], [(0, 0, 0), (34, 0, 0), (34, 0, 0)]),
             track('arm.l', [0, .3, 1.5], [(0, 0, 0), (-40, 0, -20), (-40, 0, -20)]),
             track('arm.r', [0, .3, 1.5], [(0, 0, 0), (-40, 0, 30), (-40, 0, 30)])),
        # The two go over on their side together.
        clip('rider.death', 1.0, False,
             track('hips', [0, .5, .8, 1.0], [(0, 0, 0), (0, 0, 42), (0, 0, 80), (0, 0, 78)],
                   [(0, 0, 0), (0, -.3, 0), (0, -.92, 0), (0, -.9, 0)]),
             track('spine', [0, .5, 1.0], [(0, 0, 0), (0, 0, 14), (-6, 0, 8)]),
             track('arm.l', [0, .8], [(0, 0, 0), (-30, 0, -40)]), track('arm.r', [0, .8], [(0, 0, 0), (-60, 0, 30)]),
             track('shin.l', [0, .8], [(0, 0, 0), (30, 0, 0)]), track('foot.l', [0, .8], [(0, 0, 0), (-60, 0, 0)]),
             track('shin.r', [0, .8], [(0, 0, 0), (-18, 0, 0)]), track('foot.r', [0, .8], [(0, 0, 0), (-20, 0, 0)])),
    ]
