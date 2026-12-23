"""Duskmoor: moor folk in violet, slate and pale silver, crescents and long capes.

The faction sculpts start from Tide's.
"""
from .shape import beast, dots, grow

CUT = 'tide'

COAT = {'t': '#674798', 'T': '#452d66', 'i': '#594678', 'I': '#33264a', 'g': '#9d92b8', 'm': '#dcd4ee',
        'k': '#8d75b9', 'u': '#3b2c50'}
WORKER_HEAD = {'T': '#504664', 't': '#6f5a94', '4': '#b9abd0', '5': '#3f3357', '6': '#8d7fae'}
WORKER_LEGS = {'p': '#595269', 'P': '#3d3350', 'H': '#8c8792', 'J': '#524b62', '4': '#b4a887', 'Y': '#706983'}
FOLK = {'t': '#7a6a9c', 'T': '#4b3f66', '4': '#c3b8d8', '5': '#352b47', 'l': '#857a94', 'L': '#403749', 'g': '#e2d6a4',
        'H': '#b3a9c4', 'p': '#5c5470', 'P': '#3b3350', 'J': '#8b829c', 'Y': '#7a7190', 'b': '#5b5064', 'B': '#2d2833',
        '6': '#9a8dbd', 'f': '#93879f', 'F': '#463d50'}
CREW = {'p': '#564a6b', 'P': '#3a2f4e', 'G': '#aea7bd', 'g': '#ccc8d2', 'L': '#3b3449', 'l': '#7e778d'}
MILITIA = {'p': '#514665', 'P': '#362b48', 'l': '#888270', 'L': '#3d3846', 'g': '#bbb5c4', 'G': '#8c839e',
           't': '#6a509a', 'T': '#432f65', 'H': '#ccbf9a', 'J': '#645d73'}
GUARD = {**MILITIA}
MOUNT = {'c': '#4a4063', 'C': '#2c2440', '7': '#62567f', '9': '#84789f', 'A': '#b9aecb', 'k': '#8c839e',
         'r': '#ffe08a', 'Q': '#6b4ba0', 'g': '#d8cfe6', 'l': '#6f5f74', 'L': '#37313f', 'p': '#595269',
         'P': '#3d3350', 'b': '#5b4f63', 'B': '#2b2831'}
CALLED = {'C': '#301d4f', 'c': '#513583', 'i': '#6e52a3', 'b': '#3f2866', 'm': '#9279cd', 'q': '#beaee8',
          'r': '#e5d9f5', 'u': '#f8f3ff'}
RAISED = {'C': '#352b47', 'c': '#73688e', 'k': '#bab2c6', 'r': '#e1ddff', 'e': '#433662', 'm': '#988cb6',
          'M': '#504664', 'p': '#473d5d', 'P': '#302643', 'l': '#8f7fc0', 'h': '#5d5876', 'u': '#dbd2e8'}


def finish(m, piece):
    if piece == 'helm_expedition':
        # A close hood of slate under a silver crescent moon that stands across the crown.
        m.fill('.', 0, 0, 5, 5, 0, m.d - 1).fill('.', 8, 8, 5, 5, 0, m.d - 1)
        grow(m, left=1, right=1, up=3)                      # the head's middle is x 5 now
        for y, x0, x1 in ((9, 3, 7), (10, 2, 4), (10, 6, 8), (11, 2, 2), (11, 8, 8)):
            m.fill('g', x0, x1, y, y, 3, 3)
        dots(m, 'm', (2, 11, 3), (8, 11, 3), (5, 9, 3), (2, 10, 3), (8, 10, 3))
        m.fill('I', 3, 7, 1, 4, 0, 0).fill('i', 4, 6, 0, 3, 0, 0)   # a flap down the neck
        m.fill('I', 2, 2, 2, 4, 2, 5).fill('I', 8, 8, 2, 4, 2, 5)
    elif piece == 'torso':
        # A half cape off the left shoulder and a collar that stands behind the head.
        grow(m, left=1, right=1, up=2, back=1)              # the middle is x 5
        for y in range(1, 9):
            m.fill('t' if y > 6 else 'T' if y > 2 else 'I', 0 if y > 4 else 1, 5 if y > 3 else 4, y, y, 0, 0)
        m.fill('k', 0, 0, 5, 8, 1, 3).fill('T', 0, 0, 3, 4, 1, 2)
        dots(m, 'm', (2, 6, 0), (3, 4, 0), (1, 3, 0))        # three pale stars on it
        m.fill('I', 2, 8, 9, 9, 1, 1).fill('i', 2, 8, 10, 10, 1, 1).fill('.', 4, 6, 10, 10, 1, 1)
        m.fill('I', 2, 2, 9, 9, 2, 3).fill('I', 8, 8, 9, 9, 2, 3)
        dots(m, 'm', (1, 8, 4))
        dots(m, '.', (4, 8, m.d - 1), (6, 8, m.d - 1))      # one clasp at the throat
    elif piece.startswith('forearm'):
        dots(m, 'm', (1, 2, 0), (1, 2, 2))
    elif piece == 'worker_head':
        # The brim droops before and behind, and a lamp stub sits in the band.
        m.fill('.', 0, 0, 5, 5, 0, 8).fill('.', 8, 8, 5, 5, 0, 8)
        dots(m, '4', (4, 6, 8), (4, 7, 7))
        m.fill('5', 2, 6, 4, 4, 0, 0)
    elif piece == 'militia_head':
        # The wrap runs to a peak behind.
        grow(m, up=max(0, 10 - m.h))
        m.fill('t', 3, 5, 8, 8, 1, 4).fill('T', 4, 4, 9, 9, 0, 2).fill('T', 3, 5, 6, 7, 0, 0)
    elif piece == 'folk_head':
        # The hood comes to a soft peak that falls to one side, a pale star at its tip.
        m.fill('.', 8, 8, 3, 5, 0, 2)                       # nothing hangs behind the ear
        grow(m, right=1, up=1)
        m.fill('T', 4, 6, 8, 8, 2, 4).fill('t', 6, 8, 9, 9, 3, 3).fill('t', 8, 8, 7, 8, 3, 3)
        dots(m, 'g', (8, 6, 3))
    elif piece == 'folk_torso':
        # A long shawl crossed at the breast, its tail lower on one side.
        m.fill('T', 0, 3, 3, 4, 0, 0).fill('t', 0, 2, 1, 2, 0, 0)
        front = m.d - 2
        for x, y in ((6, 6), (5, 5), (4, 4), (3, 3), (2, 2)):
            dots(m, '6', (x, y, front - 1), (x, y - 1, front - 1))
        dots(m, 'g', (4, 4, front))                         # a round clasp where it crosses
        dots(m, '.', (4, 6, front + 1), (4, 7, front + 1))
    elif piece.startswith('mount_body'):
        # A crow for the wader: a short dark bill, no crest, a hackle at the throat.
        b = beast(m)
        b('.', 0, 1, 28, 29, 13, 14)
        b('A', 0, 0, 27, 27, 11, 12)
        b('.', 0, 1, 31, 32, 1, 5)
        b('C', 0, 1, 31, 31, 5, 9)
        for y, z in ((24, 9), (22, 10), (20, 10)):
            b('C', 0, 1, y, y + 1, z, z)
        b('g', 1, 1, 24, 24, 9, 9)
    elif piece == 'raised_head':
        dots(m, 'r', (3, 5, 6))

    # Second pass: fluted slate breastplate, lunar silverwork and asymmetric cloth.
    if piece == 'torso':
        z = m.d - 1
        for y, rows in ((7, '..giiIiig..'), (6, '..Igmmiig..'), (5, '..IgmImig..'),
                        (4, '...Immig...'), (3, '...Igigi...'), (2, '....IgI....')):
            for x, ch in enumerate(rows):
                if ch != '.':
                    dots(m, ch, (x, y, z))
        for x in (1, 9):
            m.fill('I', x, x, 7, 8, 3, 5)
            dots(m, 'g', (x, 8, 4), (x, 7, 6))
        dots(m, 'm', (0, 8, 4), (10, 7, 4))
        # A falling constellation on the cape with a silver hem.
        for x, y in ((1, 7), (2, 6), (4, 6), (3, 4), (2, 2)):
            dots(m, 'm', (x, y, 0))
        m.fill('g', 1, 4, 1, 1, 0, 0)
    elif piece == 'helm_expedition':
        z = m.d - 1
        for x, y in ((3, 8), (2, 9), (3, 10), (4, 10), (4, 8), (5, 8)):
            dots(m, 'm', (x, y, 4))
        dots(m, 'g', (3, 7, z), (7, 7, z))
        dots(m, 'm', (5, 7, z), (5, 6, z))
    elif piece == 'worker_head':
        for x in (2, 6):
            dots(m, '4', (x, 5, 8), (x, 6, 7))
        dots(m, 't', (3, 7, 3), (4, 8, 3), (5, 7, 3))
    elif piece == 'folk_torso':
        z = m.d - 2
        for x, y in ((6, 6), (5, 5), (4, 4), (3, 3), (2, 2)):
            dots(m, 'T', (x, y, z))
        dots(m, 'g', (4, 4, z), (3, 3, z))
        dots(m, '6', (6, 2, z), (7, 2, z), (6, 1, z))
        dots(m, 'l', (1, 3, z), (1, 2, z))
    elif piece.startswith('upper_arm'):
        dots(m, 'g', (1, 4, 2))
        dots(m, 'm', (1, 3, 2))


# ---- Its town ----
# Violet slate throughout, near black beams. The engine's masonry shader reads a tile's colour for
# what it is made of: little colour is plaster, a warm strong one wood, a cool strong one cloth, the rest stone.
TILES = {'stone': '#6b6580', 'wall': '#8a7ca6', 'floor': '#7c6250', 'ramp': '#6b5442', 'rungs': '#b0a4c4',
         'timber': '#33264f', 'road': '#8a869a'}
INKS = {'post': '#4a3b52', 'dark': '#2b2336', 'linen': '#b7afc6', 'cream': '#e2dcee', 'cloth': '#4f2f80',
        'light': '#8c6cc4', 'badge': '#e4dcf4'}


def bed(b):
    """In 1/64 of a cell, x and z from its middle, y from its floor. The pillow is at +z."""
    b(-28, 28, 5, 23, -30, 30, 'dark')
    b(-27, 27, 23, 34, -29, 29, 'linen')
    b(-28, 28, 34, 44, -30, 11, 'cloth')
    b(-30, -28, 14, 44, -26, 9, 'cloth')                        # the cover hangs over both sides
    b(28, 30, 14, 44, -26, 9, 'cloth')
    b(-28, 28, 44, 46, 4, 11, 'light')
    b(-21, 21, 35, 46, 15, 26, 'cream')
    for x, z in ((-14, -20), (6, -14), (16, -24), (-4, -4)):    # stars on it
        b(x - 2, x + 2, 44, 46, z - 2, z + 2, 'badge')
    for x in (-32, 26):
        b(x, x + 6, 0, 32, -32, -26, 'post')
        b(x, x + 6, 0, 50, 26, 32, 'post')
    b(-26, 26, 26, 50, 28, 31, 'post')                          # a round-topped headboard
    b(-20, 20, 50, 57, 28, 31, 'post')
    b(-11, 11, 57, 62, 28, 31, 'post')


def banner(b):
    """The same measures. It hangs on all four sides."""
    b(-6, 6, 0, 58, -6, 6, 'dark')
    b(-29, 29, 58, 64, -29, 29, 'post')
    # A waning moon, and a star in its arms.
    moon = ((-4, 9, 15, 19), (-10, 2, 19, 23), (-13, -3, 23, 35), (-10, 2, 35, 39), (-4, 9, 39, 43), (5, 10, 27, 32))
    for side in (-1, 1):
        for turn in (False, True):
            def hang(a0, a1, y0, y1, out0, out1, ink):
                z0, z1 = sorted((side * out0, side * out1))
                b(z0, z1, y0, y1, a0, a1, ink) if turn else b(a0, a1, y0, y1, z0, z1, ink)
            hang(-23, 23, 14, 58, 26, 28, 'cloth')
            hang(-15, 15, 8, 14, 26, 28, 'cloth')               # narrowing to one point
            hang(-7, 7, 2, 8, 26, 28, 'cloth')
            hang(-23, 23, 50, 53, 28, 29, 'light')
            for a0, a1, y0, y1 in moon:
                hang(a0, a1, y0, y1, 28, 30, 'badge')
