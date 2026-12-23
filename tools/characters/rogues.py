"""Rogues: a deep hood, a masked face and bound limbs, on the unchanged humanoid rig.

A first look to polish. As with the defenders, the town's coat stays a real worn
item, so only the head, legs and hands are a Rogue's own. The knives are items too.

Every town's is here whole, its colours and its own touches too, so the files of the
towns (tools/looks) stay as they are.

Letters: t T the hood and its shade, u the mask and what lies in shadow, p P the
trousers, l L the bindings, g G the buckles.
"""
from copy import deepcopy

from looks import cut
from looks.shape import dots

DYE = {
    'ember': {'t': '#7d3a34', 'T': '#4c2529', 'u': '#251a20', 'p': '#4a3436', 'P': '#2b2126', 'l': '#8a5f42', 'L': '#3b2726', 'g': '#d99a4e', 'G': '#8f6238'},
    'tide': {'t': '#2f6677', 'T': '#1f4152', 'u': '#14222e', 'p': '#33485a', 'P': '#1d2b38', 'l': '#7b8072', 'L': '#2b3a40', 'g': '#a9c4bd', 'G': '#6b8b90'},
    'briar': {'t': '#4a7a3a', 'T': '#2c4a29', 'u': '#1b2219', 'p': '#4c3f2e', 'P': '#2a2a20', 'l': '#8b7044', 'L': '#33291d', 'g': '#c9e06a', 'G': '#8f7a49'},
    'dusk': {'t': '#54417a', 'T': '#33274d', 'u': '#1a1526', 'p': '#40384f', 'P': '#262033', 'l': '#8d83a6', 'L': '#352f41', 'g': '#e4dcf4', 'G': '#9d92b8'},
}


def rogue_art(assets, faction, Model):
    ember = cut(faction) == 'ember'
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
    # The hood closes over the ears and the back of the neck, and its lip shades the brow.
    head.fill('T', 1, 7, 0, 6, 0, 1).fill('T', 0, 0, 1, 5, 1, 6).fill('T', 8, 8, 1, 5, 1, 6)
    head.fill('t', 1, 7, 5, 6, 1, 7).fill('t', 2, 6, 7, 7, 1, 6).fill('T', 1, 7, 5, 5, 8, 8)
    head.fill('t', 0, 0, 4, 5, 2, 6).fill('t', 8, 8, 4, 5, 2, 6)
    # A mask to under the eyes, which alone show.
    head.fill('u', 1, 7, 0, 2, 7, 7).fill('u', 1, 1, 0, 4, 6, 7).fill('u', 7, 7, 0, 4, 6, 7).fill('u', 2, 6, 4, 4, 7, 7)
    if ember:
        # Drawn up to a point that leans back.
        head.fill('t', 3, 5, 8, 8, 0, 4).fill('T', 4, 4, 9, 9, 0, 2).fill('g', 4, 4, 6, 6, 8, 8)
    else:
        # Flat on top, wound with a scarf whose end hangs from one side.
        head.fill('l', 0, 8, 6, 6, 2, 6).fill('l', 1, 7, 6, 6, 7, 7).fill('l', 1, 7, 6, 6, 1, 1)
        head.fill('l', 0, 0, 2, 5, 1, 2).fill('L', 0, 0, 0, 1, 1, 2).fill('g', 2, 2, 6, 6, 8, 8)
    if faction == 'briar':
        # Thorns along the hood's crest and a leaf over each ear.
        dots(head, 'g', (4, 9, 4), (4, 8, 5), (4, 7, 7), (0, 3, 4), (8, 3, 4), (0, 2, 3), (8, 2, 3))
    elif faction == 'dusk':
        # The hood falls behind in a long tail, a pale star on the brow in place of the pin.
        head.fill('t', 3, 5, 8, 8, 0, 3).fill('T', 3, 5, 7, 8, 0, 0)
        dots(head, 't', (2, 6, 8))
        dots(head, 'g', (4, 6, 8))
    for side in ('l', 'r'):
        # Close trousers under bindings, and a strap with a sheath on one thigh.
        thigh, shin, hand = piece('leg.upper.' + side, 'thigh_' + side, front=1), piece('leg.lower.' + side, 'shin_' + side, front=1), piece('hand.' + side, 'hand_' + side)
        if (side == 'l') == ember:
            thigh.fill('L', 0, 3, 3, 3, 0, 3).fill('u', 1, 2, 1, 4, 4, 4).fill('g', 1, 2, 4, 4, 4, 4).fill('G', 1, 1, 3, 3, 4, 4)
        else:
            thigh.fill('l', 0, 3, 1, 1, 0, 3)
        for y, ch in ((1, 'l'), (2, 'L'), (3, 'l'), (4, 'L')):
            shin.fill(ch, 0, 3, y, y, 0, 3)
        shin.fill('u', 1, 2, 4, 5, 4, 4)
        hand.fill('L', 0, 2, 2, 2, 0, 2).fill('u', 0, 2, 1, 1, 0, 2)
    return result, parts


def rogue_rig(humanoid, faction, parts):
    rig = deepcopy(humanoid)
    rig['id'] = f'{faction}_rogue'
    for part in rig['parts']:
        part['model'] = parts.get(part['name'], part['model'])
    return rig
