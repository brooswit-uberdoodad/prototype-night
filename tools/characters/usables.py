"""Models for usable items: throwables, devices, artifacts, potions and scrolls.

What an item is comes from Assets/Resources/PrototypeNightItems.json: every item
there with a `kind` gets a model here, and nothing else does, so the character
set never holds art for something the game doesn't have.

  throwable, device, artifact   each has its own drawing (usable_shapes.py)
  potion   its school's bottle, with its own drink, stopper and raised mark
  scroll   a sheet cut for how the spell reaches somebody, in its school's
           colours, with its own raised rune

Marks and runes are made from the item's id alone, so adding an item never
changes another one's. check.mjs asks that no two have the same shape, colour
left out; if two ever do, give one a new number in AGAIN.

They are held by the lower end like every held item: up is +y, the front is +z.
"""
import hashlib

from usable_shapes import drawings

INK = {
    'i': '#8f979f', 'I': '#565d66', 'm': '#d4dde4', 'M': '#97a4b0',  # iron, blade
    'w': '#946a40', 'W': '#644427', 'l': '#7d5534', 'L': '#4d331f',  # wood, leather
    'g': '#d3a83e', 'G': '#8d6a26', 'a': '#d9dee8', 'A': '#8f97a8',  # gold, silver
    'x': '#c9ad6e', 'X': '#8d7540', 'u': '#ece4cf', 'U': '#b9ad90',  # rope and straw, bone
    'r': '#cf4433', 'R': '#8a2927', 'o': '#ef8533', 'y': '#ffdc7a',  # red, ember, glow
    'b': '#86cdea', 'B': '#3a76ad', 't': '#51b9a6', 'T': '#2c7a72',  # ice, teal
    'n': '#69a34c', 'N': '#3c6733', 'v': '#9068c8', 'V': '#553a86',  # leaf, violet
    'k': '#2d2833', 'K': '#6c6964', 'q': '#a7a196',                  # soot, stone
    'z': '#bfe0e0', 'Z': '#7fa9ad', 'f': '#e6ecf2', 'F': '#b3bfcc',  # glass, mist
    'p': '#e4d3a6', 'P': '#b59c6b',                                  # parchment
}

# ---------------------------------------------------------------- potions
# One bottle a school. 1 is the drink, 2 the drink in shadow, 0 where the mark goes.
BOTTLES = {
    'recovery': (5, """
...zz
...zz
..Zzz
.zz11
zz111
z1100
z1100
z1200
.z122
..zzz"""),
    'resistance': (5, """
...zz
.IIII
zzzzz
z1111
z1100
IIiii
z1100
z1200
z2222
IIIII"""),
    'movement': (3, """
.zz
.zz
.Zz
.zz
.z1
z11
z00
z00
z20
z22
.zz"""),
    'utility': (5, """
..zz
..gg
.zz1
z110
z200
.zz2
.ggg
zz11
z110
z200
z222
.zzz"""),
    'battle': (5, """
u.....
uU....
.uU.zz
.uuggg
..u111
..g110
..u100
..u200
...ggg
...u22
....uu"""),
    'oils': (3, """
...gg
...zz
kkkkk
kz111
kz100
kz100
kz200
kz222
kkkkk"""),
}
# A few ways to close one: (rows over the bottle, letters).
STOPPERS = {
    'cork': ('.x', '.x'), 'wax': ('rr', 'Rr'), 'glass': ('.f', 'ff', '.f'),
    'cloth': ('uu', '.x'), 'stone': ('qq', 'KK'), 'brass': ('gg', '.g'), 'leaf': ('n.', '.n'),
}
# What the drink looks like, light and in shadow, and how it is closed.
DRINKS = {
    'healing_draught': ('#e2524a', '#9c2c34', 'cork'), 'slow_mending_tonic': ('#e88a7c', '#a8504c', 'leaf'),
    'antidote': ('#b7dc62', '#6f9636', 'cork'), 'restorative': ('#f2b25a', '#b0702e', 'wax'),
    'last_gasp': ('#a02b3c', '#5a1626', 'stone'), 'second_heart': ('#d8345e', '#861c40', 'brass'),
    'aftercare': ('#f0a9b4', '#b06a7c', 'cloth'), 'field_dressing': ('#d9c7a2', '#9c8660', 'cloth'),
    'shared_flask': ('#e66f42', '#983c24', 'brass'), 'vampire_wine': ('#6d1a34', '#3a0d20', 'glass'),
    'bitter_remedy': ('#7c6a34', '#4a3f1e', 'cork'), 'parting_gift': ('#f5d7e0', '#b892a4', 'wax'),
    'stoneskin_brew': ('#98958c', '#5f5c56', 'stone'), 'fireproof_tonic': ('#5a6f86', '#33455a', 'wax'),
    'bulwark_ale': ('#c98f3c', '#815620', 'cork'), 'clear_water': ('#d3eef4', '#94c0cc', 'glass'),
    'archers_bane': ('#6f8f52', '#435a30', 'leaf'), 'quicksilver': ('#d6dce4', '#8b94a2', 'brass'),
    'hedgehog_tea': ('#a07a48', '#644a28', 'cloth'), 'iron_gut': ('#717a86', '#434a54', 'stone'),
    'cats_milk': ('#f4efe2', '#c2b99e', 'cloth'), 'troll_broth': ('#5e8a5a', '#365636', 'cork'),
    'brave_face': ('#e8b83e', '#9c7820', 'glass'), 'fleetfoot': ('#7ee0c0', '#3f9c80', 'leaf'),
    'runners_reserve': ('#f0d35a', '#a88c2a', 'cork'), 'grasshopper': ('#8ed24e', '#54882a', 'leaf'),
    'feather_cordial': ('#eef4fa', '#aebccc', 'glass'), 'spider_sap': ('#4a4058', '#282234', 'wax'),
    'wall_dancer': ('#c86ad0', '#7c3a86', 'glass'), 'eel_oil': ('#3f7f9c', '#224c62', 'cork'),
    'ghost_pepper': ('#f4e8f0', '#c05a4a', 'wax'), 'bottled_door': ('#7a58c0', '#46307a', 'brass'),
    'homesick_rum': ('#9c5c30', '#5e3418', 'cork'), 'kangaroo_kick': ('#e0964e', '#985a26', 'stone'),
    'mouse_drops': ('#b4a6b0', '#76687a', 'cloth'), 'hare_and_hound': ('#d2a878', '#8c6844', 'cloth'),
    'wild_goose': ('#a8c8d8', '#647f92', 'brass'), 'lantern_oil_shot': ('#ffcf5c', '#c0862c', 'brass'),
    'owl_eyes': ('#d8a02c', '#7e5a18', 'glass'), 'hush_syrup': ('#3c3a5c', '#20203a', 'cloth'),
    'chameleon_milk': ('#a0d8b0', '#c090d0', 'leaf'), 'dream_tea': ('#a89ae0', '#6658a4', 'cloth'),
    'scholars_coffee': ('#5a3c28', '#322014', 'cork'), 'thiefs_gin': ('#c8dcd0', '#5c7a6c', 'wax'),
    'town_crier': ('#f08a3c', '#a4501c', 'brass'), 'loud_double': ('#e05aa0', '#92306a', 'glass'),
    'clean_slate': ('#e4e8ec', '#7c8894', 'stone'), 'bulls_blood': ('#a41e24', '#5c1016', 'wax'),
    'hawk_tonic': ('#c8a24c', '#7c6228', 'leaf'), 'reapers_cider': ('#8a9a3c', '#525c20', 'stone'),
    'hot_blood': ('#f05a2c', '#a02c18', 'glass'), 'berserker_mead': ('#e8a02c', '#a82c20', 'wax'),
    'ox_heart': ('#8c3a30', '#541e1c', 'stone'), 'firebelly': ('#ff9a3c', '#c8401c', 'brass'),
    'spite': ('#94c834', '#4e2c5c', 'wax'), 'glass_dagger': ('#c4ecf0', '#74a8b8', 'glass'),
    'cowards_courage': ('#f0e090', '#b09c4c', 'cloth'), 'duelists_drop': ('#d04870', '#702444', 'brass'),
    'weighted_oil': ('#5c5a60', '#343238', 'stone'), 'frost_oil': ('#a4e0f4', '#5494bc', 'glass'),
    'barbed_oil': ('#b03c34', '#64201e', 'cork'), 'witch_oil': ('#8a48b4', '#4a2468', 'wax'),
    'blackout_oil': ('#26222e', '#100e16', 'cloth'), 'rust_oil': ('#b4683a', '#6c3a1e', 'cork'),
    'sleeping_oil': ('#8898d8', '#4c5898', 'cloth'), 'hunters_oil': ('#6c8c3c', '#3e5420', 'leaf'),
    'leaden_oil': ('#7c8490', '#4a505c', 'brass'), 'weakening_oil': ('#c8b8d8', '#8a7a9c', 'wax'),
    'surgeons_oil': ('#e0f0e8', '#88b0a0', 'glass'), 'wasp_oil': ('#f4c830', '#3c3020', 'brass'),
}

# ---------------------------------------------------------------- scrolls
# Ribbon, ribbon in shadow, ink.
SCHOOLS = {
    'ember': ('#d8492c', '#8a2a22', '#a8321c'), 'frost': ('#7cc8e8', '#3f82a8', '#2c6a96'),
    'storm': ('#e8cc4a', '#8a7a34', '#4a4a9c'), 'stone': ('#a09a8e', '#5f5b54', '#5a4a38'),
    'thorn': ('#6aa84c', '#3a6430', '#2f5c2c'), 'light': ('#fbe7a0', '#c79c3e', '#b87a1c'),
    'shade': ('#4c4468', '#28243c', '#2c2440'), 'wind': ('#b4e4d4', '#5fa294', '#2f7c74'),
    'war': ('#8c2f3c', '#4e1a26', '#5c1c24'), 'rift': ('#8c5cd8', '#4c2f86', '#5a2c9c'),
    'mind': ('#e080b8', '#90467c', '#94307c'),
}
# How the spell reaches somebody, as the cut of its sheet, the middle column
# last. p and P parchment, W and g the rods, 1 and 2 the ribbon; 0 is under the rune.
SHEETS = {
    'bolt': """
gWWWWW
.ppppp
.ppppp
.pp000
.pp000
.pp000
.pp000
.pp000
.ppppp
gWWWWW""",
    'lob': """
gWWWWW
.ppppp
.pp000
.pp000
.pp000
.pp000
.pp000
.ppppp
..pppp
....11
....2.""",
    'lance': """
..gWWW
...ppp
...ppp
...000
...000
...000
...000
...000
...ppp
...ppp
...ppp
...ppp
....pp
.....1""",
    'self': """
ppppppp
pPPPPPP
pPppppp
11pp000
pPpp000
pPpp000
pPpp000
11pp000
pPppppp
pPPPPPP
ppppppp""",
    'touch': """
....11
.PPPPP
.ppppp
.pp000
.pp000
2pp000
.pp000
.pp000
.PPPPP
.p.p.p""",
    'fan': """
...gWWW
...pppp
...p000
..pp000
..pp000
.ppp000
.ppp000
ppppppp
pP.pP.p
P..P..1""",
    'volley': """
gWWWWWW
.PPPPPP
.pp.000
.pp.000
.pp.000
.pp.000
.pp.000
.pp.ppp
.pp.ppp
.11.ppp
.....11""",
    'chain': """
.11.....
1..1gWWW
1..1.ppp
.11..000
.11..000
1..1.000
1..1.000
.11..000
.11..ppp
1..1gWWW
1..1....
.11.....""",
    'seeker': """
gWWWWW
.ppppp
.pp000
.pp000
.pp000
.pp000
.pp000
..pppp
...ppp
....pp
.....p
.....1""",
    'returning': """
11.......
1gWWWWWW.
11.pppppp
...ppp000
...ppp000
...ppp000
...ppp000
11.ppp000
1gWWWWWW.
11.......""",
    'cone': """
......1
.....pp
....ppp
...p000
..pp000
..pp000
.ppp000
.ppp000
ppppppp
gWWWWWW""",
    'nova': """
......1
..p...p
...pppp
.ppp000
..pp000
1ppp000
..pp000
.ppp000
...pppp
..p...p
......1""",
    'spot': """
....pppp
..ppPPPP
.pPppppp
.pPpp000
pPppp000
pPppp000
pPppp000
.pPpp000
.pPppppp
..ppPPPP
....pppp""",
    'line': """
g.........
Wppppppppp
Wppppp1000
Wppppp1000
Wppppp1000
Wppppp1000
Wppppp1000
Wppppppppp
g.........""",
    'trap': """
.pp.ppp
pPPpPPP
pP.pppp
.pp.000
pPpp000
pPpp000
pPpp000
.pp.000
pP.pppp
pPPpPPP
.pp.ppp""",
    'aura': """
...1111
.11....
.1..ppp
1..p000
1.pp000
1.pp000
1.pp000
1..p000
.1..ppp
.11....
...1111""",
    'tether': """
.WWWWW
.ppppp
.pp000
.pp000
.pp000
.pp000
.pp000
.ppppp
.....1
....1.
.....1
.ppppp
.WWWWW""",
    'coat': """
.....11
....1..
...ppp.
..ppppp
..pp000
..pp000
..pp000
..pp000
..pp000
..ppppp
...ppp.
...p.p.
..1...1""",
}

AGAIN = {'potion_parting_gift': 1, 'potion_kangaroo_kick': 1, 'potion_hare_and_hound': 1, 'potion_ox_heart': 1, 'potion_weakening_oil': 1}


def bits(item, n):
    """n bits that depend on the item's id and nothing else."""
    word = hashlib.sha256(f'{item}/{AGAIN.get(item, 0)}'.encode()).digest()
    return [word[i // 8] >> i % 8 & 1 for i in range(n)]


def mark(item, w, h):
    """A raised sign of its own: mirrored left to right, never a stray dot or a slab."""
    half = (w + 1) // 2
    b = bits(item, half * h)
    rows = [[bool(b[y * half + x]) for x in range(half)] for y in range(h)]
    for y in range(h):
        if not any(rows[y]):
            rows[y][-1] = True      # one connected stroke down the middle
    if all(all(r) for r in rows):
        rows[h // 2][0] = False
    return [r + r[-2 if w % 2 else -1::-1] for r in rows]


def full(half):
    rows = half.strip('\n').split('\n')
    w = max(map(len, rows))
    rows = [r.rjust(w, '.') for r in rows]
    return [r + r[-2::-1] for r in rows]


def carve(Model, name, rows, deep, thin='', block='', dye=None, raised=None):
    """A drawing as a solid: `deep` voxels in the middle, thinner toward its rim.

    raised, {(x, row): letter}, stands one voxel out from the front."""
    h, w = len(rows), len(rows[0])
    solid = {(x, y) for y, row in enumerate(rows) for x, ch in enumerate(row) if ch not in '. '}
    near = {}
    for at in solid:                # how many steps in from the rim, counted in diamonds
        d = 1
        while all((at[0] + dx, at[1] + dy) in solid for dx in range(-d, d + 1) for dy in (-(d - abs(dx)), d - abs(dx))):
            d += 1
        near[at] = d
    front = 1 if raised else 0
    m = Model(name, w, h, deep + front, [w / 2, 2, deep / 2])
    for (x, y), d in near.items():
        ch = rows[y][x]
        thick = 1 if ch in thin else deep if ch in block else min(deep, 2 * d - 1)
        z0 = (deep - thick) // 2
        m.fill(ch, x, x, h - 1 - y, h - 1 - y, z0, z0 + thick - 1)
        if raised and (x, y) in raised:
            m.fill(raised[x, y], x, x, h - 1 - y, h - 1 - y, z0 + thick, deep)
    m.dye = {**INK, **(dye or {})}
    return m


def signed(rows, item, letter):
    """The 0s of a sheet or a bottle become the item's own mark: {(x, row): letter}."""
    spots = [(x, y) for y, row in enumerate(rows) for x, ch in enumerate(row) if ch == '0']
    x0, y0 = min(x for x, _ in spots), min(y for _, y in spots)
    sign = mark(item, max(x for x, _ in spots) - x0 + 1, max(y for _, y in spots) - y0 + 1)
    return {(x, y): letter for x, y in spots if sign[y - y0][x - x0]}


def potion(Model, item, school):
    light, shade, closed = DRINKS[item.removeprefix('potion_')]
    deep, bottle = BOTTLES[school]
    rows = full(bottle)
    w = len(rows[0])
    # The stopper sits on the neck, which on the horned flask is below its tips.
    neck = next(y for y, r in enumerate(rows) if r[w // 2] != '.')
    top = [(r + r[-2::-1]).center(w, '.') for r in STOPPERS[closed]]
    rows = ['.' * w] * (len(top) - neck) + rows
    for y, cap in enumerate(top, max(neck, len(top)) - len(top)):
        rows[y] = ''.join(c if c != '.' else r for c, r in zip(cap, rows[y]))
    raised = signed(rows, item, 'g' if school != 'oils' else 'a')
    rows = [r.replace('0', '1') for r in rows]
    return carve(Model, item, rows, deep, dye={'1': light, '2': shade}, raised=raised)


def scroll(Model, item, school, form):
    rows = full(SHEETS[form])
    raised = signed(rows, item, '3')
    rows = [r.replace('0', 'p') for r in rows]
    ribbon, shadow, ink = SCHOOLS[school]
    return carve(Model, item, rows, 3, thin='pP12', block='Wg', dye={'1': ribbon, '2': shadow, '3': ink}, raised=raised)


# The size of one voxel for each kind, as a share of the set's own: these are drawn
# finely, and a flask has to fit in a hand.
SIZES = {'potion': .42, 'scroll': .5, 'throwable': .55, 'device': .45, 'artifact': .42}


def fine_usable(Model, m, kind, name):
    # Keep the same world envelope and grip at twice the voxel resolution.
    if name not in ('throwing_knife', 'phoenix_feather', 'potion_healing_draught', 'scroll_ember_dart', 'ember_rune'):
        return m
    n = Model(name, m.w*2, m.h*2, m.d*2, [v*2 for v in m.pivot])
    n.size = SIZES[kind] / 2
    n.dye = {**m.dye, 'd':'#727d8b', 'c':'#b2c0ce', 'h':'#e9eef3', 's':'#efb678', 'j':'#b7502b', 'e':'#ffed9a', 'J':'#7b2b28', 'A':'#645c57', 'B':'#837b72', 'C':'#d4c6a0', 'D':'#f1e6c1', 'E':'#917044', 'F':'#f5f7e8', 'H':'#b24842', 'I':'#ad7850', 'O':'#ffb24d'}
    if name == 'throwing_knife':
        # Weighted steel spine, sharpened bevel, and riveted narrow tang.
        for y in range(22):
            if y < 8:
                xs=range(2,4) if y!=0 else range(1,5)
                for x in xs:
                    for z in range(2,4): n.fill('g' if y in (0,7) else ('L' if y%3==1 else 'l'),x,x,y,y,z,z)
                if y in (2,5): n.fill('G',2,3,y,y,1,1); n.fill('G',2,3,y,y,4,4)
            elif y == 8:
                n.fill('G',0,5,y,y,2,3); n.fill('g',1,4,y,y,1,4)
            else:
                span = 2 if y>=20 else 4 if y>=15 or y==9 else 6
                lo=(6-span)//2; hi=lo+span
                for x in range(lo,hi):
                    n.fill('h' if x in (lo,hi-1) else 'c',x,x,y,y,2,3)
                if span>=4: n.fill('d',2,3,y,y,1,1); n.fill('M',2,3,y,y,4,4)
        return n
    # Refine original silhouettes into smaller voxels and paint materials on
    # visible faces only; the grip, size and underlying art palette stay stable.
    for y, layer in enumerate(m.grid):
        for z, row in enumerate(layer):
            for x, ch in enumerate(row):
                if ch=='.': continue
                for dy in range(2):
                    for dx in range(2):
                        for dz in range(2):
                            xx,yy,zz=2*x+dx,2*y+dy,2*z+dz
                            tone=ch
                            if name == 'phoenix_feather':
                                if ch in 'royR':
                                    rim = x+1==m.w or row[x+1]=='.'
                                    if rim and dx==1 and dy==0 and (y%2)==0 and y not in (0,m.h-1): continue
                                    tone=({'r':'j','R':'J','o':'s','y':'e'}[ch] if (xx+yy*2)%5==0 else ch)
                                    if zz==2*z and (xx+yy)%4==0: tone='J' if ch in 'rR' else tone
                                elif ch in 'gG' and (xx+yy)%3==0: tone='s'
                            elif name == 'potion_healing_draught':
                                if ch in 'zZ' and (xx+2*yy)%11==0: tone='F'
                                elif ch=='1' and yy%5==0: tone='H'
                                elif ch=='x' and (xx+yy)%3==0: tone='I'
                                elif ch=='g' and (xx+yy)%5==0: tone='e'
                                # Thin brass ring around the neck, below the stopper.
                                if ch in 'zZ' and yy==n.h-7: tone='g'
                            elif name == 'scroll_ember_dart':
                                if ch=='p':
                                    tone='C' if xx in (2,n.w-3) or yy in (2,n.h-3) else ('D' if (yy+xx)%7==0 else 'p')
                                elif ch=='W': tone='E' if yy%2==0 else 'W'
                                elif ch=='3' and (xx+yy)%5==0: tone='j'
                                elif ch=='g' and (yy+xx)%3==0: tone='e'
                            elif name == 'ember_rune':
                                if ch in 'Kq': tone='B' if (xx+yy*3)%11==0 else ('A' if ch=='K' and xx%5==0 else ch)
                                elif ch=='o': tone='O' if (xx+yy)%3==0 else 'o'
                                elif ch=='y': tone='e' if (xx+yy)%2==0 else 'y'
                                # Chip the smaller corner voxels of the stone rim.
                                if ch=='q' and dx==1 and dy==0 and x+1==m.w and y%2==0: continue
                            n.fill(tone,xx,xx,yy,yy,zz,zz)
    return n


def usable_art(Model, items):
    """(models, character-set items) for the usable ones among the game's items."""
    drawn = drawings()
    models, looks = [], []
    for item in items:
        kind, name = item.get('kind'), item['id']
        if not kind:
            continue
        if kind == 'potion':
            m = potion(Model, name, item['school'])
        elif kind == 'scroll':
            m = scroll(Model, name, item['school'], item['form'])
        else:
            rows, deep, thin, block = drawn[name]
            m = carve(Model, name, rows, deep, thin, block)
        m.id = f'use_{name}'
        m.size = SIZES[kind]
        m = fine_usable(Model, m, kind, name)
        m.id = f'use_{name}'
        models.append(m)
        looks.append({'id': name, 'held': m.id, 'grip': 1})
    return models, looks
