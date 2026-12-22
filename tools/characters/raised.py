"""Whom the rival towns' healers raise (server/world.json towns, called): one
gaunt body per town, whole, with nothing worn and nothing in its hands.
PLACEHOLDER looks, meant only to tell the two apart from each other, from
people and from what the casters call up.

Both stand on the humanoid rig, so they move and strike with the shared clips;
only the body parts are their own.
"""
DYE = {
    # Burnt through, pale ash over char, with embers where the eyes were.
    'ember': {'C': '#2a2528', 'c': '#8b8078', 'r': '#ff8a3c', 'm': '#5a4f4d'},
    # Bleached by salt, with weed grown over the shoulders.
    'tide': {'C': '#4d6a6b', 'c': '#c9d8cd', 'r': '#e8f36a', 'm': '#3f7a4f'},
}


def raised_art(assets, faction, prefix, Model):
    """The body-part models named prefix + slot model, and which replaces which."""
    made, parts = [], {}
    for name, old in assets.items():
        w, h, d = old.w, old.h, old.d
        m = Model(f'{faction}_raised_{name}', w, h, d, old.pivot[:])
        m.dye = dict(DYE[faction])
        trunk = name in ('torso', 'head')
        for y in range(h):
            for z in range(d):
                for x in range(w):
                    corner = x in (0, w - 1) and z in (0, d - 1)
                    # Bone and no flesh: limbs lose their edges between the joints, the trunk shows its ribs.
                    if corner and (trunk or 0 < y < h - 1):
                        continue
                    if name == 'torso' and y in (1, 3, 5) and z == d - 1 and x != w // 2:
                        continue
                    grown = y >= h - 2 and (x + z) % 3 == 0 if faction == 'tide' else (x * 3 + y * 5 + z * 7) % 11 == 0
                    m.grid[y][z][x] = 'm' if grown and name != 'head' else 'C' if name == 'torso' and z < d - 1 and y < 6 else 'c'
        if name == 'head':
            m.fill('C', 1, w - 2, 0, 0, d - 1, d - 1)                   # a slack jaw
            for x in (1, w - 2):
                m.fill('C', x, x, 3, 4, d - 1, d - 1)                  # sockets
                m.fill('r', x, x, 3, 3, d - 1, d - 1)                  # and a light in each
        made.append(m)
        parts[prefix + name] = m.id
    return made, parts
