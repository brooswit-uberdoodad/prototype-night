"""Town civilian silhouettes: same humanoid joints, authored work clothes.

The head pieces are part of the unarmoured look. A real equipped helmet still
replaces the head model. The original coat and boots remain actual items.
"""
from copy import deepcopy

def worker_art(assets, faction, Model):
    source = assets['head']
    # Padding keeps the original face and each original bone attachment exactly
    # where they were. Tide's rain hat has a broad brim; Ember's cap sits high.
    pad = 1
    head = Model(f'{faction}_worker_head', 9, 9, 9,
                 [source.pivot[0]+pad, source.pivot[1], source.pivot[2]+pad])
    head.dye = dict(source.dye)
    head.dye.update({'T':'#6e2925' if faction=='ember' else '#405b62',
                     't':'#ad5440' if faction=='ember' else '#9f8452',
                     '4':'#d38753' if faction=='ember' else '#d6b77d',
                     '5':'#49302d' if faction=='ember' else '#5d6249',
                     '6':'#8d4a32' if faction=='ember' else '#c39b68'})
    for y, layer in enumerate(source.grid):
        for z, row in enumerate(layer):
            head.grid[y][z+pad][pad:pad+source.w] = row[:]
    if faction == 'ember':
        # A layered fabric coif, wrapped band and a tied tail behind the ear.
        head.fill('T',1,7,5,6,1,7).fill('t',2,6,7,7,2,6)
        head.fill('t',3,5,8,8,2,5)
        head.fill('4',1,7,6,6,7,7).fill('5',1,1,5,5,2,7)
        head.fill('T',1,2,3,5,0,1).fill('4',2,2,4,4,0,0)
        head.fill('6',2,6,1,1,7,7).fill('T',3,5,0,0,6,7)
    else:
        # Rain hat: stepped straw brim and peaked crown, a dark tied hatband.
        head.fill('5',1,7,5,5,0,8).fill('5',0,8,5,5,1,7)
        head.fill('4',1,7,6,6,1,7).fill('t',2,6,7,7,2,6)
        head.fill('5',2,6,7,7,6,6).fill('4',3,5,8,8,3,5)
        head.fill('T',6,7,3,5,1,1).fill('T',7,7,2,3,1,2)
        head.fill('S',3,5,1,1,7,7)
    replacements={'head':head.id}
    built=[head]
    for side in ('l','r'):
        for part, name in (('upper',f'thigh_{side}'),('lower',f'shin_{side}')):
            old=assets[name]
            m=Model(f'{faction}_worker_{name}', old.w,old.h,old.d,old.pivot[:])
            m.grid=deepcopy(old.grid)
            m.dye=dict(old.dye)
            if faction=='ember':
                m.dye.update({'p':'#765039','P':'#513b30','H':'#ad8254','J':'#654a3c','4':'#c39a6d','Y':'#8d6648'})
                # Two-tone knee patch with the stitch visible in front.
                if part=='lower':
                    m.fill('H',1,2,3,4,3,3).fill('4',1,1,3,4,3,3)
                else:
                    x=0 if side=='l' else 3
                    m.fill('J',x,x,3,4,2,3)
            else:
                m.dye.update({'p':'#4d6763','P':'#2e4a4e','H':'#87928b','J':'#46605d','4':'#b4a57c','Y':'#63807d'})
                # Crossed canvas gaiters: broad pale bindings over dark trousers.
                if part=='lower':
                    m.fill('H',0,3,1,1,0,3).fill('4',0,3,3,3,0,3)
                    m.fill('J',1,1,2,2,3,3)
            replacements[f'leg.{part}.{side}']=m.id
            built.append(m)
    return built,replacements

def worker_rig(humanoid, faction, parts):
    rig=deepcopy(humanoid)
    rig['id']=f'{faction}_worker'
    for part in rig['parts']:
        if part['name'] in parts:
            part['model']=parts[part['name']]
    return rig
