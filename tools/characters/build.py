#!/usr/bin/env python3
"""Writes Assets/Resources/PrototypeNightCharacters.json, Prototype Night's
character set for the Static Void engine (format: the engine's
Runtime/CharacterLook.cs).

    python3 tools/characters/build.py          # rewrite the JSON
    python3 tools/characters/build.py --check  # fail if the JSON is stale

Models are voxel art built from boxes and painted details, one voxel = 1/16 of
a world cell. A standing player is about two cells tall (30 voxels). Edit
here, not in the JSON. Coordinates: x right, y up, z forward (the way a
character faces); the front of a model is its highest z.
"""
import json
import sys
from pathlib import Path

sys.path.insert(1, str(Path(__file__).resolve().parents[1]))  # tools/, for looks
from art_pass import refine
from called import called_art
from defenders import defender_art, defender_rig
from factions import PALETTES as CAMP_PALETTES, helmet_display, sculpt
from folk import folk_art, folk_rig
from looks import cut, dyes, finish
from raised import raised_art
from ridables import catapult_art, catapult_clips, catapult_rig, steed_rig
from riders import rider_art, rider_clips, rider_joints, rider_states
from rogues import rogue_art, rogue_rig
from workers import worker_art, worker_rig

V = 1 / 16  # world units per voxel

PALETTE = {
    's': '#d9a37e', 'S': '#b27b58',  # skin, shade
    'h': '#4a3222',                  # hair
    'e': '#1d1a24',                  # eyes
    't': '#3f6f8f', 'T': '#2c4f66',  # tunic
    'l': '#6b4a2f', 'L': '#4b321e',  # belt / leather
    'p': '#5a5048', 'P': '#433b35',  # trousers
    'f': '#6e5240', 'F': '#4e3a2d',  # bare foot wrap
    'b': '#7a4f2c', 'B': '#4a2e18',  # leather boot, sole
    'i': '#8f979f', 'I': '#5d646b',  # iron, dark iron
    'm': '#c9d3dc', 'M': '#9aa6b1',  # blade, blade edge
    'g': '#c9a23a',                  # brass
    'w': '#8a6038', 'W': '#5e3f22',  # wood
    'c': '#5f7a4c', 'C': '#435936',  # creature hide
    'k': '#d8d0b8',                  # claw / horn
    'r': '#e0452f',                  # creature eye
    'q': '#6a4428', 'u': '#e8e2d0',  # quiver, fletching
}


class Model:
    def __init__(self, model_id, w, h, d, pivot):
        self.id, self.w, self.h, self.d, self.pivot = model_id, w, h, d, pivot
        self.grid = [[['.'] * w for _ in range(d)] for _ in range(h)]
        self.dye = {}  # colours this model shows instead of PALETTE's

    def fill(self, ch, x0=0, x1=None, y0=0, y1=None, z0=0, z1=None):
        """Paint the inclusive box (defaults: the whole model) with ch ('.' clears)."""
        x1 = self.w - 1 if x1 is None else x1
        y1 = self.h - 1 if y1 is None else y1
        z1 = self.d - 1 if z1 is None else z1
        for y in range(y0, y1 + 1):
            for z in range(z0, z1 + 1):
                for x in range(x0, x1 + 1):
                    self.grid[y][z][x] = ch
        return self

    def mirror(self, model_id):
        m = Model(model_id, self.w, self.h, self.d, [self.w - self.pivot[0], self.pivot[1], self.pivot[2]])
        m.grid = [[row[::-1] for row in layer] for layer in self.grid]
        return m

    def dyed(self, model_id, dye):
        m = Model(model_id, self.w, self.h, self.d, self.pivot)
        m.grid, m.dye = self.grid, dye
        return m

    def data(self):
        used = sorted({ch for layer in self.grid for row in layer for ch in row if ch != '.'})
        return {
            'id': self.id,
            'pivot': self.pivot,
            'palette': [f'{ch}={self.dye.get(ch, PALETTE[ch])}' for ch in used],
            'layers': ['/'.join(''.join(row) for row in layer) for layer in self.grid],
        }


def v(*xs):
    return [round(x * V, 5) for x in xs]


# ---------------------------------------------------------------- models
models = []


def add(m):
    models.append(m)
    return m


# Player: hips at 14 voxels; thigh 6, shin 6, foot 2.
head = add(Model('head', 7, 7, 7, [3.5, 0, 3.5]).fill('s'))
head.fill('h', y0=5).fill('h', z1=1).fill('h', y0=3, z1=2)     # hair on top and back
head.fill('e', x0=1, x1=1, y0=3, y1=3, z0=6, z1=6).fill('e', x0=5, x1=5, y0=3, y1=3, z0=6, z1=6)
head.fill('S', x0=3, x1=3, y0=2, y1=2, z0=6, z1=6)              # nose shadow
torso = add(Model('torso', 9, 9, 5, [4.5, 0, 2.5]).fill('t'))
torso.fill('T', y0=7, z0=4).fill('l', y0=0, y1=1).fill('g', x0=4, x1=4, y0=0, y1=1, z0=4, z1=4)
torso.fill('s', x0=3, x1=5, y0=8, z0=4)                         # collar
upper_arm_r = add(Model('upper_arm_r', 3, 5, 3, [1.5, 5, 1.5]).fill('t').fill('T', y0=0, y1=0))
add(upper_arm_r.mirror('upper_arm_l'))
fore_r = add(Model('forearm_r', 3, 4, 3, [1.5, 4, 1.5]).fill('s').fill('T', y0=3))
add(fore_r.mirror('forearm_l'))
hand_r = add(Model('hand_r', 3, 3, 3, [1.5, 3, 1.5]).fill('s').fill('S', y0=0, y1=0))
add(hand_r.mirror('hand_l'))
thigh_r = add(Model('thigh_r', 4, 6, 4, [2, 6, 2]).fill('p').fill('P', z0=0, z1=0))
add(thigh_r.mirror('thigh_l'))
shin_r = add(Model('shin_r', 4, 6, 4, [2, 6, 2]).fill('p').fill('P', y0=0, y1=1))
add(shin_r.mirror('shin_l'))
# Bare feet: a wrapped foot reaching forward from the ankle.
foot_r = add(Model('foot_r', 4, 2, 6, [2, 2, 2]).fill('f').fill('F', y0=0, y1=0))
add(foot_r.mirror('foot_l'))
# Boots: taller than the bare foot, a dark sole and a turned-down cuff.
boot_r = add(Model('boot_leather_r', 4, 3, 6, [2, 2, 2]).fill('b').fill('B', y0=0, y1=0).fill('L', y0=2, z1=3))
add(boot_r.mirror('boot_leather_l'))
iron_r = add(Model('boot_iron_r', 5, 3, 6, [2.5, 2, 2]).fill('i').fill('I', y0=0, y1=0).fill('I', y0=2, z1=2))
add(iron_r.mirror('boot_iron_l'))
quiver = add(Model('quiver', 3, 9, 3, [1.5, 0, 1.5]).fill('q').fill('L', y0=7, y1=7).fill('u', y0=8).fill('.', x0=1, x1=1, y0=8, z0=1, z1=1))

# Held items stand along +y from the grip (pivot) at the bottom of the handle.
sword = add(Model('sword', 1, 20, 3, [0.5, 2, 1.5]))
sword.fill('W', y1=3, z0=1, z1=1).fill('g', y0=4, y1=4).fill('m', y0=5, z0=1, z1=1).fill('M', y0=5, y1=18, z0=0, z1=0)
sword.fill('.', y0=19, z0=0, z1=0).fill('.', y0=19, z0=2, z1=2)
bow = add(Model('bow', 1, 22, 5, [0.5, 11, 1.5]))
for y, z in [(0, 3), (1, 3), (2, 2), (3, 2), (4, 1), (5, 1), (6, 1), (7, 1), (8, 0), (9, 0), (10, 0), (11, 0),
             (12, 0), (13, 0), (14, 1), (15, 1), (16, 1), (17, 1), (18, 2), (19, 2), (20, 3), (21, 3)]:
    bow.fill('w', y0=y, y1=y, z0=z, z1=z)
bow.fill('L', y0=10, y1=12, z0=0, z1=0)          # grip wrap
bow.fill('u', y0=1, y1=20, z0=4, z1=4)           # string
# The longbow: taller and darker, with a flatter curve; it pierces one target.
longbow = add(Model('longbow', 1, 28, 5, [0.5, 14, 1.5]))
for y in range(28):
    end = min(y, 27 - y)  # distance from the nearer tip
    longbow.fill('W', y0=y, y1=y, z0=3 if end < 2 else 2 if end < 5 else 1 if end < 9 else 0,
                 z1=3 if end < 2 else 2 if end < 5 else 1 if end < 9 else 0)
longbow.fill('L', y0=13, y1=15, z0=0, z1=0)      # grip wrap
longbow.fill('u', y0=1, y1=26, z0=4, z1=4)       # string
# The bows as the hand holds them drawn: no string voxels, because the game
# draws the string from the tips to the drawing hand.
for b in (bow, longbow):
    drawn = Model(b.id + '_drawn', b.w, b.h, b.d, b.pivot)
    drawn.grid = [[['.' if ch == 'u' else ch for ch in row] for row in layer] for layer in b.grid]
    add(drawn)
# The crossbow stands along its stock: the butt at the bottom, the bow across the
# front, a bolt lying on top (+z). Its string and bolt are part of it, always
# spanned. A plain placeholder, for the art pass to finish.
crossbow = add(Model('crossbow', 13, 18, 3, [6.5, 8, 1.5]))
crossbow.fill('W', x0=6, x1=6, y0=0, y1=16, z0=1, z1=1).fill('W', x0=6, x1=6, y0=0, y1=3, z0=0, z1=0)  # stock, deeper at the butt
crossbow.fill('i', x0=6, x1=6, y0=5, y1=5, z0=0, z1=0)          # trigger
crossbow.fill('L', x0=6, x1=6, y0=7, y1=9, z0=0, z1=0)          # wrap at the front hand
for out in range(1, 7):                                          # the bow, bent back to its tips
    for x in (6 - out, 6 + out):
        crossbow.fill('i', x0=x, x1=x, y0=15 - out // 2, y1=16 - out // 2, z0=1, z1=1)
for x in range(13):                                              # the string, drawn back to the nut
    if x != 6:
        y = 6 + abs(x - 6)
        crossbow.fill('u', x0=x, x1=x, y0=y, y1=y, z0=1, z1=1)
crossbow.fill('u', x0=6, x1=6, y0=6, y1=6, z0=2, z1=2)
crossbow.fill('w', x0=6, x1=6, y0=7, y1=15, z0=2, z1=2).fill('M', x0=6, x1=6, y0=16, z0=2, z1=2)  # bolt
# The scattergun stands along its stock the same way: a short, wide barrel with a
# flared mouth. A plain placeholder too.
scattergun = add(Model('scattergun', 5, 18, 3, [2.5, 7, 1.5]))
scattergun.fill('W', x0=2, x1=2, y0=0, y1=9, z0=1, z1=1).fill('W', x0=2, x1=2, y0=0, y1=3, z0=0, z1=0)      # stock
scattergun.fill('i', x0=2, x1=2, y0=5, y1=5, z0=0, z1=0).fill('g', x0=2, x1=2, y0=6, y1=6, z0=2, z1=2)       # trigger, lock
scattergun.fill('I', x0=1, x1=3, y0=7, y1=15, z0=1, z1=2).fill('g', x0=1, x1=3, y0=10, y1=10, z0=1, z1=2)    # barrel, band
scattergun.fill('i', x0=0, x1=4, y0=16, y1=17).fill('e', x0=1, x1=3, y0=17, y1=17, z0=1, z1=1)               # mouth

# Their masters' own: the same two, bigger, with gilt where the plain ones have
# iron. Plain placeholders, for the art pass to finish.
arbalest = add(Model('arbalest', 15, 21, 3, [7.5, 9, 1.5]))
arbalest.fill('W', x0=7, x1=7, y0=0, y1=19, z0=1, z1=1).fill('W', x0=7, x1=7, y0=0, y1=4, z0=0, z1=0)        # stock
arbalest.fill('g', x0=7, x1=7, y0=6, y1=6, z0=0, z1=0).fill('L', x0=7, x1=7, y0=8, y1=11, z0=0, z1=0)        # trigger, wrap
for out in range(1, 8):                                          # the bow, two deep
    for x in (7 - out, 7 + out):
        arbalest.fill('g', x0=x, x1=x, y0=17 - out // 2, y1=19 - out // 2, z0=1, z1=1)
        arbalest.fill('u', x0=x, x1=x, y0=7 + out, y1=7 + out, z0=1, z1=1)                                   # string
arbalest.fill('w', x0=7, x1=7, y0=8, y1=18, z0=2, z1=2).fill('M', x0=7, x1=7, y0=19, z0=2, z1=2)             # bolt
thunderer = add(Model('thunderer', 7, 21, 3, [3.5, 8, 1.5]))
thunderer.fill('W', x0=3, x1=3, y0=0, y1=10, z0=1, z1=1).fill('W', x0=3, x1=3, y0=0, y1=4, z0=0, z1=0)       # stock
thunderer.fill('g', x0=3, x1=3, y0=6, y1=7, z0=0, z1=0).fill('I', x0=2, x1=4, y0=8, y1=17, z0=1, z1=2)       # trigger, barrel
for y in (11, 15):
    thunderer.fill('g', x0=2, x1=4, y0=y, y1=y, z0=1, z1=2)
thunderer.fill('i', x0=1, x1=5, y0=18, y1=18).fill('g', x0=0, x1=6, y0=19, y1=20).fill('e', x0=2, x1=4, y0=20, y1=20, z0=1, z1=1)  # mouth

# The rest of the melee kit, so a sword, an axe, a mace and a shield read apart
# at a glance in the hand and on the back.
knife = add(Model('knife', 1, 9, 3, [0.5, 2, 1.5]))
knife.fill('W', y1=2, z0=1, z1=1).fill('g', y0=3, y1=3).fill('m', y0=4, z0=1, z1=1).fill('M', y0=4, y1=7, z0=0, z1=0)
knife.fill('.', y0=8, z0=0, z1=0).fill('.', y0=8, z0=2, z1=2)
greatsword = add(Model('greatsword', 1, 27, 3, [0.5, 3, 1.5]))
greatsword.fill('W', y1=5, z0=1, z1=1).fill('g', y0=6, y1=6).fill('m', y0=7, z0=1, z1=1).fill('M', y0=7, y1=25, z0=0, z1=0)
greatsword.fill('M', y0=7, y1=25, z0=2, z1=2).fill('.', y0=26, z0=0, z1=0).fill('.', y0=26, z0=2, z1=2)
# A slim single-edged blade on a wrapped handle with a small round guard.
katana = add(Model('katana', 1, 19, 2, [0.5, 2, 1]))
katana.fill('L', y1=4, z0=1, z1=1).fill('g', y0=5, y1=5).fill('m', y0=6, z0=1, z1=1).fill('M', y0=6, y1=18, z0=0, z1=0)
katana.fill('.', y0=18, z0=1, z1=1)
# Axes: a wooden haft with an iron head reaching back from the cutting edge.
handaxe = add(Model('handaxe', 2, 11, 5, [1, 1, 4]))
handaxe.fill('w', y1=10, z0=4, z1=4).fill('i', y0=7, y1=10, z0=1, z1=3).fill('M', y0=6, y1=10, z0=0, z1=0)
battleaxe = add(Model('battleaxe', 2, 23, 9, [1, 2, 4.5]))
battleaxe.fill('W', y1=22, z0=4, z1=4)
for z, (y0, y1) in [(0, (13, 21)), (1, (14, 20)), (2, (15, 19)), (3, (16, 18)), (5, (16, 18)), (6, (15, 19)), (7, (14, 20)), (8, (13, 21))]:
    battleaxe.fill('M' if z in (0, 8) else 'i', y0=y0, y1=y1, z0=z, z1=z)
battleaxe.fill('I', y0=16, y1=18, z0=4, z1=4)
# A veteran's master's: wider and gilt at its middle. A plain placeholder.
greataxe = add(Model('greataxe', 2, 26, 11, [1, 2, 5.5]))
greataxe.fill('W', y1=25, z0=5, z1=5)
for out, (y0, y1) in enumerate([(18, 20), (17, 21), (16, 22), (15, 23), (14, 24)], 1):
    for z in (5 - out, 5 + out):
        greataxe.fill('M' if out == 5 else 'i', y0=y0, y1=y1, z0=z, z1=z)
greataxe.fill('g', y0=17, y1=21, z0=5, z1=5)
# The mace: a short haft and a heavy flanged iron head.
mace = add(Model('mace', 3, 12, 3, [1.5, 1, 1.5]))
mace.fill('w', x0=1, x1=1, y1=7, z0=1, z1=1).fill('I', y0=8, y1=11).fill('i', x0=1, x1=1, y0=8, y1=11)
mace.fill('i', y0=9, y1=10, x0=1, x1=1).fill('.', x0=0, x1=0, y0=11, y1=11, z0=0, z1=0).fill('.', x0=2, x1=2, y0=11, y1=11, z0=2, z1=2)
# A hand-hewn root club: narrow wrapped grip, asymmetric knot and facets,
# with dark grain tracking its taper instead of metal ornament. Same grip pivot.
club = add(Model('club', 4, 13, 4, [1.5, 1, 1.5]))
club.dye = {'W':'#593a25','w':'#976536','l':'#b9874f','L':'#3d2b25',
            'H':'#d4a364','G':'#754d2f'}
for y in range(13):
    for z in range(4):
        for x in range(4):
            # centre stays on the grip, but the crown bends to a knotted side.
            if y < 4:
                keep = (x,z)==(1,1)
            elif y < 7:
                keep = abs(x-1)+abs(z-1)<=1
            elif y < 11:
                keep = abs(x-1.6)+abs(z-1.5)<=2.6
            elif y < 12:
                keep = abs(x-1.6)+abs(z-1.5)<=2.0
            else:
                keep = abs(x-1.5)+abs(z-1.5)<=1.0
            if keep:
                c = 'L' if y<4 else 'W' if x==0 or z==0 else 'l' if (x+2*z+y//3)%5==0 else 'G' if (x+z)%3==0 else 'w'
                if y in (0,3) and y<4: c='G'
                if y==12: c='H' if x==1 else 'l'
                club.grid[y][z][x] = c
club.fill('W',3,3,8,9,1,2).fill('l',3,3,9,9,1,1).fill('H',2,2,10,10,3,3)
# The shield faces forward from the off hand: the grip socket turns +y to
# point ahead, so the board spans x and z and its face is the high y.
shield = add(Model('shield', 10, 2, 12, [5, 0, 6]))
shield.fill('W', y0=0, y1=0).fill('w', y0=1, y1=1).fill('I', y0=1, y1=1, x0=0, x1=0).fill('I', y0=1, y1=1, x0=9, x1=9)
shield.fill('I', y0=1, y1=1, z0=0, z1=0).fill('I', y0=1, y1=1, z0=11, z1=11).fill('g', y0=1, y1=1, x0=4, x1=5, z0=5, z1=6)

# Shots in flight (the engine's StaticVoidShots draws "shot_" + kind) point
# along +z with the pivot at the head, where the server puts the arrow.
arrow = add(Model('shot_arrow', 3, 3, 12, [1.5, 1.5, 11]))
arrow.fill('w', x0=1, x1=1, y0=1, y1=1)                     # shaft
arrow.fill('u', x0=0, x1=2, y0=1, y1=1, z0=0, z1=2)         # fletching, flat
arrow.fill('u', x0=1, x1=1, y0=0, y1=2, z0=0, z1=2)         # and upright
arrow.fill('I', x0=1, x1=1, y0=1, y1=1, z0=10, z1=11)       # iron head

# Fantasy siege artwork: chipped slate with pale and copper mineral seams,
# asymmetrical facets instead of a two-tone ball. Same envelope and pivot.
stone = add(Model('shot_stone', 7, 7, 7, [3.5, 3.5, 3.5]))
stone.dye = {'I':'#4d5059','i':'#87959c','r':'#b3beb7','g':'#c08f54','J':'#696d77','w':'#a9a092'}
for y in range(7):
    for z in range(7):
        for x in range(7):
            dx,dy,dz=x-3,y-3,z-3
            if dx*dx + dy*dy + dz*dz <= 12 and abs(dx)+abs(dy)+abs(dz) <= 5:
                c = 'I' if dy<0 else 'J' if dy==0 else 'i'
                if z+x-y==3: c='w'
                if x==2 and z==4 and y>=2: c='g'
                if y>=4 and (x+2*z+y)%4==0: c='r'
                stone.grid[y][z][x]=c

# Stylized prop art, not a physical mechanism: aged walnut, chipped bronze
# ornament, blue-grey fantasy stone in a crescent-shaped leather cradle.
# Preserve model id, pivot, dimensions and item/pose data.
sling = add(Model('sling', 9, 30, 5, [4.5, 13, 2.5]))
sling.dye = {'W':'#503127','w':'#86553b','l':'#bd8751','L':'#352931',
             'g':'#c3a06a','G':'#80613d','I':'#535a65','i':'#8997a3',
             'r':'#8e9fa2','J':'#5a7076','m':'#c7dacf','q':'#63403b'}
for y in range(1,23):
    for x in range(3,6):
        for z in range(1,4):
            if abs(x-4)+abs(z-2)<=1:
                sling.grid[y][z][x]='W' if x==3 or z==1 else 'l' if (y+x+2*z)%7==0 else 'w'
sling.fill('I',3,5,0,2,1,3).fill('g',3,5,2,2,1,3)
for y in range(8,15):
    sling.fill('L',3,5,y,y,1,3)
    sling.fill('q',3,5,y,y,4,4)
    sling.fill('l',3+(y%3),3+(y%3),y,y,4,4)
for y in (7,15,20,22):
    sling.fill('G',2,6,y,y,1,3).fill('g',3,5,y,y,4,4)
# Swept crescent head; stepped edges, a gap surrounding the faceted gem.
for y,wid in ((22,2),(23,3),(24,4),(25,4),(26,4),(27,3),(28,2)):
    for side in (-1,1):
        x=4+wid*side
        sling.fill('q',x,x,y,y,1,3).fill('l',x,x,y,y,4,4)
        if y in (23,25,27): sling.fill('g',x,x,y,y,0,0)
for y in range(24,30):
    for z in range(5):
        for x in range(2,7):
            if (x-4)**2+(y-26.5)**2+(z-2)**2<=7:
                sling.grid[y][z][x]='J' if z<2 or y<26 else 'm' if (x+z+y)%4==0 else 'r'
sling.fill('G',3,5,23,23,1,3).fill('g',4,4,23,23,4,4)

# The menders' staff: held and dropped model, a carved ash haft, bronze
# collars and three-dimensional open crown cradling a faceted verdigris stone.
# Keep the original pivot and 7x30x3 envelope so grips stay unchanged.
staff = add(Model('staff', 7, 30, 3, [3.5, 13, 1.5]))
staff.fill('w', x0=3,x1=3,y0=1,y1=22,z0=1,z1=1)
staff.fill('I',x0=3,x1=3,y0=0,y1=2,z0=1,z1=1)
for y in (3,9,16,21):
    staff.fill('g',x0=2,x1=4,y0=y,y1=y,z0=1,z1=1)
    staff.fill('g',x0=3,x1=3,y0=y,y1=y)
for y in range(10,16):
    staff.fill('L' if y%2 else 'l',x0=3,x1=3,y0=y,y1=y,z0=1,z1=1)
staff.fill('W',x0=3,x1=3,y0=17,y1=20,z0=1,z1=1)
staff.fill('g',x0=2,x1=4,y0=22,y1=23,z0=1,z1=1)
for x,y0,y1 in ((1,23,24),(0,24,27),(1,28,29)):
    staff.fill('g',x0=x,x1=x,y0=y0,y1=y1,z0=1,z1=1)
    staff.fill('g',x0=6-x,x1=6-x,y0=y0,y1=y1,z0=1,z1=1)
for z in (0,2):
    for x in (1,5): staff.fill('I',x0=x,x1=x,y0=25,y1=26,z0=z,z1=z)
    staff.fill('g',x0=3,x1=3,y0=23,y1=24,z0=z,z1=z)
staff.fill('c',x0=3,x1=3,y0=24,y1=28,z0=1,z1=1)
staff.fill('c',x0=2,x1=4,y0=25,y1=27,z0=1,z1=1)
staff.fill('c',x0=3,x1=3,y0=26,y1=27)
staff.fill('C',x0=3,x1=3,y0=26,y1=26,z0=2,z1=2)
staff.dye = {'c':'#4fbfa0','C':'#d5ffdf','g':'#d8ab67','I':'#434d57','w':'#a67349','W':'#715037','L':'#503938','l':'#79544b'}

# Weavers' wand: a blackwood handle, gilt collar and a four-pronged
# crown around a faceted amethyst. Keep the original hand socket and size.
wand = add(Model('wand', 7, 25, 3, [3.5, 9, 1.5]))
wand.fill('w',x0=3,x1=3,y0=1,y1=16,z0=1,z1=1)
wand.fill('g',x0=3,x1=3,y0=0,y1=1,z0=1,z1=1)
for y in (5,12,15):
    wand.fill('g',x0=2,x1=4,y0=y,y1=y,z0=1,z1=1)
    wand.fill('g',x0=3,x1=3,y0=y,y1=y)
for y in range(6,12):
    wand.fill('L' if y%2 else 'W',x0=3,x1=3,y0=y,y1=y,z0=1,z1=1)
for y,x in [(16,2),(17,1),(18,0),(19,0),(20,0),(21,1),(22,1),(23,2),(24,3)]:
    wand.fill('g' if y in (16,24) else 'W',x0=x,x1=x,y0=y,y1=y,z0=1,z1=1)
    wand.fill('g' if y in (16,24) else 'W',x0=6-x,x1=6-x,y0=y,y1=y,z0=1,z1=1)
wand.fill('g',x0=2,x1=4,y0=16,y1=16,z0=1,z1=1)
wand.fill('c',x0=3,x1=3,y0=17,y1=23,z0=1,z1=1)
wand.fill('c',x0=2,x1=4,y0=19,y1=21,z0=1,z1=1)
wand.fill('C',x0=3,x1=3,y0=19,y1=22)
wand.fill('g',x0=3,x1=3,y0=17,y1=18,z0=0,z1=0)
wand.fill('g',x0=3,x1=3,y0=17,y1=18,z0=2,z1=2)
wand.dye = {'c':'#8153c5','C':'#e6ccff','g':'#d8aa66','w':'#342c40','W':'#806a94','L':'#564052'}

# The masters' staff and wand: the same work, longer, with a brighter stone and gilt
# where the plain ones have wood. Plain placeholders, for the art pass to finish.
greatstaff = add(Model('greatstaff', 9, 34, 3, [4.5, 14, 1.5]))
greatstaff.fill('W', x0=4, x1=4, y0=0, y1=25, z0=1, z1=1)
for y in (2, 9, 17, 24):
    greatstaff.fill('g', x0=3, x1=5, y0=y, y1=y, z0=1, z1=1).fill('g', x0=4, x1=4, y0=y, y1=y)
for out, y0, y1 in ((1, 25, 26), (2, 26, 27), (3, 27, 28), (4, 28, 32), (3, 33, 33)):
    for x in (4 - out, 4 + out):
        greatstaff.fill('g', x0=x, x1=x, y0=y0, y1=y1, z0=1, z1=1)
greatstaff.fill('c', x0=3, x1=5, y0=28, y1=31, z0=1, z1=1).fill('c', x0=4, x1=4, y0=28, y1=31).fill('C', x0=4, x1=4, y0=29, y1=32, z0=1, z1=1)
greatstaff.dye = {'c': '#58e0b8', 'C': '#eafff2', 'g': '#f0c266', 'W': '#d9d2c0'}
greatwand = add(Model('greatwand', 9, 29, 3, [4.5, 10, 1.5]))
greatwand.fill('w', x0=4, x1=4, y0=0, y1=19, z0=1, z1=1)
for y in (0, 6, 13, 18):
    greatwand.fill('g', x0=3, x1=5, y0=y, y1=y, z0=1, z1=1).fill('g', x0=4, x1=4, y0=y, y1=y)
for out, y0, y1 in ((1, 19, 19), (2, 20, 20), (3, 21, 21), (4, 22, 25), (3, 26, 27), (2, 28, 28)):
    for x in (4 - out, 4 + out):
        greatwand.fill('g', x0=x, x1=x, y0=y0, y1=y1, z0=1, z1=1)
greatwand.fill('c', x0=3, x1=5, y0=21, y1=26, z0=1, z1=1).fill('c', x0=4, x1=4, y0=20, y1=27).fill('C', x0=4, x1=4, y0=22, y1=25, z0=2, z1=2)
greatwand.dye = {'c': '#a35cf0', 'C': '#f3e3ff', 'g': '#f0c266', 'w': '#241c30'}

# Creature: hunched, broad, horned; clawed feet the boots replace.
c_head = add(Model('creature_head', 8, 7, 8, [4, 0, 4]).fill('c').fill('C', y0=0, y1=1))
c_head.fill('r', x0=1, x1=2, y0=4, y1=4, z0=7, z1=7).fill('r', x0=5, x1=6, y0=4, y1=4, z0=7, z1=7)
c_head.fill('k', x0=0, x1=0, y0=6, z0=3, z1=4).fill('k', x0=7, x1=7, y0=6, z0=3, z1=4)
c_head.fill('k', x0=2, x1=5, y0=0, y1=0, z0=7, z1=7)          # teeth
c_torso = add(Model('creature_torso', 11, 9, 6, [5.5, 0, 3]).fill('c').fill('C', z1=1).fill('C', y0=0, y1=1))
c_upper_r = add(Model('creature_upper_arm_r', 4, 6, 4, [2, 6, 2]).fill('c').fill('C', x0=3))
add(c_upper_r.mirror('creature_upper_arm_l'))
c_fore_r = add(Model('creature_forearm_r', 4, 5, 4, [2, 5, 2]).fill('c').fill('C', y0=0, y1=0))
add(c_fore_r.mirror('creature_forearm_l'))
c_hand_r = add(Model('creature_hand_r', 4, 3, 4, [2, 3, 2]).fill('C').fill('k', y0=0, y1=0, z0=3))
add(c_hand_r.mirror('creature_hand_l'))
c_thigh_r = add(Model('creature_thigh_r', 5, 5, 5, [2.5, 5, 2.5]).fill('c').fill('C', z0=0, z1=0))
add(c_thigh_r.mirror('creature_thigh_l'))
c_shin_r = add(Model('creature_shin_r', 4, 5, 4, [2, 5, 2]).fill('c').fill('C', y0=0, y1=1))
add(c_shin_r.mirror('creature_shin_l'))
c_foot_r = add(Model('creature_foot_r', 5, 2, 6, [2.5, 2, 2]).fill('C').fill('k', y0=0, y1=0, z0=5))
add(c_foot_r.mirror('creature_foot_l'))

refine(models, PALETTE, Model)
# Turn the single-edged axe around its haft, not its grip point. The
# hand socket points the haft along local +Y; the edge must face the
# other way (outward/down on the chopping stroke), without changing
# the shared grip position or the blade's authored paint.
handaxe.grid = [[row[::-1] for row in layer[::-1]] for layer in handaxe.grid]
handaxe.pivot = [handaxe.w - handaxe.pivot[0], handaxe.pivot[1], handaxe.d - handaxe.pivot[2]]

# Rival equipment uses the same rig and asset IDs, but each faction's kit
# has its own cut. Drops and thumbnails resolve these same part meshes.
COAT = {'torso': 'torso', 'arm.upper.l': 'upper_arm_l', 'arm.upper.r': 'upper_arm_r',
        'arm.lower.l': 'forearm_l', 'arm.lower.r': 'forearm_r'}
for camp in CAMP_PALETTES:
    for base in [*COAT.values(), 'helm_expedition']:
        fitted = add(sculpt(next(m for m in models if m.id == base), camp, Model))
        if base == 'helm_expedition':
            add(helmet_display(fitted, Model))
# A knight's plate: the coat's own cut in iron, the same in every town.
PLATE = {'t': '#a4acb4', 'T': '#6f7880', 'l': '#c9a23a', 'L': '#8a6d25', 's': '#a4acb4', 'S': '#6f7880'}
for base in COAT.values():
    add(next(m for m in models if m.id == base).dyed('plate_' + base, PLATE))

# ---------------------------------------------------------------- rigs
def bone(name, parent, pivot, rest=(0, 0, 0)):
    return {'name': name, 'parent': parent, 'pivot': pivot, 'rest': list(rest)}


def part(name, bone_name, model):
    return {'name': name, 'bone': bone_name, 'model': model}


def socket(name, bone_name, offset, rotation=(0, 0, 0)):
    return {'name': name, 'bone': bone_name, 'offset': offset, 'rotation': list(rotation)}


STATES = ['idle', 'walk', 'run', 'attack', 'hurt', 'death', 'jump', 'crouch', 'crouchWalk']
# Hit reactions the server rolls, on players and the creature.
REACTIONS = ['flinch', 'stagger', 'knockdown']
# The player's combat moves: a raised shield (block, its arms only), the Bash
# control's shield bash and kick, and the melee sweep's two directions.
MOVES = ['block', 'bash', 'kick', 'swing_rl', 'swing_lr']
# Held poses (items' pose/offPose), the blocked-strike recoil (an additive
# jolt) and a bow's release, recovery, nock and draw.
HELD = ['shieldRest', 'blockHit', 'bowReady', 'shoot']


def states(*extra):
    return [{'state': s, 'clip': s} for group in (STATES, *extra) for s in group]


# One base rig for every character in the world, players and NPCs alike: the
# same skeleton, part slots, sockets and animation states. A character is only
# overrides on top of it: where its joints sit (its proportions), how it rests
# (a hunch), which voxel model fills each part, and where its back sockets sit
# against its own torso. Clips name base bones, so every character can play
# every clip. Who drives a character (player input or NPC rules) is not part of
# the rig. The first-person arms below are a separate presentation layer.
SKELETON = [
    ('hips', ''), ('spine', 'hips'), ('head', 'spine'),
    ('arm.l', 'spine'), ('forearm.l', 'arm.l'), ('hand.l', 'forearm.l'),
    ('arm.r', 'spine'), ('forearm.r', 'arm.r'), ('hand.r', 'forearm.r'),
    ('leg.l', 'hips'), ('shin.l', 'leg.l'), ('foot.l', 'shin.l'),
    ('leg.r', 'hips'), ('shin.r', 'leg.r'), ('foot.r', 'shin.r'),
]
# Body-part slots, bound to bones. Equipment swaps these by name (boots replace
# foot.l and foot.r); the quiver starts empty and only shows when worn.
PART_SLOTS = [
    ('torso', 'spine'), ('head', 'head'),
    ('arm.upper.l', 'arm.l'), ('arm.lower.l', 'forearm.l'), ('hand.l', 'hand.l'),
    ('arm.upper.r', 'arm.r'), ('arm.lower.r', 'forearm.r'), ('hand.r', 'hand.r'),
    ('leg.upper.l', 'leg.l'), ('leg.lower.l', 'shin.l'), ('foot.l', 'foot.l'),
    ('leg.upper.r', 'leg.r'), ('leg.lower.r', 'shin.r'), ('foot.r', 'foot.r'),
    ('quiver', 'spine'),
]
# Named sockets that held and holstered items attach to: bone, offset, rotation.
SOCKETS = [
    ('grip.r', 'hand.r', v(0, -1.5, 0.5), (90, 0, 0)),
    ('grip.l', 'hand.l', v(0, -1.5, 0.5), (90, 0, 0)),
    ('shield.r', 'hand.r', v(0, -1.5, 0.5), (90, 0, 0)),
    ('shield.l', 'hand.l', v(0, -1.5, 0.5), (90, 0, 0)),
    ('back', 'spine', v(0, 4.5, -3.5), (0, 0, 35)),
    ('back.l', 'spine', v(-1, 4.5, -3.5), (0, 0, -35)),
    # A bow in the bow hand: limbs up and down, string toward the archer.
    ('bow.l', 'hand.l', v(0, -1.5, 0.5), (-90, 0, 0)),
    # The asymmetric mender staff needs its crown upright in bowReady.
    ('staff.l', 'hand.l', v(0, -1.5, 0.5), (90, 0, 0)),
    # A crossbow in the same hand: its stock pointing ahead, its bow level.
    ('crossbow.l', 'hand.l', v(0, -1.5, 0.5), (0, 0, 180)),
]
QUIVER_OFFSET = v(3, 2, -3.5)
# The animation contract: every state, on every character.
CONTRACT = states(REACTIONS, MOVES, HELD)


def character_rig(rig_id, joints, models, rest=None, sockets=None, quiver=QUIVER_OFFSET):
    """The base rig with one character's overrides. joints and models must name
    every base bone and every body part (not the quiver); rest and sockets
    override only what they name."""
    rest, sockets = rest or {}, sockets or {}
    bones = [name for name, _ in SKELETON]
    parts = [name for name, _ in PART_SLOTS if name != 'quiver']
    assert sorted(joints) == sorted(bones), f'{rig_id} joints must name exactly the base bones'
    assert sorted(models) == sorted(parts), f'{rig_id} models must name exactly the base parts'
    assert set(rest) <= set(bones), f'{rig_id} rests an unknown bone'
    assert set(sockets) <= {s[0] for s in SOCKETS}, f'{rig_id} moves an unknown socket'
    return {
        'id': rig_id, 'walkSpeed': 0.3, 'runSpeed': 4.5,
        'bones': [bone(name, parent, joints[name], rest.get(name, (0, 0, 0))) for name, parent in SKELETON],
        'parts': [part(name, b, models[name]) if name != 'quiver' else {'name': name, 'bone': b, 'model': '', 'offset': quiver}
                  for name, b in PART_SLOTS],
        'sockets': [socket(name, b, sockets.get(name, offset), rotation) for name, b, offset, rotation in SOCKETS],
        'states': CONTRACT,
    }


def limbs(prefix, names):
    """The same body-part models under a character's own prefix."""
    return {slot: prefix + model for slot, model in names.items()}


BODY_MODELS = {
    'torso': 'torso', 'head': 'head',
    'arm.upper.l': 'upper_arm_l', 'arm.lower.l': 'forearm_l', 'hand.l': 'hand_l',
    'arm.upper.r': 'upper_arm_r', 'arm.lower.r': 'forearm_r', 'hand.r': 'hand_r',
    'leg.upper.l': 'thigh_l', 'leg.lower.l': 'shin_l', 'foot.l': 'foot_l',
    'leg.upper.r': 'thigh_r', 'leg.lower.r': 'shin_r', 'foot.r': 'foot_r',
}

humanoid = character_rig('humanoid', joints={
    'hips': v(0, 14, 0), 'spine': v(0, 0, 0), 'head': v(0, 9, 0),
    'arm.l': v(-6, 8.5, 0), 'forearm.l': v(0, -5, 0), 'hand.l': v(0, -4, 0),
    'arm.r': v(6, 8.5, 0), 'forearm.r': v(0, -5, 0), 'hand.r': v(0, -4, 0),
    'leg.l': v(-2.5, 0, 0), 'shin.l': v(0, -6, 0), 'foot.l': v(0, -6, 0),
    'leg.r': v(2.5, 0, 0), 'shin.r': v(0, -6, 0), 'foot.r': v(0, -6, 0),
}, models=limbs('', BODY_MODELS))

# Civilian body-part variants on the exact humanoid skeleton, joint positions,
# sockets and animation clips. Equipment still replaces these parts normally.
workers = {}
for camp in CAMP_PALETTES:
    art, parts = worker_art({m.id:m for m in models}, camp, Model)
    models.extend(map(finish, art))
    workers[camp] = worker_rig(humanoid, camp, parts)

folk = {}
for camp in CAMP_PALETTES:
    art, parts = folk_art({m.id:m for m in models}, camp, Model)
    models.extend(map(finish, art))
    folk[camp] = folk_rig(humanoid, camp, parts)

# Siege crews: two distinct silhouettes below the identical equipped faction
# coat and helmet. Joints, sockets, animation clips and equipment are unchanged.
from copy import deepcopy
CREW = {
    'ember': {'p': '#684536', 'P': '#3e2b2b', 'G': '#b38752', 'g': '#e0bb79', 'L': '#40302e', 'l': '#956a48'},
    'tide': {'p': '#435c69', 'P': '#293f4c', 'G': '#a0b7b9', 'g': '#c8d2cb', 'L': '#2f4548', 'l': '#71868a'},
    **dyes('CREW'),
}
crews = {}
for camp in CAMP_PALETTES:
    rig, ember = deepcopy(humanoid), cut(camp) == 'ember'
    rig['id'] = camp + '_crew'
    by_model = {m.id:m for m in models}
    for component in rig['parts']:
        slot = component['name']
        if not slot.startswith(('leg.upper.', 'leg.lower.', 'hand.')):
            continue
        original = by_model[component['model']]
        # One extra forward voxel for knee pads and a thigh pocket, never
        # moving the original bone attachment or the equipped gear.
        extra = 1 if slot.startswith('leg.') else 0
        m = Model(camp+'_crew_'+original.id, original.w, original.h, original.d+extra, original.pivot[:])
        for y, layer in enumerate(original.grid):
            for z, row in enumerate(layer):
                m.grid[y][z] = row[:]
        m.dye = dict(original.dye)
        m.dye.update(CREW[camp])
        if slot.startswith('leg.lower.'):
            m.fill('L',0,3,1,1,0,3).fill('G',1,2,3,4,3,3)
            m.fill('g',1,1,4,4,3,3)
            if ember:
                m.fill('L',0,3,3,4,4,4).fill('G',1,2,3,4,4,4).fill('g',1,1,4,4,4,4)
            else:
                m.fill('l',1,2,2,4,4,4).fill('G',1,2,3,3,4,4)
            if not ember:
                m.fill('l',0,3,2,2,0,3).fill('G',0,3,0,0,0,3)
        elif slot.startswith('leg.upper.'):
            x = 0 if slot.endswith('.l') else 3
            m.fill('L',x,x,1,4,1,3).fill('l',x,x,2,3,2,3).fill('G',x,x,4,4,3,3)
            if slot.endswith('.l') == ember:
                m.fill('L',1,3,2,4,4,4).fill('l',1,3,3,4,4,4).fill('G',2,2,4,4,4,4)
        else:
            m.fill('L',0,2,0,0,0,2).fill('l',0,2,1,1,0,2).fill('G',1,1,1,1,2,2)
        add(finish(m))
        component['model'] = m.id
    crews[camp]=rig

# Defenders' role-specific appearance on the exact humanoid skeleton.
defenders = {}
for camp in CAMP_PALETTES:
    for role in ('militia', 'guard'):
        art, parts = defender_art({m.id:m for m in models}, camp, role, Model)
        models.extend(map(finish, art))
        defenders[camp,role] = defender_rig(humanoid, camp, role, parts)

# A rider and the two-legged beast under it, as one character on that skeleton.
riders, riders_models = {}, {}
for camp in CAMP_PALETTES:
    art, parts = rider_art(camp, Model)
    models.extend(map(finish, art))
    seat = {slot: model for slot, model in BODY_MODELS.items() if not slot.startswith(('leg.', 'foot.'))}
    riders_models[camp] = {**seat, **parts}
    riders[camp] = character_rig(f'{camp}_rider', joints=rider_joints(humanoid, v), models=riders_models[camp])
    riders[camp]['states'] = rider_states(riders[camp]['states'])

# The creature: shorter legs, longer arms, a forward hunch, its own hide, and a
# deeper torso, so its back sockets and quiver sit half a voxel further back.
creature = character_rig('creature', joints={
    'hips': v(0, 12, 0), 'spine': v(0, 0, 0), 'head': v(0, 9, 1),
    'arm.l': v(-7.5, 8, 0), 'forearm.l': v(0, -6, 0), 'hand.l': v(0, -5, 0),
    'arm.r': v(7.5, 8, 0), 'forearm.r': v(0, -6, 0), 'hand.r': v(0, -5, 0),
    'leg.l': v(-3, 0, 0), 'shin.l': v(0, -5, 0), 'foot.l': v(0, -5, 0),
    'leg.r': v(3, 0, 0), 'shin.r': v(0, -5, 0), 'foot.r': v(0, -5, 0),
}, models=limbs('creature_', BODY_MODELS), rest={'spine': (14, 0, 0), 'head': (-14, 0, 0)},
    sockets={'back': v(0, 4.5, -4), 'back.l': v(-1, 4.5, -4)}, quiver=v(3, 2, -4))
# Same skeleton and state names as the other world rigs; this creature
# overrides the attack art and opts into the engine's authored wind-up.
creature['states'] = [dict(state, clip='mossback.counter') if state['state'] == 'attack' else state
                      for state in creature['states']] + [{'state': 'windup', 'clip': 'mossback.windup'}]

# First-person arms, in camera space: forearms reach forward from below the view.
viewmodel = {
    'id': 'viewmodel',
    'bones': [
        bone('view', '', [0, 0, 0]),
        bone('forearm.r', 'view', [0.2, -0.3, 0.12], (-78, 0, 0)), bone('hand.r', 'forearm.r', v(0, -4, 0)),
        bone('forearm.l', 'view', [-0.2, -0.3, 0.12], (-78, 0, 0)), bone('hand.l', 'forearm.l', v(0, -4, 0)),
    ],
    'parts': [
        part('arm.lower.r', 'forearm.r', 'forearm_r'), part('hand.r', 'hand.r', 'hand_r'),
        part('arm.lower.l', 'forearm.l', 'forearm_l'), part('hand.l', 'hand.l', 'hand_l'),
    ],
    # Held items point up and a little forward in view.
    'sockets': [
        socket('grip.r', 'hand.r', v(0, -1.5, 0.5), (105, 0, 0)),
        socket('grip.l', 'hand.l', v(0, -1.5, 0.5), (90, 0, 0)),
        # Counter the -78 degree camera-space forearm pitch. The shield's +Y
        # face points almost along camera +Z, not up like a flat serving tray.
        socket('shield.r', 'hand.r', v(0, -1.5, 0.5), (160, 0, 0)),
        socket('shield.l', 'hand.l', v(0, -1.5, 0.5), (160, 0, 0)),
        socket('bow.l', 'hand.l', v(0, -1.5, 0.5), (-90, 0, 0)),
        socket('staff.l', 'hand.l', v(0, -1.5, 0.5), (90, 0, 0)),
        socket('crossbow.l', 'hand.l', v(0, -1.5, 0.5), (0, 0, 180)),
    ],
    'states': [{'state': 'idle', 'clip': 'view.idle'}, {'state': 'walk', 'clip': 'view.walk'},
               {'state': 'attack', 'clip': 'view.attack'},
               {'state': 'swing_rl', 'clip': 'view.swing_rl'}, {'state': 'swing_lr', 'clip': 'view.swing_lr'},
               {'state': 'block', 'clip': 'view.block'}, {'state': 'blockHit', 'clip': 'view.blockHit'},
               {'state': 'shieldRest', 'clip': 'view.shieldRest'},
               {'state': 'bowReady', 'clip': 'view.bowReady'}, {'state': 'shoot', 'clip': 'view.shoot'}],
    # A confirmed swing turns the whole view across its arc, so the held blade
    # sweeps the screen from one side to the other and stops where the server
    # says it met something.
    'swingBone': 'view',
    'walkSpeed': 0.3, 'runSpeed': 99,
}

# ---------------------------------------------------------------- clips
def track(bone_name, times, rotations=None, positions=None):
    t = {'bone': bone_name, 'times': times}
    if rotations:
        t['rotations'] = [c for r in rotations for c in r]
    if positions:
        t['positions'] = [round(c, 4) for p in positions for c in p]
    return t


def clip(name, length, loop, *tracks, active=None):
    """active: where a swing's cut ends. A timed swing plays the clip up to it
    over the weapon's short cut time and the rest over the recovery."""
    c = {'name': name, 'length': length, 'loop': loop}
    if active is not None:
        c['active'] = active
    c['tracks'] = list(tracks)
    return c


def swing(bone_name, length, amount, phase=0):
    """A loop forward and back: amount degrees about x, half a period apart for phase 1."""
    a, b = (-amount, amount) if phase == 0 else (amount, -amount)
    return track(bone_name, [0, length / 2, length], [(a, 0, 0), (b, 0, 0), (a, 0, 0)])


def knee(bone_name, length, amount, phase=0):
    bend, straight = (amount, 0, 0), (0, 0, 0)
    keys = [straight, bend, straight] if phase == 0 else [bend, straight, bend]
    return track(bone_name, [0, length / 2, length], keys)


# Bow poses, solved with forward kinematics in the engine's conventions so the
# bow stands upright in front of the face with its string toward the archer
# and the drawing hand on the string (arm, forearm, hand Euler angles).
BOW_L_POSE = [(-91.6, 22.6, 7.6), (-4, 0, 0), (4.9, -0.5, -30.2)]
BOW_L = [track(b, [0, 1.0], [r, r]) for b, r in zip(['arm.l', 'forearm.l', 'hand.l'], BOW_L_POSE)]
BOW_R = {
    'draw':    [(2.7, -39.4, -104.9), (-88.3, 0, 0), (13.2, 0, 0)],
    'release': [(-5.5, -63.3, -115.4), (-113.3, 0, 0), (3.3, 0, 0)],
    'reach':   [(-168.3, 40.4, 9), (-110.9, 0, 0), (-3, 0, 0)],
    'nock':    [(-11.9, 16.5, -90.6), (-45.2, 0, 0), (17.1, -0.5, -3.2)],
}
BOW_R_DRAWN = [track(b, [0, 1.0], [r, r]) for b, r in zip(['arm.r', 'forearm.r', 'hand.r'], BOW_R['draw'])]
# Release at once, back to the quiver, nocked by .55, drawn again by .9.
SHOOT_T = [0, .07, .3, .55, .9, 1.0]
SHOOT_KEYS = ['draw', 'release', 'reach', 'nock', 'draw', 'draw']
# First person: forearm rotation and offset from its rest, in camera space.
VIEW_BOW_L = [(-10.3, 29.5, -5.8), (.035, .154, .236)]
VIEW_BOW_R = {
    'draw':    [(-31, -2.7, -35.6), (-.141, .069, -.159)],
    'release': [(-32.9, -3, -29.8), (-.08, .034, -.232)],
    'reach':   [(7.3, 5.4, 39), (-.164, .058, -.326)],
    'nock':    [(-20.9, -1.9, -21.2), (-.2, .103, .069)],
}

# The Mossback plants, leans in and cocks one fist out to the side. This
# reads opposite the two-armed backward hurt silhouette, even head-on.
# The counter starts at exactly the last authored wind-up pose.
MOSSBACK_READY = [
    ('spine', (23, -24, -8), (17, 24, 4)),
    ('head', (-18, 21, 6), (-11, -18, -3)),
    ('arm.r', (20, -12, 66), (-98, 4, -7)),
    ('forearm.r', (-105, -8, 0), (-10, 0, 0)),
    ('arm.l', (-29, 5, -22), (15, 0, -28)),
    ('forearm.l', (-46, 0, 0), (-19, 0, 0)),
]
W, R = 0.6, 0.4
clips = [
    clip('mossback.windup', 0.6, False,
         *(track(b, [0, .14, .34, .6], [(0, 0, 0), tuple(a * .65 for a in ready), ready, ready])
           for b, ready, _ in MOSSBACK_READY)),
    clip('mossback.counter', 0.38, False,
         *(track(b, [0, .055, .13, .38], [ready, contact, contact, (0, 0, 0)])
           for b, ready, contact in MOSSBACK_READY), active=.13),
    clip('idle', 2.4, True,
         track('spine', [0, 1.2, 2.4], [(0, 0, 0), (2, 0, 0), (0, 0, 0)]),
         track('arm.l', [0, 1.2, 2.4], [(0, 0, -3), (2, 0, -5), (0, 0, -3)]),
         track('arm.r', [0, 1.2, 2.4], [(0, 0, 3), (2, 0, 5), (0, 0, 3)])),
    clip('walk', W, True,
         swing('leg.l', W, 24, 0), swing('leg.r', W, 24, 1),
         knee('shin.l', W, 30, 1), knee('shin.r', W, 30, 0),
         swing('arm.l', W, 18, 1), swing('arm.r', W, 18, 0),
         track('hips', [0, W / 4, W / 2, 3 * W / 4, W], positions=[(0, 0, 0), (0, .03, 0), (0, 0, 0), (0, .03, 0), (0, 0, 0)])),
    clip('run', R, True,
         swing('leg.l', R, 42, 0), swing('leg.r', R, 42, 1),
         knee('shin.l', R, 70, 1), knee('shin.r', R, 70, 0),
         swing('arm.l', R, 40, 1), swing('arm.r', R, 40, 0),
         track('forearm.l', [0, R], [(-60, 0, 0), (-60, 0, 0)]), track('forearm.r', [0, R], [(-60, 0, 0), (-60, 0, 0)]),
         track('spine', [0, R], [(10, 0, 0), (10, 0, 0)]),
         track('hips', [0, R / 4, R / 2, 3 * R / 4, R], positions=[(0, 0, 0), (0, .06, 0), (0, 0, 0), (0, .06, 0), (0, 0, 0)])),
    clip('attack', 0.45, False,
         track('arm.r', [0, .15, .28, .45], [(0, 0, 0), (-160, 0, 10), (-40, 0, -10), (0, 0, 0)]),
         track('forearm.r', [0, .15, .28, .45], [(0, 0, 0), (-20, 0, 0), (-10, 0, 0), (0, 0, 0)]),
         track('spine', [0, .15, .28, .45], [(0, 0, 0), (-4, -18, 0), (8, 22, 0), (0, 0, 0)]), active=.28),
    clip('hurt', 0.35, False,
         track('spine', [0, .08, .35], [(0, 0, 0), (-14, 6, 0), (0, 0, 0)]),
         track('head', [0, .08, .35], [(0, 0, 0), (-12, 0, 0), (0, 0, 0)]),
         track('arm.l', [0, .08, .35], [(0, 0, 0), (-20, 0, -25), (0, 0, 0)]),
         track('arm.r', [0, .08, .35], [(0, 0, 0), (-20, 0, 25), (0, 0, 0)])),
    clip('death', 1.0, False,
         track('hips', [0, .5, .8, 1.0], [(0, 0, 0), (-50, 0, 6), (-88, 0, 8), (-90, 0, 8)],
               [(0, 0, 0), (0, -.25, -.1), (0, -.7, -.2), (0, -.72, -.2)]),
         track('arm.l', [0, .8], [(0, 0, 0), (-30, 0, -60)]), track('arm.r', [0, .8], [(0, 0, 0), (-30, 0, 70)]),
         track('leg.l', [0, .8], [(0, 0, 0), (-20, 0, -8)]), track('shin.l', [0, .8], [(0, 0, 0), (25, 0, 0)])),
    clip('jump', 0.55, False,
         track('leg.l', [0, .15, .55], [(0, 0, 0), (-45, 0, 0), (0, 0, 0)]), track('leg.r', [0, .15, .55], [(0, 0, 0), (-30, 0, 0), (0, 0, 0)]),
         track('shin.l', [0, .15, .55], [(0, 0, 0), (70, 0, 0), (0, 0, 0)]), track('shin.r', [0, .15, .55], [(0, 0, 0), (55, 0, 0), (0, 0, 0)]),
         track('arm.l', [0, .15, .55], [(0, 0, 0), (-70, 0, -15), (0, 0, 0)]), track('arm.r', [0, .15, .55], [(0, 0, 0), (-70, 0, 15), (0, 0, 0)])),
    clip('crouch', 1.6, True,
         track('hips', [0, 1.6], [(0, 0, 0), (0, 0, 0)], [(0, -.3, 0), (0, -.3, 0)]),
         track('spine', [0, .8, 1.6], [(20, 0, 0), (22, 0, 0), (20, 0, 0)]),
         track('leg.l', [0, 1.6], [(-60, 0, 0), (-60, 0, 0)]), track('leg.r', [0, 1.6], [(-60, 0, 0), (-60, 0, 0)]),
         track('shin.l', [0, 1.6], [(100, 0, 0), (100, 0, 0)]), track('shin.r', [0, 1.6], [(100, 0, 0), (100, 0, 0)]),
         track('foot.l', [0, 1.6], [(-40, 0, 0), (-40, 0, 0)]), track('foot.r', [0, 1.6], [(-40, 0, 0), (-40, 0, 0)])),
    clip('crouchWalk', 0.8, True,
         track('hips', [0, .8], [(0, 0, 0), (0, 0, 0)], [(0, -.3, 0), (0, -.3, 0)]),
         track('spine', [0, .8], [(22, 0, 0), (22, 0, 0)]),
         track('leg.l', [0, .4, .8], [(-75, 0, 0), (-45, 0, 0), (-75, 0, 0)]), track('leg.r', [0, .4, .8], [(-45, 0, 0), (-75, 0, 0), (-45, 0, 0)]),
         track('shin.l', [0, .8], [(100, 0, 0), (100, 0, 0)]), track('shin.r', [0, .8], [(100, 0, 0), (100, 0, 0)]),
         track('foot.l', [0, .8], [(-40, 0, 0), (-40, 0, 0)]), track('foot.r', [0, .8], [(-40, 0, 0), (-40, 0, 0)])),
    # Quiet breathing on the hands only; the camera and aim stay still.
    clip('view.idle', 2.4, True,
         track('forearm.r', [0, .65, 1.25, 1.85, 2.4],
               [(0, 0, 0), (-.8, -.6, -.5), (-1.4, 0, .3), (-.4, .4, .4), (0, 0, 0)],
               [(0, 0, 0), (0, .004, -.004), (.002, .008, -.004), (.002, .003, 0), (0, 0, 0)]),
         track('forearm.l', [0, .65, 1.25, 1.85, 2.4],
               [(0, 0, 0), (-.4, .6, .6), (-1.1, .3, .3), (-.7, -.2, -.4), (0, 0, 0)],
               [(0, 0, 0), (0, .002, -.002), (-.002, .006, -.003), (-.002, .004, 0), (0, 0, 0)])),
    # Heel strikes dip both hands; the passing foot gives each side its own
    # small delayed rise and roll. Keep the movement out of the camera.
    clip('view.walk', .6, True,
         track('forearm.r', [0, .07, .17, .3, .37, .48, .6],
               [(-1, -1, -1), (2, -.5, -2), (-2, 1, 1), (1, 1, 1), (2, .5, 2), (-2, -1, -1), (-1, -1, -1)],
               [(0, -.006, .004), (-.004, -.014, -.006), (-.007, .005, -.008), (0, -.005, -.004),
                (.004, -.011, -.004), (.005, .009, .004), (0, -.006, .004)]),
         track('forearm.l', [0, .07, .17, .3, .37, .48, .6],
               [(1, -1, -1), (2, -.5, -2), (-2, 1, 1), (-1, 1, 1), (2, .5, 2), (-2, -1, -1), (1, -1, -1)],
               [(0, -.005, -.004), (-.004, -.011, -.004), (-.005, .009, .004), (0, -.006, .004),
                (.004, -.014, -.006), (.007, .005, -.008), (0, -.005, -.004)])),
    clip('view.attack', 0.4, False,
         track('forearm.r', [0, .12, .24, .4], [(0, 0, 0), (40, -10, 20), (-35, 20, -25), (0, 0, 0)],
               [(0, 0, 0), (0, .05, -.04), (-.08, -.04, .08), (0, 0, 0)]),
         track('forearm.l', [0, .12, .24, .4], [(0, 0, 0), (10, 0, 0), (-12, 0, 0), (0, 0, 0)],
               [(0, 0, 0), (0, 0, -.06), (0, 0, .05), (0, 0, 0)])),
    # Hit reactions: a flinch jolts, a stagger rocks back a step, a knockdown
    # drops to the ground (the engine holds it down for as long as it lasts).
    clip('flinch', 0.3, False,
         track('spine', [0, .07, .3], [(0, 0, 0), (-10, 8, 0), (0, 0, 0)]),
         track('head', [0, .07, .3], [(0, 0, 0), (-16, -6, 0), (0, 0, 0)])),
    clip('stagger', 0.6, False,
         track('hips', [0, .15, .6], [(0, 0, 0), (-8, 0, 0), (0, 0, 0)], [(0, 0, 0), (0, -.05, -.18), (0, 0, 0)]),
         track('spine', [0, .15, .6], [(0, 0, 0), (-24, 10, 0), (0, 0, 0)]),
         track('head', [0, .15, .6], [(0, 0, 0), (-18, 0, 0), (0, 0, 0)]),
         track('arm.l', [0, .15, .6], [(0, 0, 0), (-50, 0, -45), (0, 0, 0)]),
         track('arm.r', [0, .15, .6], [(0, 0, 0), (-50, 0, 45), (0, 0, 0)]),
         track('leg.l', [0, .15, .6], [(0, 0, 0), (25, 0, 0), (0, 0, 0)])),
    clip('knockdown', 1.5, False,
         track('hips', [0, .3, 1.5], [(0, 0, 0), (-84, 0, 4), (-84, 0, 4)],
               [(0, 0, 0), (0, -.68, -.25), (0, -.68, -.25)]),
         track('arm.l', [0, .3, 1.5], [(0, 0, 0), (-40, 0, -50), (-40, 0, -50)]),
         track('arm.r', [0, .3, 1.5], [(0, 0, 0), (-40, 0, 50), (-40, 0, 50)]),
         track('leg.r', [0, .3, 1.5], [(0, 0, 0), (-25, 0, 0), (-25, 0, 0)]),
         track('shin.r', [0, .3, 1.5], [(0, 0, 0), (40, 0, 0), (40, 0, 0)])),
    # A raised shield: only the left arm, so the legs keep walking.
    clip('block', 1.0, True,
         track('arm.l', [0, 1.0], [(-80, 0, 18), (-80, 0, 18)]),
         track('forearm.l', [0, 1.0], [(-35, 0, 0), (-35, 0, 0)])),
    # The Bash control: the shield punched forward, or a front kick.
    clip('bash', 0.45, False,
         track('arm.l', [0, .12, .45], [(-80, 0, 18), (-90, 0, 0), (0, 0, 0)]),
         track('forearm.l', [0, .12, .45], [(-35, 0, 0), (0, 0, 0), (0, 0, 0)]),
         track('spine', [0, .12, .45], [(0, 0, 0), (10, 18, 0), (0, 0, 0)]),
         track('hips', [0, .12, .45], [(0, 0, 0), (0, 0, 0), (0, 0, 0)], [(0, 0, 0), (0, 0, .12), (0, 0, 0)])),
    clip('kick', 0.5, False,
         track('leg.r', [0, .18, .5], [(0, 0, 0), (-85, 0, 0), (0, 0, 0)]),
         track('shin.r', [0, .08, .18, .5], [(0, 0, 0), (70, 0, 0), (0, 0, 0), (0, 0, 0)]),
         track('spine', [0, .18, .5], [(0, 0, 0), (-14, 0, 0), (0, 0, 0)]),
         track('arm.l', [0, .18, .5], [(0, 0, 0), (-30, 0, -30), (0, 0, 0)])),
    # The melee sweep: the weapon arm held out level while the engine turns the
    # torso across the confirmed arc (right to left, or left to right).
    clip('swing_rl', 0.45, False,
         track('arm.r', [0, .1, .35, .45], [(0, 0, 0), (-88, 0, 20), (-88, 0, 20), (0, 0, 0)]),
         track('forearm.r', [0, .1, .35, .45], [(0, 0, 0), (-10, 0, 0), (-10, 0, 0), (0, 0, 0)]), active=.35),
    clip('swing_lr', 0.45, False,
         track('arm.r', [0, .1, .35, .45], [(0, 0, 0), (-88, 0, -10), (-88, 0, -10), (0, 0, 0)]),
         track('forearm.r', [0, .1, .35, .45], [(0, 0, 0), (-10, 0, 0), (-10, 0, 0), (0, 0, 0)]), active=.35),
    # The engine aims the sweep and handles stop/recoil. Key the arm and
    # wrist, not a second yaw on the camera or root. Start in the attack pose
    # so a contact at the beginning of the arc still feels like a real strike.
    clip('view.swing_rl', .45, False,
         track('forearm.r', [0, .055, .135, .25, .36, .45],
               [(43, 0, -48), (41, -4, -56), (28, 0, -37), (13, 7, -22), (6, 2, -11), (0, 0, 0)],
               [(.055, .048, -.045), (.068, .068, -.025), (.032, .036, .105), (-.02, -.012, .12),
                (-.022, -.043, .045), (0, 0, 0)]),
         track('hand.r', [0, .055, .135, .25, .36, .45],
               [(-18, 3, -10), (-23, 5, -13), (-13, 0, -4), (6, -4, 8), (7, -2, 4), (0, 0, 0)]), active=.25),
    clip('view.swing_lr', .45, False,
         track('forearm.r', [0, .055, .135, .25, .36, .45],
               [(42, 0, 45), (40, 4, 53), (26, 2, 36), (14, -6, 21), (6, -3, 10), (0, 0, 0)],
               [(-.08, .039, -.028), (-.10, .06, -.013), (-.041, .031, .102), (.031, -.013, .116),
                (.027, -.039, .043), (0, 0, 0)]),
         track('hand.r', [0, .055, .135, .25, .36, .45],
               [(-17, -3, 10), (-22, -5, 13), (-12, 0, 4), (6, 4, -8), (7, 2, -4), (0, 0, 0)]), active=.25),
    # The shield carried low at the side while block is up to the player.
    clip('shieldRest', 1.0, True,
         track('arm.l', [0, 1.0], [(6, 0, -12), (6, 0, -12)]),
         track('forearm.l', [0, 1.0], [(-12, 0, 0), (-12, 0, 0)])),
    # A raised shield taking a blocked strike: a quick kick back, added on top
    # of whatever the arm is doing (keys start and end at zero).
    clip('blockHit', 0.18, False,
         track('arm.l', [0, .04, .18], [(0, 0, 0), (9, 0, -5), (0, 0, 0)]),
         track('forearm.l', [0, .04, .18], [(0, 0, 0), (-10, 0, 0), (0, 0, 0)])),
    # A bow held up and drawn: bow arm out in front of the face, string drawn
    # back to the chin (tools/characters: bow.l faces the string to the archer).
    clip('bowReady', 1.0, True, *BOW_L, *BOW_R_DRAWN),
    # A shot the server released: the string hand snaps back, reaches over the
    # shoulder for the next arrow, nocks it at the string and draws again, all
    # inside the bow's one-second recovery.
    clip('shoot', 1.0, False,
         track('arm.r', SHOOT_T, [BOW_R['draw'][0], BOW_R['release'][0], BOW_R['reach'][0], BOW_R['nock'][0], BOW_R['draw'][0], BOW_R['draw'][0]]),
         track('forearm.r', SHOOT_T, [BOW_R['draw'][1], BOW_R['release'][1], BOW_R['reach'][1], BOW_R['nock'][1], BOW_R['draw'][1], BOW_R['draw'][1]]),
         track('hand.r', SHOOT_T, [BOW_R['draw'][2], BOW_R['release'][2], BOW_R['reach'][2], BOW_R['nock'][2], BOW_R['draw'][2], BOW_R['draw'][2]]),
         track('arm.l', [0, .07, .3, 1.0], [BOW_L_POSE[0], (-86, 22.6, 7.6), BOW_L_POSE[0], BOW_L_POSE[0]]),
         track('forearm.l', [0, 1.0], [BOW_L_POSE[1], BOW_L_POSE[1]]),
         track('hand.l', [0, 1.0], [BOW_L_POSE[2], BOW_L_POSE[2]]),
         track('spine', [0, .07, .3, 1.0], [(0, 0, 0), (-3, 0, 0), (0, 0, 0), (0, 0, 0)])),
    # First person: the shield low at the bottom left, mostly out of the way.
    clip('view.shieldRest', 2.4, True,
         track('forearm.l', [0, 1.2, 2.4], [(6, 0, -10), (7.5, 0, -10), (6, 0, -10)],
               [(-.1, -.14, 0), (-.1, -.14, 0), (-.1, -.14, 0)])),
    # Block held: the shield lifted into the middle of the view.
    clip('view.block', 1.0, True,
         track('forearm.l', [0, 1.0], [(-5, 0, 0), (-5, 0, 0)], [(.15, .13, 0), (.15, .13, 0)])),
    clip('view.blockHit', 0.16, False,
         track('forearm.l', [0, .04, .16], [(0, 0, 0), (7, 0, 0), (0, 0, 0)], [(0, 0, 0), (0, -.015, -.05), (0, 0, 0)])),
    # First person bow: canted, the string hand drawn near the cheek.
    clip('view.bowReady', 1.0, True,
         track('forearm.l', [0, 1.0], [VIEW_BOW_L[0]] * 2, [VIEW_BOW_L[1]] * 2),
         track('forearm.r', [0, 1.0], [VIEW_BOW_R['draw'][0]] * 2, [VIEW_BOW_R['draw'][1]] * 2)),
    clip('view.shoot', 1.0, False,
         track('forearm.r', SHOOT_T, [VIEW_BOW_R[k][0] for k in SHOOT_KEYS], [VIEW_BOW_R[k][1] for k in SHOOT_KEYS]),
         track('forearm.l', [0, .07, .3, 1.0], [VIEW_BOW_L[0], (VIEW_BOW_L[0][0] + 4, VIEW_BOW_L[0][1], VIEW_BOW_L[0][2]), VIEW_BOW_L[0], VIEW_BOW_L[0]],
               [VIEW_BOW_L[1], (VIEW_BOW_L[1][0], VIEW_BOW_L[1][1], VIEW_BOW_L[1][2] + .02), VIEW_BOW_L[1], VIEW_BOW_L[1]])),
]
clips += rider_clips(clip, track)
clips += catapult_clips(clip, track)

# ---------------------------------------------------------------- items and kinds
items = [
    {'id': 'helmet', 'parts': [{'part': 'head', 'model': 'helm_expedition'}]},
    {'id': 'boots_leather', 'parts': [{'part': 'foot.l', 'model': 'boot_leather_l'}, {'part': 'foot.r', 'model': 'boot_leather_r'}]},
    {'id': 'boots_iron', 'parts': [{'part': 'foot.l', 'model': 'boot_iron_l'}, {'part': 'foot.r', 'model': 'boot_iron_r'}]},
    {'id': 'quiver_basic', 'parts': [{'part': 'quiver', 'model': 'quiver'}]},
    {'id': 'sword', 'held': 'sword', 'grip': 1, 'holster': 'back', 'holsterOff': 'back.l'},
    {'id': 'knife', 'held': 'knife', 'grip': 1, 'holster': 'back', 'holsterOff': 'back.l'},
    {'id': 'katana', 'held': 'katana', 'grip': 1, 'holster': 'back', 'holsterOff': 'back.l'},
    {'id': 'greatsword', 'held': 'greatsword', 'grip': 2, 'holster': 'back'},
    {'id': 'handaxe', 'held': 'handaxe', 'grip': 1, 'holster': 'back', 'holsterOff': 'back.l'},
    {'id': 'battleaxe', 'held': 'battleaxe', 'grip': 2, 'holster': 'back'},
    {'id': 'greataxe', 'held': 'greataxe', 'grip': 2, 'holster': 'back'},
    {'id': 'mace', 'held': 'mace', 'grip': 1, 'holster': 'back', 'holsterOff': 'back.l'},
    {'id': 'club', 'held': 'club', 'grip': 1, 'holster': 'back', 'holsterOff': 'back.l'},
    # Carried low in the off hand until block raises it.
    {'id': 'shield', 'held': 'shield', 'grip': 1, 'socket': 'shield.r', 'offSocket': 'shield.l', 'holster': 'back', 'holsterOff': 'back',
     'offPose': 'shieldRest'},
    # Held up and drawn, ready to release.
    {'id': 'bow', 'held': 'bow', 'grip': 2, 'socket': 'bow.l', 'holster': 'back', 'pose': 'bowReady'},
    {'id': 'longbow', 'held': 'longbow', 'grip': 2, 'socket': 'bow.l', 'holster': 'back', 'pose': 'bowReady'},
    # Held level at the shoulder; the other hand is at its trigger.
    {'id': 'crossbow', 'held': 'crossbow', 'grip': 2, 'socket': 'crossbow.l', 'holster': 'back', 'pose': 'bowReady'},
    {'id': 'scattergun', 'held': 'scattergun', 'grip': 2, 'socket': 'crossbow.l', 'holster': 'back', 'pose': 'bowReady'},
    {'id': 'arbalest', 'held': 'arbalest', 'grip': 2, 'socket': 'crossbow.l', 'holster': 'back', 'pose': 'bowReady'},
    {'id': 'thunderer', 'held': 'thunderer', 'grip': 2, 'socket': 'crossbow.l', 'holster': 'back', 'pose': 'bowReady'},
    # The crews' siege sling, the same way as the menders' staff.
    {'id': 'sling', 'held': 'sling', 'grip': 2, 'socket': 'bow.l', 'holster': 'back', 'pose': 'bowReady'},
    # The menders' staff, held out like a bow in the same hand; the other draws
    # the light from it.
    {'id': 'staff', 'held': 'staff', 'grip': 2, 'socket': 'staff.l', 'holster': 'back', 'pose': 'bowReady'},
    # The weavers' wand, the same way.
    {'id': 'wand', 'held': 'wand', 'grip': 2, 'socket': 'bow.l', 'holster': 'back', 'pose': 'bowReady'},
    # Their masters' own.
    {'id': 'greatstaff', 'held': 'greatstaff', 'grip': 2, 'socket': 'staff.l', 'holster': 'back', 'pose': 'bowReady'},
    {'id': 'greatwand', 'held': 'greatwand', 'grip': 2, 'socket': 'bow.l', 'holster': 'back', 'pose': 'bowReady'},
    {'id': 'plate', 'parts': [{'part': part, 'model': 'plate_' + base} for part, base in COAT.items()]},
]
for camp in CAMP_PALETTES:
    items += [
        {'id': f'{camp}_coat', 'parts': [{'part': part, 'model': f'{camp}_{base}'} for part, base in COAT.items()]},
        # ItemDisplay uses the standalone mesh first; the head-slot swap still
        # uses a fitted head. Server rules never put this item in a hand.
        {'id': f'{camp}_helmet', 'held': f'{camp}_helm_expedition_display',
         'parts': [{'part': 'head', 'model': f'{camp}_helm_expedition'}]},
    ]

kinds = [
    {'kind': 'player', 'rig': 'humanoid'},
    # Until NPC rows carry items, the creature always shows iron boots.
    {'kind': 'creature', 'rig': 'creature', 'worn': ['boots_iron']},
    {'kind': 'viewmodel', 'rig': 'viewmodel', 'offset': [0, 0, 0]},
]

# Spawned NPCs (server/world.json spawn lists). The engine draws each NPC with
# kind 'npc:<creature>', else 'npc'. Every NPC uses a rig derived from the base
# rig, so it shares the player's skeleton, sockets, slots and states; its look
# is only these items. What NPCs do stays on the server.
npc_kinds = [
    {'kind': 'npc', 'rig': 'humanoid'},
    {'kind': 'npc:trader', 'rig': 'humanoid', 'worn': ['boots_leather']},
    {'kind': 'npc:wanderer', 'rig': 'humanoid', 'worn': ['boots_leather'], 'mainHand': 'knife'},
    {'kind': 'npc:knight', 'rig': 'humanoid', 'worn': ['helmet', 'boots_iron'], 'mainHand': 'sword', 'offHand': 'shield',
     'drawn': True},
    {'kind': 'npc:archer', 'rig': 'humanoid', 'worn': ['boots_leather', 'quiver_basic'], 'mainHand': 'bow', 'grip': 2,
     'drawn': True},
    {'kind': 'npc:captive', 'rig': 'humanoid'},
    {'kind': 'npc:scavenger', 'rig': 'creature', 'mainHand': 'knife', 'drawn': True},
    {'kind': 'npc:bandit', 'rig': 'humanoid', 'worn': ['boots_leather'], 'mainHand': 'handaxe', 'drawn': True},
]
# The rival towns' people (server/world.json towns): workers with a hand axe,
# fighters in faction helmets with a sword, archers bareheaded with a bow,
# riders with a mace, menders bareheaded with a
# staff, weavers with a wand and the catapults' pilots in a helmet with a hand axe, all in their town's coat.
for camp in CAMP_PALETTES:
    npc_kinds += [
        {'kind': f'npc:{camp}-worker', 'rig': workers[camp]['id'], 'worn': [f'{camp}_coat', 'boots_leather'],
         'mainHand': 'handaxe', 'drawn': True},
        {'kind': f'npc:{camp}-fighter', 'rig': 'humanoid', 'worn': [f'{camp}_coat', f'{camp}_helmet', 'boots_leather'],
         'mainHand': 'sword', 'drawn': True},
        {'kind': f'npc:{camp}-archer', 'rig': 'humanoid', 'worn': [f'{camp}_coat', 'boots_leather', 'quiver_basic'],
         'mainHand': 'bow', 'grip': 2, 'drawn': True},
        {'kind': f'npc:{camp}-rider', 'rig': riders[camp]['id'], 'worn': [f'{camp}_coat', f'{camp}_helmet'],
         'mainHand': 'mace', 'drawn': True},
        {'kind': f'npc:{camp}-healer', 'rig': 'humanoid', 'worn': [f'{camp}_coat', 'boots_leather'],
         'mainHand': 'staff', 'grip': 2, 'drawn': True},
        {'kind': f'npc:{camp}-caster', 'rig': 'humanoid', 'worn': [f'{camp}_coat', 'boots_leather'],
         'mainHand': 'wand', 'grip': 2, 'drawn': True},
        {'kind': f'npc:{camp}-crew', 'rig': crews[camp]['id'], 'worn': [f'{camp}_helmet', f'{camp}_coat', 'boots_leather'],
         'mainHand': 'handaxe', 'drawn': True},
        # Who goes along with the pilot and guards them: a fighter's clothes, a mace and a shield.
        {'kind': f'npc:{camp}-escort', 'rig': 'humanoid', 'worn': [f'{camp}_coat', f'{camp}_helmet', 'boots_leather'],
         'mainHand': 'mace', 'offHand': 'shield', 'drawn': True},
        # Whom a second building made more of: knights in plate with a greatsword and
        # veterans with a battle axe, crossbowmen and scattergunners in a helmet.
        {'kind': f'npc:{camp}-knight', 'rig': 'humanoid', 'worn': ['plate', f'{camp}_helmet', 'boots_leather'],
         'mainHand': 'greatsword', 'grip': 2, 'drawn': True},
        {'kind': f'npc:{camp}-veteran', 'rig': 'humanoid', 'worn': [f'{camp}_coat', f'{camp}_helmet', 'boots_leather'],
         'mainHand': 'battleaxe', 'grip': 2, 'drawn': True},
        {'kind': f'npc:{camp}-crossbowman', 'rig': 'humanoid', 'worn': [f'{camp}_coat', f'{camp}_helmet', 'boots_leather', 'quiver_basic'],
         'mainHand': 'crossbow', 'grip': 2, 'drawn': True},
        {'kind': f'npc:{camp}-scattergunner', 'rig': 'humanoid', 'worn': [f'{camp}_coat', f'{camp}_helmet', 'boots_leather'],
         'mainHand': 'scattergun', 'grip': 2, 'drawn': True},
        # The town's own defenders: militia in cloth with a wooden club, guards
        # in a helmet with a sword and a shield.
        {'kind': f'npc:{camp}-militia', 'rig': defenders[camp,'militia']['id'], 'worn': [f'{camp}_coat', 'boots_leather'],
         'mainHand': 'club', 'drawn': True},
        {'kind': f'npc:{camp}-guard', 'rig': defenders[camp,'guard']['id'], 'worn': [f'{camp}_coat', f'{camp}_helmet', 'boots_leather'],
         'mainHand': 'sword', 'offHand': 'shield', 'drawn': True},
        # Who minds the town's trade and picks up what lies about: its coat, and bare hands.
        *({'kind': f'npc:{camp}-{role}', 'rig': rig, 'worn': [f'{camp}_coat', 'boots_leather']}
          for role, rig in (('shopkeeper', folk[camp]['id']), ('fence', 'humanoid'), ('custodian', workers[camp]['id']))),
        # Townfolk have clothing built into their base body, not lootable equipment.
        {'kind': f'npc:{camp}-folk', 'rig': folk[camp]['id'], 'worn': []},
    ]
kinds += npc_kinds

# What the weavers call up: a body of its own on a rig the set has, squat for
# Ember's cut and a person's height for Tide's, with bare hands.
called = {}
for camp in CAMP_PALETTES:
    base, prefix = (creature, 'creature_') if cut(camp) == 'ember' else (humanoid, '')
    art, parts = called_art({name: next(m for m in models if m.id == prefix + name) for name in BODY_MODELS.values()}, camp, prefix, Model)
    models.extend(map(finish, art))
    called[camp] = {**base, 'id': f'{camp}_called', 'states': humanoid['states'],
                    'parts': [{**p, 'model': parts.get(p['model'], p['model'])} for p in base['parts']]}
    kinds.append({'kind': f'npc:{camp}-called', 'rig': called[camp]['id']})

# Whom the menders raise where somebody fell: gaunt, a person's height, with bare hands.
raised = {}
for camp in CAMP_PALETTES:
    art, parts = raised_art({name: next(m for m in models if m.id == name) for name in BODY_MODELS.values()}, camp, '', Model)
    models.extend(map(finish, art))
    raised[camp] = {**humanoid, 'id': f'{camp}_raised',
                    'parts': [{**p, 'model': parts.get(p['model'], p['model'])} for p in humanoid['parts']]}
    kinds.append({'kind': f'npc:{camp}-raised', 'rig': raised[camp]['id']})

# Those who go over a wall sooner than round it: hooded, in the town's coat, a knife in each hand.
rogues = {}
for camp in CAMP_PALETTES:
    art, parts = rogue_art({m.id: m for m in models}, camp, Model)
    models.extend(map(finish, art))
    rogues[camp] = rogue_rig(humanoid, camp, parts)
    kinds.append({'kind': f'npc:{camp}-rogue', 'rig': rogues[camp]['id'], 'worn': [f'{camp}_coat', 'boots_leather'],
                  'mainHand': 'knife', 'offHand': 'knife', 'drawn': True})

# The masters of the towns' jobs (server/world.json: units with `master`): the body
# of whom they were, in the first set they are given.
grips = {i['id']: i.get('grip', 1) for i in items}
for town in json.loads((Path(__file__).resolve().parents[2] / 'server/world.json').read_text())['towns']['towns']:
    for unit in town['units']:
        if 'master' not in unit:
            continue
        kit, was = dict(unit['kit'][0]), next(k for k in kinds if k['kind'] == 'npc:' + unit['master'])
        main, off = kit.pop('kit0.mainHand'), kit.pop('kit0.offHand', None)
        kinds.append({'kind': 'npc:' + unit['creature'], 'rig': was['rig'], 'worn': list(kit.values()), 'mainHand': main,
                      **({'offHand': off} if off else {}), **({'grip': 2} if grips[main] == 2 else {}), 'drawn': True})

# What they ride, with nobody up (ridables.py). A town's rider on its own beast is
# the pair's rig from above; on foot, off it, a person of the town's.
steeds = {}
for camp in CAMP_PALETTES:
    art, parts = rider_art(camp, Model, ridden=False)
    models.extend(map(finish, art))
    steeds[camp] = steed_rig(camp, humanoid, v, parts, character_rig, riders_models[camp])
    kinds.append({'kind': f'ridable:{camp}-steed', 'rig': steeds[camp]['id']})
    pair = next(k for k in kinds if k['kind'] == f'npc:{camp}-rider')
    kinds.append({**pair, 'kind': f'npc:{camp}-rider+{camp}-steed'})
    pair['rig'] = workers[camp]['id']
models.extend(map(finish, catapult_art(Model)))
catapult = catapult_rig(v, bone, part)
kinds.append({'kind': 'ridable:catapult', 'rig': catapult['id']})

SET = {'format': 1, 'voxel': V, 'models': [m.data() for m in models], 'rigs': [humanoid, creature, viewmodel, *workers.values(), *folk.values(), *riders.values(), *crews.values(), *defenders.values(), *called.values(), *raised.values(), *rogues.values(), *steeds.values(), catapult],
       'clips': clips, 'items': items, 'kinds': kinds}


def main():
    out = Path(__file__).resolve().parents[2] / 'Assets/Resources/PrototypeNightCharacters.json'
    text = json.dumps(SET, indent=1) + '\n'
    if '--check' in sys.argv:
        if not out.exists() or out.read_text() != text:
            sys.exit(f'{out} is stale: run python3 tools/characters/build.py')
        print('PASS character set is up to date')
        return
    out.write_text(text)
    print(f'wrote {out} ({len(models)} models, {len(clips)} clips)')


if __name__ == '__main__':
    main()
