"""Faction armour, sculpted in rig-local voxels (+z faces forward)."""
from looks import cut, dyes, finish

PALETTES = {
    'ember': dict(t='#ab4435', T='#74302d', i='#65343e', I='#392638',
                  g='#ca8a52', m='#f3c078', k='#e97348', u='#51333b'),
    'tide': dict(t='#396795', T='#233d64', i='#3d6276', I='#25394f',
                 g='#74a99f', m='#b1ddd0', k='#689fb5', u='#26344e'),
    **dyes('COAT'),
}


def sculpt(base, faction, model_type):
    # Pad the back or sides for silhouette while translating the pivot by
    # exactly the same amount, so the original body never slides on its bone.
    name, ember = base.id, cut(faction) == 'ember'
    head = name == 'helm_expedition'
    torso = name == 'torso'
    left = int(head)
    back = 1 if head or torso else 0
    tops = 2 if head else 0
    w, h, d = base.w + 2 * left, base.h + tops, base.d + back + int(torso)
    m = model_type(f'{faction}_{name}', w, h, d,
                   [base.pivot[0] + left, base.pivot[1], base.pivot[2] + back])
    m.dye = {**PALETTES[faction], '4': PALETTES[faction]['k'],
             '5': PALETTES[faction]['u'], 'J': PALETTES[faction]['i']}
    for y, layer in enumerate(base.grid):
        for z, row in enumerate(layer):
            m.grid[y][z + back][left:left + base.w] = row[:]

    if head and ember:
        # Raised copper comb, visor, and forward-stepped angular cheek guards.
        m.fill('I', 3, 5, 6, 6, 2, 6)
        m.fill('i', 3, 5, 7, 7, 2, 6)
        m.fill('g', 4, 4, 8, 8, 3, 5)
        m.fill('m', 4, 4, 8, 8, 5, 5)
        for x in (1, 7):
            m.fill('I', x, x, 2, 4, 5, 7)
            m.fill('g', x, x, 4, 4, 7, 7)
        m.fill('g', 2, 6, 5, 5, 7, 7)
    elif head:
        # Broad rim with a sweep at the back; a low, rounded shell profile.
        for y, x0, x1, z0, z1 in ((5,0,8,1,5),(6,1,7,0,5),(7,2,6,0,4),(8,3,5,1,3)):
            m.fill('i' if y % 2 else 'I', x0, x1, y, y, z0, z1)
        for x in (0, 8):
            m.fill('g', x, x, 5, 5, 2, 5)
        m.fill('m', 3, 5, 5, 5, 7, 7)
    elif torso and ember:
        # Two raised, tapered plates; the seam and buckle stay readable.
        for y, l, r in ((3,2,6),(4,1,7),(5,1,7),(6,2,6),(7,2,6)):
            for x in range(l, r+1):
                m.grid[y][-1][x] = 'I' if x == 4 else ('g' if x in (l,r) else 'i')
        m.fill('m', 4, 4, 6, 6, d-1, d-1)
        m.fill('I', 2, 6, 7, 7, 0, 0)
    elif torso:
        # Three stepped rows of a back mantle and a diagonal clasp sash.
        for y, l, r in ((4,3,5),(5,2,6),(6,1,7),(7,1,7),(8,2,6)):
            m.fill('g' if y == 4 else 'i', l, r, y, y, 0, 0)
        for x, y in ((2,8),(3,7),(4,6),(5,5),(6,4)):
            m.grid[y][-2][x] = 'm' if (x,y) == (2,8) else 'g'
        m.fill('i', 3, 5, 8, 8, d-1, d-1)
    elif name.startswith('upper_arm'):
        # Different silhouettes at the same arm attachment: Ember forward
        # plate vs. Tide rounded rear flap. Forearms keep a visible cuff.
        outside = 0 if name.endswith('_l') else 2
        z = 2 if ember else 0
        m.fill('i', outside, outside, 2, 4, z, z)
        m.fill('g', outside, outside, 2 if ember else 4,
               2 if ember else 4, z, z)
    else:
        m.fill('g' if ember else 'i', 0, 2, 2, 2, 2, 2)
    return finish(m)


def helmet_display(worn, model_type):
    """Inventory and ground use the shell, not the rig's baked-in face."""
    shell = model_type(worn.id + '_display', worn.w, worn.h, worn.d, worn.pivot[:])
    shell.dye = worn.dye.copy()
    shell.grid = [[[ch if ch in 'iIJgmUO6k' else '.' for ch in row]
                   for row in layer] for layer in worn.grid]
    return shell
