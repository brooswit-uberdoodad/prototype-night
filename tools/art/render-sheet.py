"""Offline asset proof, not a Unity screenshot. Render current voxel meshes to a contact sheet."""
import argparse
import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

parser=argparse.ArgumentParser()
parser.add_argument('out',type=Path)
parser.add_argument('--old',type=Path)
opt=parser.parse_args()
ROOT=Path(__file__).resolve().parents[2]
RES=ROOT/'Assets/Resources'
PACK=json.loads((RES/'PrototypeNightCharacters.json').read_text())
PROPS=json.loads((RES/'PrototypeNightPropArt.json').read_text())['props']
FONT='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
BOLD='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
image=Image.new('RGB',(1440,2079),'#161923')
draw=ImageDraw.Draw(image)

def font(n,b=False): return ImageFont.truetype(BOLD if b else FONT,n)
def label(x,y,text,n,ink='#e9e4d4',b=False): draw.text((x,y),text,fill=ink,font=font(n,b))

def color(hexcode):
    h=hexcode.lstrip('#')
    return tuple(int(h[i:i+2],16) for i in (0,2,4))

def voxels(m):
    pal={s[0]:color(s[2:]) for s in m['palette']}
    return {(x,y,z):pal[t] for y,l in enumerate(m['layers']) for z,row in enumerate(l.split('/'))
            for x,t in enumerate(row) if t in pal}

def faces_box(x,y,z,w,h,d,rgb,show=(True,True,True)):
    # Visible faces toward the positive x, y, and z camera.
    X=x+w; Y=y+h; Z=z+d
    shades=(.75,1,.89)
    faces=(
        [(X,y,z),(X,Y,z),(X,Y,Z),(X,y,Z)],
        [(x,Y,z),(x,Y,Z),(X,Y,Z),(X,Y,z)],
        [(x,y,Z),(X,y,Z),(X,Y,Z),(x,Y,Z)],
    )
    return [(poly,tuple(round(c*shade) for c in rgb)) for poly,shade,use in zip(faces,shades,show) if use]

def model_faces(m, translate=(0,0,0), pivot=False):
    src=voxels(m); px,py,pz=m['pivot'] if pivot else (0,0,0)
    dx,dy,dz=translate
    out=[]
    for (x,y,z),rgb in src.items():
        show=tuple(p not in src for p in ((x+1,y,z),(x,y+1,z),(x,y,z+1)))
        out+=faces_box(x-px+dx,y-py+dy,z-pz+dz,1,1,1,rgb,show)
    return out

def models(data): return {m['id']:m for m in data['models']}
def rig(data, name, use_helmet=False):
    r=next(a for a in data['rigs'] if a['id']==name)
    ix=models(data); world={}; fs=[]
    for b in r['bones']:
        parent=world.get(b['parent'],(0,0,0))
        world[b['name']]=tuple(v+w*16 for v,w in zip(parent,b['pivot']))
    for p in r['parts']:
        if not p['model']: continue
        key='helm_expedition' if use_helmet and p['name']=='head' else p['model']
        if key.startswith('creature_foot') and 'boot_iron_'+key[-1] in ix:
            key='boot_iron_'+key[-1]
        fs+=model_faces(ix[key],world[p['bone']],pivot=True)
    return fs

def profile_view(m):
    # Held weapons are laid out along local z; present the broad side.
    src={(z,y,-x):rgb for (x,y,z),rgb in voxels(m).items()}
    out=[]
    for (x,y,z),rgb in src.items():
        show=tuple(p not in src for p in ((x+1,y,z),(x,y+1,z),(x,y,z+1)))
        out+=faces_box(x,y,z,1,1,1,rgb,show)
    return out

def prop_faces(p):
    out=[]
    for b in p['boxes']:
        w,d=b['width'],b['depth']; c=b['rgb']
        out+=faces_box(b['x']-w/2,b['base'],b['z']-d/2,w,b['height'],d,(c>>16,(c>>8)&255,c&255))
    return out

def project(p):
    x,y,z=p
    return (.87*x-.50*z, -.87*y+.25*x+.43*z)

def render(face_data,bounds):
    lx,ly,w,h=bounds
    if not face_data: return
    draw.ellipse((lx+w*.19,ly+h*.84,lx+w*.81,ly+h*.98),fill='#171c28')
    ps=[project(v) for f,c in face_data for v in f]
    minx,maxx=min(a[0] for a in ps),max(a[0] for a in ps)
    miny,maxy=min(a[1] for a in ps),max(a[1] for a in ps)
    zoom=min(w*.90/max(maxx-minx,.01),h*.89/max(maxy-miny,.01))
    ox=lx+w/2-(minx+maxx)/2*zoom; oy=ly+h/2-(miny+maxy)/2*zoom
    near=lambda f: sum(x*.49+y*.46+z*.75 for x,y,z in f[0])/len(f[0])
    for quad, rgb in sorted(face_data,key=near):
        draw.polygon([(round(x*zoom+ox),round(y*zoom+oy)) for x,y in map(project,quad)],fill=rgb)

def card(x,y,w,h,name,faces,sub=None):
    draw.rounded_rectangle((x,y,x+w,y+h),15,fill='#222938',outline='#313b4b',width=2)
    label(x+17,y+13,name,18,b=True)
    if sub: label(x+17,y+38,sub,13,'#a1b6b1')
    render(faces,(x+10,y+56,w-20,h-67))

label(42,36,'PROTOTYPE NIGHT',21,'#c3a274',True)
label(40,67,'Dusk Expedition',63,'#f3ead1',True)
label(43,144,'Voxel art pass  /  rigged characters, equipment and generated landmarks',22,'#a1b6b1')
label(43,188,'01   •   RIGS & GEAR',18,'#c3a274',True)
xs=(42,389,736,1083)
if opt.old:
    data=json.loads(opt.old.read_text())
    card(xs[0],224,313,390,'Before','' if not data else rig(data,'humanoid'),'Original adventurer')
else:
    card(xs[0],224,313,390,'Adventurer',rig(PACK,'humanoid'),'Quilted coat / leather wraps')
card(xs[1],224,313,390,'Expedition scout',rig(PACK,'humanoid'),'Teal quilt, bronze hardware')
card(xs[2],224,313,390,'Scout in field helmet',rig(PACK,'humanoid',True),'Uses the existing Head slot')
card(xs[3],224,313,390,'Mossback',rig(PACK,'creature'),'Amber eyes, worn tusks')
gear=[('sword','Field sword'),('greatsword','Greatsword'),('katana','Katana'),('knife','Knife'),('handaxe','Hand axe'),('battleaxe','Battle axe'),('mace','Flanged mace'),('shield','Trail shield'),('bow','Bow'),('longbow','Longbow'),('quiver','Quiver'),('shot_arrow','Arrow')]
ix=models(PACK)
for i,(k,n) in enumerate(gear):
    x=42+i%6*231; y=636+i//6*194
    card(x,y,203,177,n,model_faces(ix[k]) if k in ("shield","shot_arrow","quiver") else profile_view(ix[k]))
label(43,1038,'02   •   WORLD PIECES',18,'#c3a274',True)
for i,p in enumerate(PROPS):
    x=42+i%4*347; y=1076+i//4*189
    card(x,y,313,175,p['name'].capitalize(),prop_faces(p))
label(42,2041,'Rendered directly from game voxel and prop data. Offline asset proof, not a gameplay screenshot.',15,'#a1b6b1')
image.save(opt.out)
