"""Civilian militia and plated town guards on the unchanged humanoid rig.

The faction coat remains a real wearable item (and still replaces the torso
and sleeves). The role's unarmoured head, gloves and trousers distinguish its
silhouette without inventing inventory or changing skeletal joint positions.
"""
from copy import deepcopy

from looks import cut, dyes

DYE = {
    'ember': dict.fromkeys(('militia', 'guard'), {'p': '#674337', 'P': '#3a2d2e', 'l': '#97714b', 'L': '#45322e', 'g': '#d5a35f', 'G': '#9a7243', 't': '#ad4d36', 'T': '#6a3028', 'H': '#c59864', 'J': '#735043'}),
    'tide': dict.fromkeys(('militia', 'guard'), {'p': '#405863', 'P': '#263d47', 'l': '#88816a', 'L': '#354345', 'g': '#b8c4b5', 'G': '#7c989b', 't': '#438597', 'T': '#254d63', 'H': '#ccbc8e', 'J': '#587170'}),
    **{name: {'militia': militia, 'guard': dyes('GUARD')[name]} for name, militia in dyes('MILITIA').items()},
}


def defender_art(assets, faction, role, Model):
    guard = role == 'guard'
    ember = cut(faction) == 'ember'
    prefix = faction + '_' + role
    palette = {'i': '#87929c', 'I': '#4e5866', 'm': '#b0bdc0', **DYE[faction][role]}
    result, replacements = [], {}
    def copy_slot(slot, name, pad=0, extra_y=0, extra_z=0):
        old = assets[name]
        m = Model(prefix+'_'+name,old.w+pad*2,old.h+extra_y,old.d+pad*2+extra_z,
                  [old.pivot[0]+pad,old.pivot[1],old.pivot[2]+pad])
        m.dye = {**old.dye, **palette}
        for y, layer in enumerate(old.grid):
            for z, row in enumerate(layer):
                m.grid[y][z+pad][pad:pad+old.w] = row[:]
        result.append(m); replacements[slot] = m.id
        return m

    head = copy_slot('head','head',pad=1,extra_y=2)
    # Guards leave their true helmet alone. Under it, a close cloth liner and
    # chin wrap provide a sensible unequipped look instead of a second helmet.
    if guard:
        head.fill('T',1,7,5,6,1,7).fill('T',2,6,7,7,2,6)
        head.fill('L',1,1,1,5,1,7).fill('L',7,7,1,5,1,7)
        head.fill('T',2,6,0,0,7,7)
    elif ember:
        # Ember irregular leather hood with a swept cloth knot and neck flap.
        head.fill('L',1,7,4,6,1,2).fill('T',1,7,5,6,2,7)
        head.fill('t',2,6,7,7,2,6).fill('T',3,5,8,8,2,5)
        head.fill('H',1,7,5,5,7,7).fill('L',1,1,3,5,6,7)
        head.fill('T',1,2,2,5,0,0).fill('t',1,1,3,4,0,0)
        head.fill('L',2,6,0,0,7,7)
    else:
        # Tide's soft seafarer wrap is lower and silhouette-heavy to one side.
        head.fill('T',1,7,5,6,1,7).fill('t',1,7,6,6,1,7)
        head.fill('t',2,6,7,7,1,6).fill('H',2,6,5,5,7,7)
        head.fill('T',7,7,3,6,1,6).fill('t',7,8,4,5,0,2)
        head.fill('L',1,2,2,4,1,2).fill('T',2,6,0,0,7,7)

    for side in ('l','r'):
        thigh = copy_slot('leg.upper.'+side,'thigh_'+side,extra_z=1)
        shin = copy_slot('leg.lower.'+side,'shin_'+side,extra_z=2 if guard else 1)
        hand = copy_slot('hand.'+side,'hand_'+side)
        if guard:
            # Riveted thigh plates, layered knee cops and an articulated greave
            # with their faction's trim; more silhouette than a plain tint.
            thigh.fill('I',0,3,2,4,4,4).fill('i',1,2,2,5,4,4)
            thigh.fill('G',0,3,4,4,3,3).fill('g',1,2,4,4,4,4)
            shin.fill('I',0,3,1,4,4,4).fill('i',1,2,0,5,4,4)
            shin.fill('I',0,3,3,4,5,5).fill('m',1,2,4,4,5,5)
            shin.fill('G',0,3,1,1,3,3).fill('m',1,1,1,3,4,4)
            hand.fill('L',0,2,1,2,0,2).fill('i',0,2,2,2,0,1)
        else:
            # Soft quilted wraps, stitched knee patches, asymmetrical pocket.
            thigh.fill('T',0,3,4,5,3,3).fill('l',0,3,3,3,3,3)
            if (side=='l') == ember:
                thigh.fill('L',0,2,1,3,4,4).fill('l',1,2,2,3,4,4).fill('H',1,1,3,3,4,4)
            shin.fill('L',0,3,1,1,0,3).fill('l',0,3,3,3,0,3)
            shin.fill('J',0,3,4,4,3,3).fill('H',1,2,3,4,4,4)
            shin.fill('L',0,0,2,4,3,3)
            hand.fill('L',0,2,2,2,0,2).fill('l',0,2,1,1,0,0)
    return result, replacements

def defender_rig(humanoid, faction, role, parts):
    rig = deepcopy(humanoid)
    rig['id'] = faction+'_'+role
    for part in rig['parts']:
        if part['name'] in parts:
            part['model'] = parts[part['name']]
    return rig
