"""Briarfell: hedge folk in leaf green, bark brown and brass, thorns on everything.

The faction sculpts start from Ember's.
"""
from .shape import beast, dots, grow

CUT = 'ember'

COAT = {'t': '#569d44', 'T': '#3b652e', 'i': '#6b4d33', 'I': '#3a2a20', 'g': '#c2985a', 'm': '#e9cb7f',
        'k': '#8ed65d', 'u': '#3c4b34'}
WORKER_HEAD = {'T': '#3b652e', 't': '#5b9f4d', '4': '#cb985c', '5': '#32432e', '6': '#47823d'}
WORKER_LEGS = {'p': '#71573d', 'P': '#354b32', 'H': '#a68b59', 'J': '#415d3e', '4': '#bba271', 'Y': '#876e4c'}
FOLK = {'t': '#7da35a', 'T': '#46663a', '4': '#d9c58c', '5': '#33432d', 'l': '#8f6f46', 'L': '#4a3824', 'g': '#d8b45e',
        'H': '#c9bd8c', 'p': '#71573d', 'P': '#4b3b2a', 'J': '#8a7a55', 'Y': '#9a8a62', 'b': '#6a5034', 'B': '#30281f',
        '6': '#a3bf62', 'f': '#86683f', 'F': '#443323'}
CREW = {'p': '#5d4a35', 'P': '#2e392b', 'G': '#ac9158', 'g': '#d7c37e', 'L': '#303b2d', 'l': '#8f734d'}
MILITIA = {'p': '#5d4a35', 'P': '#2e352c', 'l': '#91794f', 'L': '#313f2e', 'g': '#ccaf67', 'G': '#947b49',
           't': '#559f45', 'T': '#3a6230', 'H': '#bda169', 'J': '#4b6a46'}
GUARD = {**MILITIA, 'p': '#405f3b'}
MOUNT = {'c': '#6a5136', 'C': '#463524', '7': '#93754e', '9': '#5b9a3e', 'A': '#d8caa0', 'k': '#2b2119',
         'r': '#d6ff65', 'Q': '#4c8a40', 'g': '#cb985c', 'l': '#76593d', 'L': '#32432e', 'p': '#71573d',
         'P': '#354b32', 'b': '#407639', 'B': '#30352d'}
CALLED = {'C': '#2b2018', 'c': '#5a4229', 'i': '#7d6140', 'b': '#3d2d1e', 'm': '#56a543', 'q': '#62da50',
          'r': '#d2ff74', 'u': '#f5f2b1'}
RAISED = {'C': '#231c16', 'c': '#5f5240', 'k': '#a8a183', 'r': '#c9f56d', 'e': '#467938', 'm': '#847564',
          'M': '#3d3427', 'p': '#384033', 'P': '#262119', 'l': '#6d9a4d', 'h': '#2f4026', 'u': '#d6d9b4'}


def finish(m, piece):
    if piece == 'helm_expedition':
        # A bark cap under a wreath of thorns, with a stag beetle's two horns.
        m.fill('.', 4, 4, 8, 8, 3, 5).fill('i', 4, 4, 7, 7, 2, 6)
        grow(m, left=2, right=2, up=2)                      # the head's middle is x 6 now
        for s in (-1, 1):
            at = lambda n: 6 + s * n
            dots(m, 'I', (at(3), 6, 4), (at(4), 7, 4))
            dots(m, 'g', (at(5), 8, 4), (at(5), 9, 4))
            dots(m, 'm', (at(4), 10, 4))
            dots(m, 'k', (at(3), 5, 2), (at(2), 7, 6), (at(1), 8, 3), (at(3), 6, 6))
            dots(m, 'g', (at(2), 8, 6), (at(2), 8, 2))
        dots(m, 'm', (6, 8, 6)).fill('k', 6, 6, 8, 8, 1, 2)
    elif piece == 'torso':
        # Overlapping leaves for a cape, and a bramble wound across the bark plate.
        grow(m, left=1, right=1, up=1, back=1)              # the middle is x 5
        for y, x0, x1 in ((8, 2, 8), (7, 1, 9), (6, 1, 9), (5, 2, 8), (4, 2, 8), (3, 3, 7), (2, 3, 7), (1, 4, 6)):
            for x in range(x0, x1 + 1):
                # Every second row hangs in points.
                if y % 2 or (x + y // 2) % 2:
                    m.fill('k' if (x + y) % 3 == 0 else 't' if y % 2 else 'T', x, x, y, y, 0, 0)
        for x, y in ((2, 7), (3, 6), (4, 6), (5, 5), (6, 4), (7, 4), (8, 3)):
            m.fill('T', x, x, y, y, m.d - 1, m.d - 1)
        dots(m, 'k', (3, 7, m.d - 1), (6, 5, m.d - 1), (8, 4, m.d - 1))
        dots(m, '.', (3, 3, m.d - 1), (7, 3, m.d - 1))      # the bark splits to a point below
        for x in (0, 10):                                   # a thorn on each shoulder
            dots(m, 'i', (x, 8, 3), (x, 8, 4))
            dots(m, 'g', (x, 9, 3))
    elif piece.startswith('forearm'):
        dots(m, 'k', (1, 2, 0), (1, 1, 2))
    elif piece in ('worker_head', 'militia_head'):
        # Leaf points round the brim, a sprig on top.
        front = 7
        dots(m, 'k' if piece == 'militia_head' else '6', (2, 5, front), (4, 5, front), (6, 5, front))
        m.fill('.', 1, 1, 6, 6, 1, 2).fill('.', 7, 7, 6, 6, 1, 2)
        dots(m, 't', (4, 8, 1), (5, 8, 0), (3, 7, 1), (5, 7, 1))
        m.dye['k'] = COAT['k']
    elif piece == 'folk_head':
        # A cap of overlapping leaves, its points hanging over the brow, with a stalk on top.
        grow(m, up=1)
        m.fill('.', 1, 1, 3, 4, 0, 1)                       # no knot behind
        for x in (2, 4, 6):
            dots(m, '6', (x, 5, 7), (x, 5, 1))
        m.fill('t', 1, 1, 5, 6, 3, 5).fill('t', 7, 7, 5, 6, 3, 5)
        dots(m, 'L', (4, 9, 3)).fill('6', 5, 6, 9, 9, 3, 3)
    elif piece == 'folk_torso':
        # A short cape of leaves in place of the apron's ties, a hem in points.
        front = m.d - 2
        for y, x0, x1 in ((8, 1, 7), (7, 0, 8), (6, 0, 8)):
            for x in range(x0, x1 + 1):
                if y > 6 or x % 2 == 0:
                    m.fill('6' if (x + y) % 3 == 0 else 'T', x, x, y, y, 0, 0)
        m.fill('.', 5, 7, 2, 3, front, front + 1)           # one pocket, not two
        for x in (1, 3, 5, 7):
            dots(m, 'T', (x, 1, front - 1))
        dots(m, '6', (4, 7, front), (5, 8, front))          # a sprig at the throat
    elif piece.startswith('mount_body'):
        # A stag's branching antlers for the runner's horns.
        b = beast(m)
        b('.', 2, 3, 29, 31, 5, 7)
        grow(m, up=4)
        b('A', 2, 2, 29, 31, 6, 6)
        b('A', 3, 3, 31, 34, 5, 5)
        b('A', 4, 4, 34, 36, 4, 4)
        for x, y, z in ((3, 32, 6), (3, 33, 7), (4, 33, 5), (5, 36, 3), (5, 35, 4), (4, 32, 4)):
            b('A', x, x, y, y, z, z)
    elif piece == 'raised_head':
        dots(m, 'l', (2, 6, 4), (3, 6, 3), (4, 6, 4))

    # Second pass: hammered leaf plate, thorn-shaped shoulder pieces and forest craft.
    if piece == 'torso':
        z = m.d - 1
        for y, rows in ((7, '..gT.i.Tg..'), (6, '..gktmtkg..'), (5, '..IttmttI..'),
                        (4, '...gTgTg...'), (3, '....gmg....')):
            for x, ch in enumerate(rows):
                if ch != '.':
                    dots(m, ch, (x, y, z))
        for s in (-1, 1):
            x = 5 + s * 4
            m.fill('I', x, x, 7, 8, 3, 5)
            dots(m, 'g', (x+s, 8, 4), (x, 8, 5))
            dots(m, 'k', (x, 7, 6))
        # Cape veins radiate toward its hem rather than forming a checkerboard.
        for y in range(2, 8):
            dots(m, 'g', (5, y, 0))
            if y in (4, 6):
                dots(m, 'T', (3, y, 0), (7, y, 0))
    elif piece == 'helm_expedition':
        z = m.d - 1
        for s in (-1, 1):
            dots(m, 'g', (6+s*3, 7, 6), (6+s*4, 8, 4))
            dots(m, 'k', (6+s*2, 7, z), (6+s, 8, 6))
            dots(m, 'm', (6+s*4, 9, 5))
        dots(m, 'm', (6, 7, z), (6, 6, z))
    elif piece == 'worker_head':
        dots(m, '4', (2, 6, 7), (6, 6, 7), (4, 5, 8))
        dots(m, '6', (3, 7, 2), (4, 8, 2), (5, 7, 2))
        dots(m, 'T', (1, 5, 3), (7, 5, 3))
    elif piece == 'folk_torso':
        z = m.d - 2
        for x, y in ((2, 5), (3, 4), (4, 3), (5, 2), (6, 1)):
            dots(m, 'L', (x, y, z))
            dots(m, '6', (x, y, z-1))
        dots(m, '4', (3, 3, z), (4, 3, z), (4, 2, z))
        dots(m, 'H', (2, 2, z), (2, 1, z))
    elif piece.startswith('upper_arm'):
        dots(m, 'g', (1, 4, 2))
        dots(m, 'k', (1, 3, 2))


# ---- Its town ----
# Moss-grown stone, pale daub between dark green timbers. The engine's masonry shader reads a tile's
# colour for what it is made of: little colour is plaster, a warm strong one wood, the rest stone.
TILES = {'stone': '#76806a', 'wall': '#cdd6c0', 'floor': '#8f7a4e', 'ramp': '#7a6440', 'rungs': '#6a5a2e',
         'timber': '#2f4a2c', 'road': '#9a9478'}
INKS = {'post': '#6f5636', 'dark': '#3f3222', 'linen': '#d9cfa8', 'cream': '#efe6c4', 'cloth': '#3f7a38',
        'light': '#7fbf4f', 'badge': '#d9c25a'}


def bed(b):
    """In 1/64 of a cell, x and z from its middle, y from its floor. The pillow is at +z."""
    b(-30, 30, 7, 25, -30, 30, 'dark')                          # a box of planks filled with moss
    b(-29, 29, 25, 35, -29, 29, 'linen')
    b(-29, 29, 35, 45, -29, 9, 'cloth')
    b(-22, 22, 36, 47, 15, 27, 'cream')
    for x, z in ((-20, -22), (0, -22), (20, -22), (-10, -10), (10, -10), (-20, 2), (0, 2), (20, 2)):
        b(x - 4, x + 4, 45, 47, z - 3, z + 3, 'light')          # leaves sewn on the quilt
    for x in (-32, 25):
        b(x, x + 7, 0, 46, -32, -25, 'post')
        b(x, x + 7, 0, 60, 25, 32, 'post')
    for x0, x1, top in ((-25, -9, 54), (-9, 9, 62), (9, 25, 54)):
        b(x0, x1, 28, top, 27, 31, 'dark')                      # a headboard cut like a hedge


def banner(b):
    """The same measures. It hangs on all four sides."""
    b(-6, 6, 0, 58, -6, 6, 'dark')
    b(-29, 29, 58, 64, -29, 29, 'post')
    # A leaf: rows that widen and close again, with its rib over them.
    leaf = ((14, 18, 2), (18, 24, 7), (24, 34, 11), (34, 40, 8), (40, 45, 4))
    for side in (-1, 1):
        for turn in (False, True):
            def hang(a0, a1, y0, y1, out0, out1, ink):
                z0, z1 = sorted((side * out0, side * out1))
                b(z0, z1, y0, y1, a0, a1, ink) if turn else b(a0, a1, y0, y1, z0, z1, ink)
            hang(-23, 23, 12, 58, 26, 28, 'cloth')
            for a in (-23, -7, 9):                              # its hem in three points
                hang(a, a + 14, 6, 12, 26, 28, 'cloth')
                hang(a + 4, a + 10, 2, 6, 26, 28, 'light')
            for y0, y1, w in leaf:
                hang(-w, w, y0, y1, 28, 29, 'light')
            hang(-1, 1, 12, 49, 29, 30, 'badge')
