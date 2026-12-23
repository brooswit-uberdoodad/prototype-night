"""Rogues: a deep hood, a masked face and bound limbs, on the unchanged humanoid rig.

Four distinct scouting traditions. As with the defenders, the town's coat stays a real worn
item, so only the head, legs and hands are a Rogue's own. The knives are items too.

Every town's is here whole, its colours and its own touches too, so the files of the
towns (tools/looks) stay as they are.

Letters: t T the hood and its shade, u the mask and what lies in shadow, p P the
trousers, l L the bindings, g G the buckles.
"""
from copy import deepcopy

from looks.shape import dots

DYE = {
    'ember': {'t': '#7d3a34', 'T': '#4c2529', 'u': '#251a20', 'p': '#4a3436', 'P': '#2b2126', 'l': '#8a5f42', 'L': '#3b2726', 'g': '#d99a4e', 'G': '#8f6238'},
    'tide': {'t': '#2f6677', 'T': '#1f4152', 'u': '#14222e', 'p': '#33485a', 'P': '#1d2b38', 'l': '#7b8072', 'L': '#2b3a40', 'g': '#a9c4bd', 'G': '#6b8b90'},
    'briar': {'t': '#4a7a3a', 'T': '#2c4a29', 'u': '#1b2219', 'p': '#4c3f2e', 'P': '#2a2a20', 'l': '#8b7044', 'L': '#33291d', 'g': '#c9e06a', 'G': '#8f7a49'},
    'dusk': {'t': '#54417a', 'T': '#33274d', 'u': '#1a1526', 'p': '#40384f', 'P': '#262033', 'l': '#8d83a6', 'L': '#352f41', 'g': '#e4dcf4', 'G': '#9d92b8'},
}


def rogue_art(assets, faction, Model):
    result, parts = [], {}

    def piece(slot, name, side=0, up=0, front=0):
        old = assets[name]
        m = Model(f'{faction}_rogue_{name}', old.w + 2 * side, old.h + up, old.d + 2 * side + front, [old.pivot[0] + side, old.pivot[1], old.pivot[2] + side])
        m.dye = {**old.dye, **DYE[faction]}
        for y, layer in enumerate(old.grid):
            for z, row in enumerate(layer):
                m.grid[y][z + side][side:side + old.w] = row[:]
        result.append(m)
        parts[slot] = m.id
        return m

    head = piece('head', 'head', side=1, up=3)
    # Shape a fitted hood around a recessed face, rather than a square helmet.
    head.fill('T', 1, 7, 0, 5, 0, 1).fill('T', 0, 0, 1, 5, 1, 6).fill('T', 8, 8, 1, 5, 1, 6)
    head.fill('t', 1, 7, 5, 6, 1, 7).fill('t', 2, 6, 7, 7, 1, 6)
    head.fill('t', 0, 0, 4, 5, 2, 5).fill('t', 8, 8, 4, 5, 2, 5)
    head.fill('u', 1, 7, 0, 2, 7, 7).fill('u', 1, 1, 0, 4, 6, 7).fill('u', 7, 7, 0, 4, 6, 7)
    head.fill('T', 2, 6, 2, 2, 8, 8).fill('l', 3, 5, 1, 1, 8, 8)
    # Face remains legible at a distance: low shadowed brow, unobstructed eyes.
    head.fill('T', 1, 7, 5, 5, 8, 8).fill('s', 2, 6, 3, 4, 7, 7)
    dots(head, 'e', (2, 3, 7), (6, 3, 7))
    if faction == 'ember':
        # Tall folded soot hood, brass brow clasp, flared split neck protection.
        head.fill('t', 2, 6, 7, 7, 0, 5).fill('T', 3, 5, 8, 8, 0, 4).fill('t', 4, 4, 9, 9, 0, 3)
        head.fill('L', 0, 1, 0, 2, 1, 3).fill('L', 7, 8, 0, 2, 1, 3)
        dots(head, 'g', (4, 5, 8), (1, 1, 3), (7, 1, 3)); dots(head, 'G', (4, 4, 8), (4, 6, 7))
        head.fill('l', 1, 7, 1, 1, 7, 7)
    elif faction == 'tide':
        # Low weathered sailor's headwrap, knot and one trailing strip at the right.
        head.fill('.', 0, 8, 7, 9, 0, 8).fill('T', 1, 7, 6, 6, 1, 6)
        head.fill('l', 0, 8, 5, 5, 2, 6).fill('l', 1, 7, 5, 5, 7, 8)
        head.fill('l', 7, 8, 4, 6, 0, 1).fill('L', 8, 8, 0, 3, 0, 2)
        head.fill('u', 2, 6, 0, 2, 8, 8); dots(head, 'g', (2, 5, 8), (7, 4, 0))
    elif faction == 'briar':
        # Asymmetric leaf-cowl; layered pointed leaves wrap the left temple and back.
        head.fill('T', 1, 3, 7, 8, 1, 4).fill('t', 1, 1, 9, 9, 2, 3)
        head.fill('t', 0, 0, 2, 5, 2, 5).fill('T', 8, 8, 1, 4, 0, 3)
        dots(head, 'g', (1, 8, 4), (0, 5, 5), (0, 4, 4), (0, 2, 3), (3, 7, 6), (6, 6, 7))
        dots(head, 'G', (2, 6, 8), (1, 5, 8), (7, 1, 7)); head.fill('l', 2, 6, 1, 1, 8, 8)
    else:
        # Dusk watch: broad deep velvet cowl with a pointed tail, silver crescent clasp.
        head.fill('T', 1, 7, 7, 7, 0, 5).fill('t', 3, 5, 8, 8, 0, 4).fill('T', 4, 4, 9, 9, 0, 2)
        head.fill('T', 0, 0, 0, 4, 0, 2).fill('T', 8, 8, 0, 4, 0, 2)
        head.fill('u', 1, 7, 0, 2, 8, 8); dots(head, 'g', (4, 6, 8), (3, 5, 8), (5, 5, 8))
        dots(head, 'G', (4, 4, 8), (2, 1, 8), (6, 1, 8))
    # Close trousers, asymmetrical utility straps and small grip-safe gloves.
    for side in ('l', 'r'):
        thigh, shin, hand = piece('leg.upper.' + side, 'thigh_' + side, front=1), piece('leg.lower.' + side, 'shin_' + side, front=1), piece('hand.' + side, 'hand_' + side)
        thigh.fill('p').fill('P', 0, 0, 0, thigh.h-1, 0, 2).fill('P', 3, 3, 0, thigh.h-1, 0, 2)
        # Leave the extra front row empty except where the carried kit protrudes.
        thigh.fill('.', 0, 3, 0, thigh.h-1, 4, 4)
        if (side == 'l') == (faction in ('ember', 'briar')):
            thigh.fill('L', 0, 3, 3, 3, 0, 3).fill('u', 1, 2, 1, 4, 4, 4)
            thigh.fill('l', 1, 2, 3, 4, 4, 4); dots(thigh, 'g', (1, 3, 4), (2, 4, 4))
        else:
            thigh.fill('l', 0, 3, 1, 1, 0, 3).fill('L', 0, 3, 2, 2, 0, 3)
            dots(thigh, 'G', (1, 1, 3), (2, 2, 3))
        shin.fill('p').fill('.', 0, 3, 0, shin.h-1, 4, 4)
        for y, ch in ((1, 'l'), (2, 'L'), (3, 'l'), (4, 'L')):
            shin.fill(ch, 0, 3, y, y, 0, 3)
        if faction == 'ember': shin.fill('G', 1, 2, 4, 5, 4, 4).fill('u', 1, 2, 4, 4, 4, 4)
        elif faction == 'tide': dots(shin, 'g', (0, 1, 3), (3, 3, 3)); shin.fill('L', 1, 2, 0, 0, 3, 4)
        elif faction == 'briar': dots(shin, 'g', (1, 2, 4), (2, 3, 4), (1, 4, 4)); shin.fill('T', 1, 2, 5, 5, 4, 4)
        else: shin.fill('u', 1, 2, 3, 5, 4, 4); dots(shin, 'g', (1, 4, 4), (2, 3, 4))
        # Preserve the base fist dimensions and knife grip; paint only occupied voxels.
        for layer in hand.grid:
            for row in layer:
                for j, v in enumerate(row):
                    if v != '.': row[j] = 'u'
        hand.fill('L', 0, 2, 2, 2, 0, 2).fill('l', 0, 2, 1, 1, 0, 0)
        dots(hand, 'G', (1, 2, 2))
    return result, parts


def rogue_rig(humanoid, faction, parts):
    rig = deepcopy(humanoid)
    rig['id'] = f'{faction}_rogue'
    for part in rig['parts']:
        part['model'] = parts.get(part['name'], part['model'])
    return rig
