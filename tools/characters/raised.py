"""Raised humanoids: a charred revenant and a salt-encrusted drowned shade.
The existing sculpted body parts share the humanoid animation rig. Art only.
"""
from looks import cut, dyes

DYE = {
    'ember': {'C':'#211e23', 'c':'#585052', 'k':'#b9aa95', 'K':'#dfcbb4',
              'r':'#ffbb62', 'e':'#83332d', 'm':'#897365', 'M':'#372f33',
              'p':'#46343a', 'P':'#261f28', 'l':'#845c49', 'h':'#30272a'},
    'tide': {'C':'#263f46', 'c':'#608b87', 'k':'#b2c6b8', 'K':'#e4e8d2',
             'r':'#d7ffd8', 'e':'#2e605c', 'm':'#83b2ac', 'M':'#405c62',
             'p':'#37585b', 'P':'#213b42', 'l':'#81945f', 'h':'#527455'}
}
# Model.data looks up the base palette eagerly, including overridden symbols.
for dye in DYE.values():
    dye['u'] = dye.pop('K')
DYE.update(dyes('RAISED'))


def skull(m, fire):
    # Taper the jaw, hollow the temples and carve the face, instead of
    # a filled cube with printed eyes. Front is +z, top is +y.
    for y in range(7):
        for z in range(7):
            for x in range(7):
                dx = abs(x-3); dz = abs(z-3)
                if y <= 1 and (dx > 2 or z < 2): continue
                if y >= 5 and dx+dz > (4 if fire else 5): continue
                if dx==3 and dz==3: continue
                if y==6 and ((fire and x<2 and z>3) or (not fire and x>4 and z<2)): continue
                colour='c'
                if z>=5: colour='k' if (x+y)%4 else 'm'
                if z<2 or (fire and (x+y+z)%7==0): colour='M'
                if not fire and (x<=1 or z<=1) and y>=3: colour='h' if (y+z)%2 else 'l'
                m.grid[y][z][x]=colour
    for x in (1,5):
        m.fill('C',x,x+1,3,4,5,6)
        m.fill('r',x,x,3,3,5,6)
        m.fill('u',x,x,5,5,5,6)
    m.fill('C',3,3,2,3,6,6)
    m.fill('C',2,4,1,1,6,6)
    m.fill('u',2,4,0,0,5,5)
    if fire:
        # Two recessed ember lines and an ash fracture; uneven broken crown.
        m.fill('e',3,3,5,6,4,4).fill('r',3,3,5,5,4,4)
        m.fill('C',0,0,4,5,3,4);m.fill('.',1,1,6,6,4,6)
        m.fill('m',6,6,3,5,2,3)
    else:
        # Mineral crest and an asymmetric strand of weed over the temple.
        m.fill('u',0,1,5,6,2,3).fill('m',0,0,4,5,3,4)
        m.fill('l',0,0,2,4,4,4).fill('h',1,1,2,2,4,4)
        m.fill('u',2,3,6,6,1,2)


def ribs(m, fire):
    # A narrow spine, distinct pelvis, tapered chest, visible rib gaps.
    m.fill('M',3,5,0,8,1,2)
    m.fill('C',2,6,0,1,1,3)
    m.fill('c',2,6,7,8,1,3)
    for y in (2,4,6):
        lo=2 if y==2 else 1
        m.fill('k',lo,8-lo,y,y,3,3).fill('M',lo,lo,y,y,2,2).fill('M',8-lo,8-lo,y,y,2,2)
        m.fill('m',3,5,y,y,4,4)
    m.fill('k',4,4,2,7,4,4)
    if fire:
        # Broken basalt shoulder armour, asymmetric scorched plates.
        m.fill('C',0,2,6,7,1,3).fill('c',0,1,8,8,2,3)
        m.fill('C',6,8,7,7,1,2).fill('M',7,8,6,6,2,2)
        m.fill('e',4,4,3,4,3,3).fill('r',4,4,4,4,4,4)
        m.fill('p',1,2,0,2,2,3).fill('l',2,3,1,1,4,4)
        m.fill('.',1,1,4,4,3,3)
    else:
        # Uneven salt crust on one shoulder and a torn diagonal sea-worn sash.
        m.fill('u',0,2,6,7,2,3).fill('k',0,1,8,8,2,2)
        m.fill('m',0,1,5,5,2,2).fill('h',7,8,6,8,1,3)
        for y in range(1,8):
            x=2+y//2
            m.fill('p',x,x+1,y,y,3,4)
            if y in (2,5,7):m.fill('l',x,x,y,y,4,4)
        m.fill('P',2,6,0,1,3,3).fill('k',6,6,2,2,3,4)


def limb(m, name, fire):
    w,h,d=m.w,m.h,m.d
    left=name.endswith('_l')
    if 'foot' in name:
        # Worn heel and exposed toe bones, not a boot-shaped solid block.
        m.fill('M',1,w-2,0,h-1,0,2).fill('c',0,w-1,0,0,1,d-2)
        for x in range(w):
            end=d-1 if (x>0 if fire else x<w-1) else d-2
            m.fill('k',x,x,0,0,3,end)
        m.fill('p' if fire else 'l',0,w-1,1,1,2,2)
        return
    if 'hand' in name:
        m.fill('c',1,1,0,h-1,1,2)
        m.fill('k',0,w-1,0,1,2,2)
        m.fill('u',0,0,0,0,1,1).fill('k',2,2,0,0,1,1)
        return
    # Jagged joints and paired narrow forearm/shin bones. Keep connection
    # around each pivot, but carve empty corners along the shaft.
    for y in range(h):
        for z in range(d):
            for x in range(w):
                ex=abs(x-(w-1)/2); ez=abs(z-(d-1)/2)
                joint=y in (0,h-1)
                if joint:
                    if ex+ez>(w+d)/4: continue
                elif ex+ez>1.5 or ('forearm' in name or 'shin' in name) and z==0:continue
                colour='k' if z>=d//2 else 'M'
                if fire and (x+2*y+z+int(left))%7==0:colour='e'
                if not fire and (x+y+z)%5==0:colour='m'
                m.grid[y][z][x]=colour
    side=0 if left else w-1
    if fire:
        m.fill('C',side,side,h-2,h-1,1,d-2)
        if 'upper_arm' in name:m.fill('c',side,side,h-3,h-2,1,1)
        if 'thigh' in name:m.fill('p',side,side,h-3,h-1,1,d-1)
    else:
        m.fill('l',side,side,h-2,h-1,1,d-1)
        if 'upper_arm' in name or 'thigh' in name:m.fill('h',side,side,h-3,h-2,1,1)
        if 'shin' in name:m.fill('p',0,w-1,h-3,h-3,1,1)


def raised_art(assets, faction, prefix, Model):
    made, parts = [], {}
    fire=cut(faction)=='ember'
    for name, old in assets.items():
        m=Model(f'{faction}_raised_{name}',old.w,old.h,old.d,old.pivot[:])
        m.dye=dict(DYE[faction])
        if name=='head':skull(m,fire)
        elif name=='torso':ribs(m,fire)
        else:limb(m,name,fire)
        made.append(m);parts[prefix+name]=m.id
    return made,parts
