"""Civilian clothing, not gear: a town's untrained people wear these soft parts.

All offsets are relative to their original humanoid pivots; real equipment
still overrides the same slots. Ember wears an aproned market tunic and
close linen coif; Tide wears a broad rain mantle and a folded shoulder hood.
"""
from copy import deepcopy

from looks import cut, dyes

COLORS = {
    'ember': {'t':'#b77b4f','T':'#794638','4':'#d4a772','5':'#59362d',
              'l':'#a3603d','L':'#56392c','g':'#e4b16b','H':'#d7b48a',
              'p':'#6e6652','P':'#49473e','J':'#8d765d','Y':'#9b8d70',
              'b':'#79503a','B':'#382e2c','6':'#c17c4e','f':'#98704b','F':'#4d3d31'},
    'tide': {'t':'#648887','T':'#345d64','4':'#a4bfaf','5':'#29464d',
             'l':'#9c9473','L':'#55574a','g':'#d8c9a1','H':'#c4b891',
             'p':'#51696b','P':'#33474b','J':'#82988b','Y':'#78908f',
             'b':'#6b6351','B':'#353e3e','6':'#a9a17f','f':'#a29977','F':'#535347'},
    **dyes('FOLK'),
}

def folk_art(assets, camp, Model):
    result, parts = [], {}
    ember = cut(camp) == 'ember'
    def copy(slot, name, left=0, back=0, extra_y=0, right=0, front=0):
        old = assets[name]
        m = Model(f'{camp}_folk_{name}', old.w+left+right, old.h+extra_y,
                  old.d+back+front, [old.pivot[0]+left,old.pivot[1],old.pivot[2]+back])
        m.dye = {**old.dye, **COLORS[camp]}
        for y, layer in enumerate(old.grid):
            for z, row in enumerate(layer):
                m.grid[y][z+back][left:left+old.w] = row[:]
        result.append(m)
        parts[slot] = m.id
        return m

    head = copy('head','head',left=1,right=1,back=1,front=1,extra_y=2)
    if ember:
        # A close flax coif, asymmetric cloth fold and tied knot.
        head.fill('H',2,6,5,6,1,6).fill('t',2,6,7,7,2,5)
        head.fill('H',3,5,8,8,2,4).fill('4',2,6,6,6,7,7)
        head.fill('T',1,2,3,5,1,2).fill('t',1,1,3,4,0,1)
        head.fill('L',2,6,0,0,7,7).fill('l',3,5,1,1,7,7)
    else:
        # The hood shades the face but leaves the eyes and nose visible.
        head.fill('T',1,7,4,6,1,2).fill('t',1,7,5,6,2,6)
        head.fill('T',2,6,7,7,1,5).fill('4',2,6,6,6,7,7)
        head.fill('T',1,1,1,5,2,6).fill('T',7,7,1,5,2,6)
        head.fill('t',7,8,3,5,0,2).fill('4',7,7,4,5,0,0)

    torso = copy('torso','torso',back=1,front=2)
    if ember:
        # Apron over a light tunic; pockets sit proud of the fabric.
        torso.fill('H',1,7,2,6,5,5).fill('4',1,7,6,6,6,6)
        torso.fill('T',0,8,1,1,2,5)
        torso.fill('l',1,3,2,3,6,6).fill('6',1,3,3,3,7,7)
        torso.fill('l',5,7,2,3,6,6).fill('g',6,6,3,3,7,7)
        torso.fill('L',2,2,6,8,5,5).fill('L',6,6,6,8,5,5)
        torso.fill('T',1,7,2,2,0,0).fill('l',3,5,1,2,0,0)
    else:
        # Heavy rain cape: stepped yoke wraps into the back, front clasp
        # and diagonal lower fold. No hard breastplate or metal rivets.
        for y,x0,x1 in ((4,3,5),(5,2,6),(6,1,7),(7,0,8),(8,1,7)):
            torso.fill('T' if y%2 else 't',x0,x1,y,y,0,0)
            if y>=6: torso.fill('t',x0,x1,y,y,6,6)
        torso.fill('4',1,7,7,7,6,6).fill('g',4,4,6,7,7,7)
        for x,y in ((2,5),(3,4),(4,3),(5,2)):
            torso.fill('4',x,x,y,y,5,5)
        torso.fill('L',1,7,1,1,1,5).fill('g',4,4,1,1,6,6)

    for side in ('l','r'):
        arm = copy('arm.upper.'+side,'upper_arm_'+side)
        fore = copy('arm.lower.'+side,'forearm_'+side)
        thigh = copy('leg.upper.'+side,'thigh_'+side)
        shin = copy('leg.lower.'+side,'shin_'+side)
        foot = copy('foot.'+side,'boot_leather_'+side)
        # Rolled linen sleeves or a dark stitched waterproof cuff.
        arm.fill('H' if ember else 'T',0,2,0,1,0,2)
        fore.fill('4' if ember else 'T',0,2,2,3,0,2)
        fore.fill('l',0,2,1,1,0,2)
        if ember:
            thigh.fill('H',1,2,2,3,3,3).fill('J',1,1,2,3,3,3)
            shin.fill('l',0,3,1,1,0,3).fill('H',1,2,1,2,3,3)
        else:
            thigh.fill('T',0,3,4,5,0,3)
            shin.fill('H',0,3,2,2,0,3).fill('4',0,3,4,4,0,3)
        foot.fill('l',0,3,2,2,1,3).fill('g',1,2,2,2,3,3)
    return result, parts

def folk_rig(humanoid, camp, parts):
    rig = deepcopy(humanoid)
    rig['id'] = f'{camp}_folk'
    for p in rig['parts']:
        if p['name'] in parts:
            p['model'] = parts[p['name']]
    return rig
