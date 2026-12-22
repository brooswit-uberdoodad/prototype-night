"""Hand-authored town furnishings in 1/64-cell units. IDs and collision stay fixed.
Regenerate only the listed box arrays; --check verifies the committed catalog."""
import json, sys, re
from pathlib import Path
p=Path(__file__).resolve().parents[2]/'Assets/Resources/PrototypeNightTiles.json'
D={}
P=dict(oak=0x9c6943, pale=0xc99761, dark=0x51392c, iron=0x48505a, brass=0xbda064, steel=0x8799ac, stone=0x665b54, soot=0x342d2f, coal=0x8e422d, fire=0xf29b44, gold=0xffd679, linen=0xd8c6a2, cream=0xf4e1b9, ember=0x9e382b, emberlight=0xc55235, tide=0x2a668b, tidelight=0x448fa8, grain=0xd6b46e, bark=0x583c30, wood=0xa27b51, moss=0x586a4a)
def model(i):
    o=[]; D[i]=o
    def b(x0,x1,y0,y1,z0,z1,c):
        assert -32<=x0<x1<=32 and -32<=z0<z1<=32 and 0<=y0<y1<=64
        o.append(dict(width=(x1-x0)/64,depth=(z1-z0)/64,base=y0/64,height=(y1-y0)/64,x=(x0+x1)/128,z=(z0+z1)/128,rgb=P[c]))
    return b
# Carpenter's trestle: distinct planks, rail and tenons.
b=model(710)
for i in range(4): b(-32+i*16,-17+i*16,56,64,-32,32,('oak','pale','oak','wood')[i])
for x in (-28,20):
    for z in (-28,20): b(x,x+8,0,56,z,z+8,'dark'); b(x-2,x+10,11,15,z-2,z+10,'iron')
b(-26,26,19,25,-4,4,'oak'); b(-26,26,46,54,-24,-17,'dark'); b(-25,25,45,53,17,24,'dark')
# Reinforced crate: frame surrounding inset slats, corner hardware.
b=model(711); b(-27,27,4,60,-27,27,'oak'); b(-32,32,0,7,-32,32,'dark'); b(-31,31,57,64,-31,31,'pale')
for x in (-31,23):
    for z in (-31,23): b(x,x+8,8,56,z,z+8,'dark'); b(x+1,x+7,10,16,z+1,z+7,'iron'); b(x+1,x+7,49,55,z+1,z+7,'iron')
for z in (-29,28):
    for x in (-18,-3,12): b(x,x+3,9,55,z,z+1,'dark')
# Apothecary shelf: framed shelves, bottle, basket and books.
b=model(712)
for x in (-32,26): b(x,x+6,0,64,-28,28,'dark')
for j,y in enumerate((0,30,60)): b(-26,26,y,y+4,-29,29,'oak')
b(-23,-8,4,18,-20,-1,'grain'); b(-22,-9,18,20,-19,-2,'pale'); b(4,19,4,17,-16,4,'linen'); b(7,16,17,21,-13,1,'brass')
for i,x in enumerate((-21,-11,-2)): b(x,x+7,34,51+i%2*4,-18,6,('ember','moss','tide')[i])
b(12,20,34,48,-14,2,'iron'); b(14,18,48,54,-11,-1,'brass')
# Rack: actual sword-shaped silhouettes, central pole arm.
b=model(713); b(-32,32,0,6,-27,27,'dark'); b(-30,-24,6,64,-25,25,'oak'); b(24,30,6,64,-25,25,'oak'); b(-24,24,39,47,-16,-5,'dark')
for x,z,h in [(-15,-12,31),(0,-12,35),(15,-12,29),(-15,11,26),(15,11,31)]:
    b(x-2,x+2,7,7+h,z-1,z+1,'steel'); b(x-5,x+5,7+h,11+h,z-2,z+2,'brass'); b(x-2,x+2,11+h,20+h,z-2,z+2,'dark'); b(x-3,x+3,20+h,23+h,z-3,z+3,'iron')
# Bed: frame, broad folded quilt, pillow and actual headboard.
def bunk(i,c,light):
    b=model(i); b(-30,30,7,25,-30,30,'dark'); b(-29,29,25,37,-29,29,'linen'); b(-29,29,37,47,-28,12,c); b(-26,26,47,49,-26,-17,light); b(-24,24,38,49,16,27,'cream')
    for x in (-32,25):
        for z in (-32,25): b(x,x+7,0,64,z,z+7,'oak')
    b(-25,25,50,61,26,32,'dark'); b(-26,26,26,35,-31,-26,'pale')
    if i==714:
        for x in (-18,0,18): b(x-2,x+2,47,49,-15,10,light)
    else:
        for z in (-12,0,8): b(-23,23,47,49,z,z+2,light)
bunk(714,'ember','emberlight'); bunk(744,'tide','tidelight')
# Hearth: sandstone lintel and recessed firebox; broad heavy silhouette.
b=model(715); b(-32,32,0,8,-32,32,'stone'); b(-32,32,53,64,-32,32,'stone'); b(-32,-20,8,53,-31,31,'stone'); b(20,32,8,53,-31,31,'stone'); b(-20,20,8,53,-12,-5,'soot'); b(-20,20,8,53,5,12,'soot')
for z in (-26,26):
    b(-17,17,9,15,z-3,z+3,'coal'); b(-11,11,15,23,z-2,z+2,'fire'); b(-4,4,23,33,z-1,z+1,'gold')
for x in (-25,25):
    for z in (-32,31): b(x-4,x+4,22,27,z,z+1,'dark'); b(x-3,x+3,40,44,z,z+1,'dark')
# Cloth standards: four-sided hanging panels with contrasting hems and badge.
def banner(i,c,light):
    b=model(i); b(-7,7,0,59,-7,7,'dark'); b(-29,29,59,64,-29,29,'oak')
    for z in (-28,26):
        b(-26,26,4,58,z,z+2,c); b(-24,24,2,6,z-1,z+3,light); b(-25,25,51,55,z-1,z+3,light);
        if i==716:
            b(-4,4,20,43,z-1,z+3,'brass'); b(-12,12,27,36,z-2,z+4,'brass')
        else:
            for x,y in [(-13,25),(-5,31),(3,35),(11,29)]: b(x,x+7,y,y+5,z-2,z+4,'brass')
            b(-16,16,19,22,z-1,z+3,'brass')
    for x in (-28,26):
        b(x,x+2,7,57,-25,25,c); b(x-1,x+3,3,8,-24,24,light); b(x-1,x+3,49,53,-24,24,light)
banner(716,'ember','emberlight'); banner(746,'tide','tidelight')
# Cloth sacks with cinched seams, alternating heights.
b=model(717)
for a,(x,z,h,c) in enumerate([(-17,-17,27,'linen'),(17,-17,25,'grain'),(-17,17,29,'grain'),(17,17,26,'linen')]):
    b(x-15,x+15,0,h,z-15,z+15,c); b(x-12,x+12,h,h+3,z-12,z+12,'cream')
b(-30,4,30,58,-28,6,'grain'); b(-27,1,58,61,-25,3,'linen'); b(-18,-8,61,64,-18,-8,'dark'); b(6,29,30,51,4,28,'linen'); b(10,25,51,55,8,24,'cream')
# Barrel: octagonal silhouette with metal hoops and stave breaks.
b=model(718)
for x0,x1,z0,z1 in [(-24,24,-30,30),(-30,30,-24,24)]: b(x0,x1,4,61,z0,z1,'oak')
b(-21,21,0,6,-21,21,'dark'); b(-23,23,61,64,-23,23,'pale')
for y in (12,46):
    b(-25,25,y,y+6,-32,32,'iron'); b(-32,32,y,y+6,-25,25,'iron')
for x in (-14,0,14):
    for z in (-31,30): b(x-1,x+1,20,45,z,z+1,'dark')
# Brazier: riveted pedestal, rim, nested coals and brighter flame.
b=model(719); b(-27,27,0,7,-27,27,'stone'); b(-8,8,7,30,-8,8,'iron'); b(-14,14,28,34,-14,14,'brass'); b(-31,31,34,44,-31,31,'iron'); b(-27,27,44,49,-27,27,'coal'); b(-17,17,49,55,-17,17,'fire'); b(-9,9,55,64,-9,9,'gold')
for x in (-26,26):
    for z in (-26,26): b(x-3,x+3,39,45,z-3,z+3,'brass')
# Grain bin: inset grain with plank rails and visible scoop.
b=model(720); b(-28,28,0,49,-28,28,'oak'); b(-25,25,49,56,-25,25,'grain'); b(-32,32,6,12,-32,32,'dark')
for x in (-32,24):
    for z in (-32,24): b(x,x+8,12,64,z,z+8,'dark')
b(-31,31,56,62,-31,-25,'pale'); b(-31,31,55,61,25,31,'pale'); b(-31,-25,54,60,-24,24,'pale'); b(25,31,53,59,-24,24,'pale'); b(-4,4,56,58,0,18,'wood'); b(-8,8,57,60,-8,0,'pale')
# Stump: concentric stepped end-grain, split roots, bark strips.
b=model(721); b(-26,26,4,61,-18,18,'bark'); b(-18,18,4,61,-26,26,'bark'); b(-22,22,3,61,-22,22,'bark'); b(-21,21,61,62,-21,21,'wood'); b(-15,15,62,63,-15,15,'pale'); b(-8,8,63,64,-8,8,'cream')
for x,z in [(-30,0),(30,0),(0,-30),(0,30)]:
    if x: b(min(x-2,0),max(x+2,0),0,9,z-6,z+6,'bark')
    else: b(x-6,x+6,0,9,min(z-2,0),max(z+2,0),'bark')
for x in (-14,0,14):
    b(x-2,x+2,12,53,25,27,'dark'); b(x-2,x+2,10,48,-27,-25,'dark')
# Log pile: nine sawn logs in three rows, bark sides and pale ends.
b=model(722)
for r in range(3):
    for x in (-21,0,21):
        y=r*21; n=30-(x//21+r)%2*3
        b(x-10,x+10,y+3,y+18,-n,n,'bark'); b(x-7,x+7,y,y+21,-n,n,'bark'); b(x-5,x+5,y+5,y+16,-n-2,n+2,'pale')
# Saw bench: a log on trestles under an upright frame saw.
b=model(723)
for z in (-26,18):
    b(-30,30,28,35,z,z+8,'oak')
    for x in (-27,20): b(x,x+7,0,28,z+1,z+7,'dark')
b(-9,9,35,50,-30,30,'bark'); b(-6,6,32,53,-30,30,'bark'); b(-5,5,37,48,-32,32,'pale')
for x in (-32,26): b(x,x+6,0,64,-5,5,'oak')
b(-26,26,57,63,-4,4,'oak'); b(-26,26,6,11,-4,4,'oak'); b(-22,22,53,57,-1,1,'steel'); b(-22,-18,11,53,-1,1,'steel'); b(18,22,11,53,-1,1,'steel')
# Anvil on its stump: horn, heel, waist and a hammer left on the face.
b=model(724); b(-26,26,0,28,-19,19,'bark'); b(-19,19,0,28,-26,26,'bark'); b(-22,22,0,29,-22,22,'wood'); b(-27,27,10,15,-20,20,'iron'); b(-20,20,10,15,-27,27,'iron')
b(-16,16,29,35,-12,12,'soot'); b(-10,10,35,45,-7,7,'soot'); b(-20,18,45,57,-11,11,'iron'); b(-32,-20,49,56,-6,6,'iron'); b(18,28,48,56,-9,9,'iron'); b(-19,17,57,59,-10,10,'steel')
b(-2,13,59,62,-2,2,'pale'); b(-9,-2,59,64,-5,5,'soot')
# Reject different-colour coplanar overlap at the game validator tolerance.
for i, boxes in D.items():
    def limits(a):return [[a['x']-a['width']/2,a['x']+a['width']/2],[a['base'],a['base']+a['height']],[a['z']-a['depth']/2,a['z']+a['depth']/2]]
    for n,a in enumerate(boxes):
        for m,b in enumerate(boxes[:n]):
            if a['rgb']==b['rgb']:continue
            A,B=limits(a),limits(b)
            for k in range(3):
                for s in range(2):
                    if abs(A[k][s]-B[k][s])<.004 and all(q==k or min(A[q][1],B[q][1])-max(A[q][0],B[q][0])>.004 for q in range(3)) and not(k==1 and A[k][s]==0): print('coplanar',i,m,n,k,s);sys.exit(1)
old=p.read_text(); lines=old.splitlines(keepends=True)
for n,line in enumerate(lines):
    match=re.match(r'^(\s*)(\{"id":(\d+),.*?\})(,?\n?)$',line)
    if match and int(match[3]) in D:
        obj=json.loads(match[2]);obj['boxes']=D[obj['id']];lines[n]=match[1]+json.dumps(obj,separators=(',',':'))+match[4]
new=''.join(lines)
if '--check' in sys.argv: assert old==new,'stale furniture'
else:p.write_text(new)
print(f'{len(D)} furnishings, {sum(map(len,D.values()))} visual boxes')
