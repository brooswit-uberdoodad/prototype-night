"""Plain working shapes for the workshops of issue #157, in 1/64-cell units like
build-furnishings.py: a loom, a tailoring bench, bolts of cloth, a practice
dummy, a bow and crossbow stand, a powder keg, and the flax fiber comes from.
Placeholders for the art pass: a new shape may take the place of any of them, as
long as its id stays. Writes only these objects; --check verifies the catalog."""
import json, re, sys
from pathlib import Path
p=Path(__file__).resolve().parents[2]/'Assets/Resources/PrototypeNightTiles.json'
P=dict(oak=0x9c6943, pale=0xc99761, dark=0x51392c, iron=0x48505a, brass=0xbda064, steel=0x8799ac, linen=0xd8c6a2, cream=0xf4e1b9, straw=0xd6b46e, moss=0x586a4a, leaf=0x6f8f52, bloom=0x7f9ad6)
D={}
def model(i):
    o=[]; D[i]=o
    def b(x0,x1,y0,y1,z0,z1,c):
        assert -32<=x0<x1<=32 and -32<=z0<z1<=32 and y0<y1<=64 and (y0>=0 or i==764)
        o.append(dict(width=(x1-x0)/64,depth=(z1-z0)/64,base=y0/64,height=(y1-y0)/64,x=(x0+x1)/128,z=(z0+z1)/128,rgb=P[c]))
    return b
# Loom: two uprights on feet, the beams between them, the threads down the back and the cloth on the front beam.
b=model(790)
for x in (-32,25): b(x,x+7,0,6,-30,30,'dark'); b(x+1,x+6,6,64,14,22,'oak'); b(x+1,x+6,24,30,-28,14,'oak')
b(-26,26,52,59,15,21,'pale'); b(-26,26,22,32,-29,-19,'pale'); b(-26,26,8,13,14,20,'dark')
for x in range(-22,22,6): b(x,x+3,13,52,17,19,'cream')
b(-22,22,31,33,-19,17,'linen'); b(-23,23,20,34,-30,-18,'linen'); b(-24,24,38,42,8,12,'brass')
# Tailoring bench: a wide top with cloth, shears and a stand of thread.
b=model(791); b(-31,31,44,50,-31,31,'pale'); b(-26,26,14,18,-24,24,'oak')
for x in (-29,23):
    for z in (-29,23): b(x,x+6,0,44,z,z+6,'dark')
b(-26,4,50,53,-24,10,'linen'); b(-20,-2,53,56,-18,4,'cream'); b(10,13,50,52,-22,-4,'steel'); b(15,18,50,52,-22,-4,'steel'); b(9,19,50,52,-4,2,'iron')
for x in (8,18): b(x,x+6,50,64,12,18,'dark'); b(x-1,x+7,52,60,11,19,'bloom' if x==8 else 'straw')
# Bolts of cloth on two shelves.
b=model(792)
for x in (-32,27): b(x,x+5,0,64,-28,28,'dark')
for y in (0,30,59): b(-27,27,y,y+5,-29,29,'oak')
for j,y in enumerate((5,35)):
    for k,x in enumerate((-25,-8,9)): b(x,x+15,y,y+14,-30,30,('linen','cream','bloom')[(j+k)%3]); b(x+5,x+10,y+5,y+9,-31,31,'dark')
# Practice dummy: a post on a cross foot, a straw body in rope, and arms to strike at.
b=model(793); b(-28,28,0,6,-5,5,'dark'); b(-5,5,0,6,-28,28,'dark'); b(-4,4,6,64,-4,4,'oak')
b(-13,13,18,46,-10,10,'straw'); b(-14,14,24,27,-11,11,'dark'); b(-14,14,37,40,-11,11,'dark'); b(-32,32,41,45,-3,3,'oak'); b(-8,8,49,61,-8,8,'linen')
# Stand with a bow and two crossbows on it.
b=model(794); b(-31,31,0,6,-28,28,'dark'); b(-30,-24,6,64,-5,5,'oak'); b(24,30,6,64,-5,5,'oak'); b(-24,24,50,56,-4,4,'pale'); b(-24,24,18,23,-4,4,'pale')
for z in (-11,8): b(-2,2,12,54,z,z+3,'dark'); b(-17,17,46,49,z+1,z+4,'iron'); b(-20,-14,41,46,z+1,z+4,'iron'); b(14,20,41,46,z+1,z+4,'iron'); b(-3,3,24,27,z-1,z+4,'brass')
# Powder keg: a small banded cask on its end on a tray, with a scoop.
b=model(795); b(-30,30,0,5,-30,30,'dark')
for x0,x1,z0,z1 in [(-18,18,-24,24),(-24,24,-18,18)]: b(x0,x1,5,56,z0,z1,'oak')
for y in (12,42): b(-19,19,y,y+5,-26,26,'brass'); b(-26,26,y,y+5,-19,19,'brass')
b(-16,16,56,59,-16,16,'pale'); b(-6,6,59,64,-6,6,'iron')
# Flax: a bed of stalks in flower on the open ground, dug in like the berry bush.
b=model(764); b(-32,32,-64,6,-32,32,'moss')
for i,(x,z) in enumerate([(-24,-22),(-8,-26),(10,-20),(22,-6),(-20,-4),(0,-4),(-26,14),(-6,14),(12,12),(24,22),(4,26),(-14,28)]):
    h=38+(i*7)%16; b(x-3,x+3,6,h,z-3,z+3,'leaf'); b(x-5,x+5,h,h+5,z-4,z+4,'bloom' if i%3 else 'straw')
HEIGHT={764:.8}
def limits(a): return [[a['x']-a['width']/2,a['x']+a['width']/2],[a['base'],a['base']+a['height']],[a['z']-a['depth']/2,a['z']+a['depth']/2]]
for i,boxes in D.items():
    for n,a in enumerate(boxes):
        for m,c in enumerate(boxes[:n]):
            if a['rgb']==c['rgb']: continue
            A,B=limits(a),limits(c)
            for k in range(3):
                for s in range(2):
                    if abs(A[k][s]-B[k][s])<.004 and all(q==k or min(A[q][1],B[q][1])-max(A[q][0],B[q][0])>.004 for q in range(3)) and not(k==1 and A[k][s]==0): sys.exit(f'object {i}: boxes {m} and {n} share a face')
old=p.read_text(); lines=[l for l in old.splitlines() if not ((m:=re.match(r'\s*\{"id":(\d+),',l)) and int(m[1]) in D)]
def entry(i):
    o={'id':i,'halfX':0,'halfZ':0,'solidHeight':HEIGHT.get(i,0),'boxes':D[i]}
    if i not in HEIGHT: o.update(shape='block',height=1,rgb=D[i][0]['rgb'])
    return '    '+json.dumps(o,separators=(',',':'))+','
at=next(n for n,l in enumerate(lines) if re.match(r'\s*\{"id":830,',l))
new='\n'.join(lines[:at]+[entry(i) for i in sorted(D)]+lines[at:])+'\n'*old.endswith('\n')
if '--check' in sys.argv: assert old==new,'stale workshop shapes'
else: p.write_text(new)
print(f'{len(D)} workshop shapes, {sum(map(len,D.values()))} boxes')
