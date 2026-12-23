"""Sculpt the two summoned elementals on the existing shared character rigs.

Keep bone-space pivots and the authored part envelopes; the silhouettes are
built from tapered mineral plates or water lobes rather than solid cuboids.
"""
from looks import cut, dyes

DYE = {
    'ember': {
        'C': '#211e2b', 'c': '#48404c', 'i': '#6b5960',
        'b': '#342c39', 'm': '#b34432', 'q': '#ed6c36',
        'r': '#ffc25c', 'u': '#fff1b1',
    },
    'tide': {
        'C': '#15384d', 'c': '#286580', 'i': '#438ca0',
        'b': '#1d4b64', 'm': '#69c9c5', 'q': '#a1e3da',
        'r': '#d9f5e8', 'u': '#f5fff3',
    },
    **dyes('CALLED'),
}


def voxel(m, x, y, z, color):
    if 0 <= x < m.w and 0 <= y < m.h and 0 <= z < m.d:
        m.grid[y][z][x] = color


def shape(m, name, faction, h):
    """Use part-specific cross-sections: hard plates vs flowing contours."""
    w, d = m.w, m.d
    side = -1 if name.endswith('_l') else 1
    for y in range(h):
        t = (y + .5) / h
        for z in range(d):
            for x in range(w):
                nx = abs((x + .5 - w / 2) / (w / 2))
                nz = abs((z + .5 - d / 2) / (d / 2))
                if name == 'torso':
                    width = .62 + .38 * min(1, t * 2.1)
                    depth = .82 + .14 * t
                elif name == 'head':
                    width = .78 + .22 * (1 - abs(t - .53) * 1.6)
                    depth = .84 + .16 * (1 - abs(t - .48))
                elif 'upper_arm' in name or 'thigh' in name:
                    width, depth = .72 + .28 * t, .75 + .25 * t
                elif 'forearm' in name or 'shin' in name:
                    width, depth = .98 - .2 * t, .97 - .13 * t
                elif 'hand' in name:
                    width, depth = 1., .94
                else:
                    width, depth = .97, 1.
                if faction == 'ember':
                    # Bevel outer corners on an otherwise angular cross section.
                    if nx > width or nz > depth or nx / width + nz / depth > 1.62:
                        continue
                    edge = nx > width - .28 or nz > depth - .28
                    plate = (y + (x // 2) * 2 + (z // 2)) % 7
                    # Long broken seams, not a uniform noise pattern.
                    vein = (x + (y // 2) * side + 2 * (z // 3)) % 7 == 1
                    color = 'q' if edge and vein and plate < 3 else 'm' if edge and vein else 'i' if plate < 2 and y > h // 3 else 'b' if z < d // 2 or y == 0 else 'c'
                else:
                    # The narrowed waist, rounded joints and lobes read as fluid.
                    if (nx / width) ** 2 + (nz / depth) ** 2 > 1.20:
                        continue
                    curl = (x + y + z * 2) % 6
                    color = 'C' if y == 0 or z == 0 else 'b' if nz > .7 and z < d / 2 else 'm' if curl == 0 and y > 0 else 'i' if curl <= 2 or y >= h - 2 else 'c'
                voxel(m, x, y, z, color)


def detail(m, name, faction, h):
    w, d = m.w, m.d
    mid = w // 2
    if faction == 'ember':
        if name == 'torso':
            # A molten heart behind a stepped basalt rib cage.
            for y, span in ((2, 1), (3, 2), (4, 2), (5, 1)):
                for x in range(mid - span, mid + span + 1):
                    voxel(m, x, y, d - 1, 'r' if x == mid else 'q')
            voxel(m, mid, 4, d - 1, 'u')
            for side in (-1, 1):
                for y in (2, 5, 7):
                    for dx in range(2, min(5, mid + 1)):
                        voxel(m, mid + side * dx, y, d - 1, 'i' if dx < 4 else 'b')
        elif name == 'head':
            # Dark brow, hot recessed eye slots, central nose and split jaw.
            for x in range(1, w - 1):
                voxel(m, x, 5, d - 2, 'b')
                voxel(m, x, 6, d - 2, 'i')
            for x in (1, 2, w - 3, w - 2):
                voxel(m, x, 4, d - 1, 'r' if x in (2, w - 3) else 'q')
                voxel(m, x, 3, d - 1, 'C')
            voxel(m, mid - 1, 4, d - 1, 'i')
            voxel(m, mid, 4, d - 1, 'i')
            for x in range(2, w - 2):
                voxel(m, x, 1, d - 1, 'm')
            # Twin obsidian peaks, with ember-bright broken tips.
            for x in (1, w - 2):
                for y, z, col in ((h, 2, 'c'), (h, 3, 'i'), (h + 1, 2, 'm'), (h + 2, 1, 'r')):
                    voxel(m, x, y, z, col)
            voxel(m, mid, h, 4, 'q')
        elif 'upper_arm' in name or 'forearm' in name:
            # A shoulder pauldron/large knuckle plate with an exposed fault.
            for x in range(w):
                voxel(m, x, h - 2, d - 1, 'i' if x not in (0, w - 1) else 'c')
            voxel(m, w // 2, max(0, h - 3), d - 1, 'q')
        elif 'hand' in name or 'foot' in name:
            for x in range(0, w, 2):
                voxel(m, x, 0, d - 1, 'i')
                voxel(m, x, 1, d - 1, 'c')
    else:
        if name == 'torso':
            # Crossing wave ridges spiral over a dark blue centre.
            for y in range(1, h - 1):
                x = max(1, min(w - 2, mid - 2 + y // 2))
                voxel(m, x, y, d - 1, 'm')
                voxel(m, x + 1, y, d - 1, 'q')
                if y > 4:
                    voxel(m, x - 1, y, d - 1, 'r')
            for x in range(2, w - 2):
                voxel(m, x, h - 1, d - 2, 'r' if x % 2 else 'q')
        elif name == 'head':
            # Long asymmetric wave swept back over a narrow, mask-like face.
            for x in (1, w - 2):
                voxel(m, x, 3, d - 1, 'u')
                voxel(m, x, 4, d - 1, 'b')
            for x in range(2, w - 2):
                voxel(m, x, 1, d - 1, 'C')
            for y, x0, x1, z0, z1 in ((h, 1, 5, 1, 4), (h + 1, 2, 5, 1, 3), (h + 2, 4, 5, 0, 1)):
                for x in range(x0, x1 + 1):
                    for z in range(z0, z1 + 1):
                        voxel(m, x, y, z, 'r' if y == h + 2 or x == x1 else 'm')
        elif 'upper_arm' in name or 'shin' in name or 'forearm' in name:
            # A breaking foamy edge, rising diagonally along the joint.
            side = 0 if name.endswith('_l') else w - 1
            for y in range(max(1, h // 2), h):
                voxel(m, side, y, d - 1, 'q' if y < h - 1 else 'r')
            voxel(m, side, h - 1, max(0, d - 2), 'r')
        elif 'hand' in name or 'foot' in name:
            for x in range(w):
                voxel(m, x, 0, d - 1, 'q' if x % 2 == 0 else 'm')


def called_art(assets, faction, prefix, Model):
    made, parts = [], {}
    for name, old in assets.items():
        crest = 3 if name == 'head' else 0
        m = Model(f'{faction}_called_{name}', old.w, old.h + crest, old.d, old.pivot[:])
        m.dye = DYE[faction].copy()
        shape(m, name, cut(faction), old.h)
        detail(m, name, cut(faction), old.h)
        made.append(m)
        parts[prefix + name] = m.id
    return made, parts
