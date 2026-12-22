"""What the rival towns' casters call up (server/world.json towns, called): one
body per town, whole, with nothing worn and nothing in its hands. PLACEHOLDER
looks, meant only to tell the two apart and both from people.

Each stands on a rig the set has already, so it moves and strikes with the
shared clips; only the body parts are its own.
"""
DYE = {
    # A squat heap of slag, the heat showing through its seams.
    'ember': {'C': '#352d35', 'c': '#4d434a', 'r': '#ffb04a', 'm': '#e97348'},
    # Standing water with foam on its crests.
    'tide': {'C': '#24506b', 'c': '#3f86a0', 'r': '#eafbf4', 'm': '#a9dcd6'},
}


def called_art(assets, faction, prefix, Model):
    """The body-part models named prefix + slot model, and which replaces which."""
    made, parts = [], {}
    for name, old in assets.items():
        crest = 3 if name == 'head' else 0
        m = Model(f'{faction}_called_{name}', old.w, old.h + crest, old.d, old.pivot[:])
        m.dye = dict(DYE[faction])
        w, h, d = old.w, old.h, old.d
        for y in range(h):
            for z in range(d):
                for x in range(w):
                    if x in (0, w - 1) and z in (0, d - 1) and (y in (0, h - 1) or faction == 'tide'):
                        continue                    # rounded off, all the way down for water
                    seam = (x * 3 + y * 5 + z * 7) % 13 == 0 if faction == 'ember' else y == h - 1 and (x + z) % 2 == 0
                    m.grid[y][z][x] = 'm' if seam else 'c' if y * 2 >= h else 'C'
        if name == 'head':
            for x in (1, w - 2):
                m.fill('r', x, x, 3, 4 if faction == 'ember' else 3, d - 1, d - 1)      # eyes
            for i in range(crest):
                if faction == 'ember':                                                  # licks of flame
                    m.fill('m' if i < 2 else 'r', 1 + i, w - 2 - i, h + i, h + i, 1 + i, d - 2 - i)
                else:                                                                   # a wave that breaks forward
                    m.fill('c' if i < 2 else 'r', w // 2, w // 2, h + i, h + i, i + 1, i + 3)
        made.append(m)
        parts[prefix + name] = m.id
    return made, parts
