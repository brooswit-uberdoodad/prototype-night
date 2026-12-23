"""Room for a faction's own pieces on a model that is already built."""


def grow(m, left=0, right=0, up=0, back=0, front=0):
    """Empty voxels round a model. Its pivot goes along, so nothing slides on its bone."""
    w, d = m.w + left + right, m.d + back + front
    grid = [[['.'] * w for _ in range(d)] for _ in range(m.h + up)]
    for y, layer in enumerate(m.grid):
        for z, row in enumerate(layer):
            grid[y][z + back][left:left + m.w] = row
    m.grid, m.w, m.h, m.d = grid, w, m.h + up, d
    m.pivot = [m.pivot[0] + left, m.pivot[1], m.pivot[2] + back]
    return m


def dots(m, ch, *places):
    """Single voxels, (x, y, z) each."""
    for x, y, z in places:
        m.fill(ch, x, x, y, y, z, z)
    return m


def beast(m):
    """fill() in the measures riders.py carves a mount's body in, for either half of it:
    x out from the middle, y up from the ground, z forward from the saddle."""
    left = m.id.endswith('_l')

    def b(ch, x0, x1, y0, y1, z0, z1):
        if left:
            x0, x1 = m.w - 1 - x1, m.w - 1 - x0
        m.fill(ch, x0, x1, y0 - 10, y1 - 10, z0 + 15, z1 + 15)
    return b
