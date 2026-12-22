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
# Timber yard: stepped, irregular pile; dark bark, growth rings and exposed heartwood.
b=model(722)
for x,y,rx,ry,z0,z1,bark in [(-21,10,10,10,-28,28,'bark'),(0,10,10,10,-29,29,'dark'),(21,10,10,10,-26,26,'bark'),(-12,30,11,10,-26,29,'dark'),(12,30,11,10,-29,25,'bark'),(0,52,12,12,-27,28,'bark')]:
    b(x-rx,x+rx,y-ry+3,y+ry-3,z0,z1,bark)
    b(x-rx+3,x+rx-3,y-ry,y+ry,z0,z1,bark)
    b(x-rx+4,x+rx-4,y-ry+4,y+ry-4,z0-1,z1+1,'wood')
    b(x-rx+5,x+rx-5,y-ry+5,y+ry-5,z0-2,z1+2,'pale')
    b(x-3,x+3,y-3,y+3,z0-3,z1+3,'grain')
# Saw bench: sturdy trestles, squared timber, tension frame and a visible toothed blade.
b=model(723)
for z in (-27,19):
    b(-31,31,27,35,z,z+8,'oak')
    for x in (-28,21):
        b(x,x+7,0,27,z+1,z+7,'dark')
        b(x+1,x+6,8,12,z,z+8,'iron')
b(-27,27,16,21,-3,3,'dark')
b(-11,11,35,48,-30,30,'bark'); b(-8,8,34,49,-30,30,'bark')
b(-7,7,37,46,-32,32,'pale'); b(-3,3,39,44,-31,31,'grain')
# The blade is suspended across the timber, with dark frame and bright tooth edges.
for x in (-32,25): b(x,x+7,0,64,-5,5,'oak')
b(-25,25,57,63,-4,4,'dark'); b(-24,24,7,12,-4,4,'dark')
for x in (-29,28):
    b(x-2,x+2,48,54,-6,6,'iron'); b(x-1,x+1,50,52,-7,7,'brass')
b(-24,24,51,55,-1,1,'steel'); b(-23,23,50,51,-2,2,'iron')
for x in (-21,-15,-9,-3,3,9,15,21): b(x-1,x+2,48,50,-1,1,'steel')
# A loose offcut and shavings beneath the bench clarify its purpose.
b(12,24,0,4,7,15,'pale'); b(14,27,0,2,18,22,'wood'); b(-20,-12,0,3,-16,-10,'pale')
# Smithy: stepped horn and heel, polished striking face, iron-strapped oak stand.
b=model(724)
b(-26,26,0,28,-19,19,'bark'); b(-19,19,0,28,-26,26,'bark'); b(-22,22,1,29,-22,22,'wood')
b(-27,27,10,15,-20,20,'iron'); b(-20,20,10,15,-27,27,'iron')
for x in (-16,16): b(x-2,x+2,11,14,20,21,'brass')
b(-17,17,29,34,-13,13,'soot'); b(-13,13,34,39,-10,10,'iron'); b(-9,9,39,45,-7,7,'soot')
b(-17,19,45,56,-12,12,'iron')
# Broad heel, tapering three-part horn.
b(19,30,49,56,-10,10,'iron'); b(-24,-17,47,56,-9,9,'iron'); b(-29,-24,49,55,-6,6,'iron'); b(-32,-29,51,54,-3,3,'iron')
b(-17,29,56,59,-10,10,'steel'); b(-23,-18,56,58,-7,7,'steel')
# Square hardy hole and a hammer laid across the anvil face.
b(21,25,59,60,-3,1,'soot'); b(-1,18,59,62,-5,-2,'pale'); b(-9,-1,59,64,-8,2,'soot'); b(-10,-9,60,63,-7,1,'steel')
# Two blacksmith tongs laid on the stump shelf.
b(17,22,29,31,13,21,'iron'); b(18,20,31,33,15,20,'steel'); b(8,17,29,31,14,16,'iron')
# Stall side, as deep as the cube it blocks: four square posts with brass caps,
# three rails along either face, boarded below, with hay piled between.
b=model(725)
for x in (-31,23):
    for z in (-32,24): b(x,x+8,0,58,z,z+8,'dark'); b(x-1 if x<0 else x,x+8 if x<0 else x+9,58,63,z,z+8,'brass')
for x in (-29,25):
    for y in (20,34,48): b(x,x+4,y,y+8,-24,24,'pale' if y==48 else 'oak')
    b(x+1,x+3,0,16,-24,24,'wood')
for z in (-30,26): b(-23,23,46,54,z,z+4,'oak')
b(-24,24,0,24,-22,22,'grain'); b(-18,14,24,31,-16,17,'gold')
# Grain striping on the stall boards, exterior hardware, scattered bedding.
for x in (-30,29):
    for z in (-18,-4,10):
        b(x,x+1,2,15,z,z+2,'pale')
for x in (-32,31):
    for z in (-28,28):
        b(x,x+1,27,33,z,z+3,'iron')
for x,z in [(-14,-21),(3,17),(18,-9),(-20,10)]:
    b(x,x+7,31,33,z,z+3,'cream')
# Trough on legs: staves, iron straps, water to one side and grain to the other.
b=model(726)
for z in (-26,18):
    for x in (-24,16): b(x,x+8,0,14,z,z+8,'dark')
b(-26,26,14,20,-30,30,'oak')
b(-28,-22,18,42,-31,31,'oak'); b(22,28,18,42,-31,31,'oak')
for z in (-31,25): b(-22,22,20,41,z,z+6,'pale')
b(-22,22,20,38,-3,3,'pale')
b(-22,22,20,34,-25,-3,'tidelight'); b(-22,22,20,36,3,25,'grain'); b(-12,10,36,39,8,20,'grain')
for z in (-18,12): b(-29,29,24,28,z,z+4,'iron')
# A rack over it, with hay pulled down between the bars.
for z in (-30,24): b(-4,4,41,62,z,z+6,'dark')
b(-5,5,56,61,-24,24,'pale'); b(-3,3,48,56,-17,14,'gold')
# Distinct wet and dry compartments, rim caps, riveted bands and reed-like hay.
for x in (-29,28):
    b(x,x+1,42,44,-30,30,'dark')
    for z in (-17,13):
        b(x,x+1,29,31,z,z+2,'brass')
for x,z in [(-16,-19),(9,-12),(-5,-7)]:
    b(x,x+8,34,35,z,z+2,'cream')
for x,z in [(-17,9),(2,19),(13,6)]:
    b(x,x+5,37,38,z,z+2,'gold')
# Hay: two bales crossed one on the other, bound with cord, loose stalks around.
b=model(727)
b(-30,30,0,30,-22,22,'grain'); b(-20,20,30,58,-29,29,'gold')
for x in (-17,13): b(x,x+4,1,31,-23,23,'bark')
for z in (-17,13): b(-21,21,31,59,z,z+4,'bark')
b(-31,-8,0,4,22,30,'gold'); b(6,28,0,3,-31,-22,'gold'); b(-6,9,58,62,-8,6,'grain'); b(8,14,58,61,-24,-18,'cream')
# Frayed straw ends and compressed face texture, contrasting cord knots.
for x,y,z in [(-29,17,-22),(-18,3,22),(8,22,-22),(22,5,22)]:
    b(x,x+6,y,y+2,z-2,z+2,'gold')
for z in (-26,-13,5,19):
    b(-21,-20,44,47,z,z+6,'grain')
    b(20,21,35,37,z,z+5,'cream')
for x,z in [(-16,-18),(14,15)]:
    b(x,x+3,32,34,z,z+3,'linen')
# Saddle on a stand: crossed feet, a padded seat, girth and bridle hung in front.
b=model(728)
for z in (-20,14): b(-27,27,0,5,z,z+6,'dark'); b(-4,4,5,34,z,z+6,'oak')
b(-6,6,34,40,-28,28,'oak'); b(-15,15,40,46,-20,20,'cream'); b(-12,12,46,52,-17,17,'bark')
b(-9,9,52,60,-17,-11,'wood'); b(-5,5,52,62,12,17,'wood')
for x in (-18,15): b(x,x+3,18,44,-9,7,'bark'); b(x-1,x+4,12,18,-6,4,'brass')
b(-2,2,14,34,24,26,'bark'); b(-6,6,10,14,23,27,'brass')
# Broad stepped saddle skirts, raised padding and brass stirrups.
for x in (-24,20):
    b(x,x+4,34,45,-14,15,'wood')
    b(x-1,x+5,32,34,-10,8,'bark')
    b(x-1,x+5,42,44,-10,-7,'brass')
b(-10,10,52,54,-8,8,'wood')
# Watchtower beacon: octagonal iron brazier over a carved stone pedestal.
# Open sides, riveted rim, charred logs and asymmetrical voxel flame tongues.
b=model(729)
# Three staggered masonry courses, with inset chisel lines.
b(-29,29,0,5,-29,29,'stone'); b(-20,20,5,9,-20,20,'soot')
b(-13,13,9,24,-13,13,'stone'); b(-17,17,24,29,-17,17,'iron')
for x in (-10,7):
    for z in (-14,13): b(x,x+3,12,22,z,z+1,'soot')
# Eight-step shallow bowl: neck, flared bottom, then open iron basket.
b(-13,13,29,33,-13,13,'soot')
b(-20,20,33,37,-14,14,'iron'); b(-14,14,33,37,-20,-14,'iron'); b(-14,14,33,37,14,20,'iron')
b(-23,23,37,40,-16,16,'soot'); b(-16,16,37,40,-23,-16,'soot'); b(-16,16,37,40,16,23,'soot')
for z in (-24,22):
    b(-16,16,40,43,z,z+2,'iron')
    for x in (-14,-5,4,13):
        b(x,x+2,43,49,z,z+2,'iron')
        b(x-1,x+3,45,47,z-1,z,'brass')
for x in (-24,22):
    b(x,x+2,40,43,-16,16,'iron')
    for z in (-14,-5,4,13):
        b(x,x+2,43,49,z,z+2,'iron')
        b(x-1,x,45,47,z-1,z+3,'brass')
# Heavy upper rim, separate corner joins.
for z in (-25,22): b(-19,19,49,52,z,z+3,'iron')
for x in (-25,22): b(x,x+3,49,52,-19,19,'iron')
for x in (-22,19):
    for z in (-22,19): b(x,x+3,48,53,z,z+3,'iron')
# Coal, paired logs with alternating end grain.
b(-18,18,40,44,-18,18,'coal')
for x in (-13,4):
    b(x,x+8,44,48,-16,16,'bark')
    b(x+1,x+7,45,47,16,17,'wood')
# Irregular hot core and three individual tongues. Tops reach different heights.
b(-15,15,48,51,-13,13,'coal')
b(-12,10,51,54,-10,11,'fire')
b(-10,-1,54,59,-7,6,'fire'); b(-8,-3,59,64,-4,2,'gold')
b(2,13,54,57,-9,1,'gold'); b(5,10,57,61,-7,-2,'fire')
b(-1,7,54,58,6,13,'fire'); b(1,5,58,60,8,11,'gold')
b(-17,-12,51,55,2,8,'emberlight'); b(11,16,51,55,5,10,'fire')
# A small ash scoop and poker sit on the stone base.
b(26,28,2,30,-12,-10,'steel'); b(24,30,27,31,-13,-9,'oak')
b(-30,-23,0,3,8,16,'iron'); b(-28,-25,3,17,11,13,'steel')
# Arrow barrel: individual eight-sided staves, tapered heel/toe and iron hoops.
b=model(747)
# A hollow black mouth and polygonal stave silhouette, cut at varying heights.
b(-17,17,1,4,-17,17,'dark')
for z in (-22,19):
    for n,x in enumerate((-19,-10,-1,8)):
        b(x,x+8,4,36,z,z+3,('oak','wood','pale','oak')[n])
for x in (-22,19):
    for n,z in enumerate((-17,-8,1,10)):
        b(x,x+3,4,36,z,z+8,('wood','oak','oak','pale')[n])
for x in (-19,15):
    for z in (-19,15): b(x,x+4,3,37,z,z+4,'dark')
# Barrel bulge and iron bands with stepped corners.
for y in (7,27):
    for z in (-27,22): b(-19,19,y,y+4,z,z+5,'iron')
    for x in (-27,22): b(x,x+5,y,y+4,-19,19,'iron')
    for x in (-24,18):
        for z in (-24,18): b(x,x+6,y-1,y+5,z,z+6,'soot')
    for x in (-12,10):
        b(x,x+2,y+1,y+3,27,28,'brass')
        b(27,28,y+1,y+3,x,x+2,'brass')
# Rim around actual open center, dark shaft bed lower inside.
for z in (-22,18): b(-18,18,36,40,z,z+4,'dark')
for x in (-22,18): b(x,x+4,36,40,-18,18,'dark')
b(-17,17,31,33,-17,17,'soot')
# Arrow points face down; stagger visible nocks, split feathers and bindings.
for n,(x,z,h) in enumerate([(-12,-12,58),(-2,-13,62),(9,-11,55),(12,-2,63),(-10,-2,61),(1,-1,57),(-13,10,56),(-2,9,63),(9,10,59)]):
    b(x-1,x+1,32,h,z-1,z+1,'wood')
    c=('linen','emberlight','tidelight')[n%3]
    b(x-3,x-1,h-9,h-3,z,z+1,c); b(x+1,x+3,h-9,h-3,z,z+1,c)
    b(x,x+1,h-8,h-4,z-3,z-1,c); b(x,x+1,h-8,h-4,z+1,z+3,c)
    b(x-2,x+2,h-10,h-9,z-2,z+2,'dark')
    b(x-1,x+1,h,h+1,z-1,z+1,'linen')
# Bow leans on the stave rim: curved stepped limbs, light string and wrapped grip.
b(28,30,5,13,-13,-10,'dark'); b(27,30,13,20,-17,-14,'wood')
b(26,29,20,32,-21,-18,'wood'); b(26,29,32,39,-21,-18,'linen')
b(26,29,39,49,-21,-18,'wood'); b(27,30,49,55,-17,-14,'wood')
b(28,30,55,60,-13,-10,'dark'); b(28,29,12,56,-10,-9,'cream')
# --- The chapel. Shared by both towns, so in colours that are neither's. ---
P.update(marble=0xb9b0a0, veil=0x7fb8a4, glow=0xc8f4dc, water=0x5f9fb4, wax=0xefe3c4)
# Altar: paired carved sandstone supports, recessed panels and embroidered cloth.
# The slab retains its full-width join when two altars are placed beside each other.
P.update(ivory=0xe3d4b5, verdigris=0x44796c, page=0xd6c6a2, ink=0x645247)
b=model(748)
b(-32,32,0,6,-26,26,'stone'); b(-30,30,6,10,-24,24,'marble')
for x in (-25,17):
    b(x,x+8,14,44,-18,18,'stone'); b(x-2,x+10,10,14,-20,20,'marble')
    b(x-1,x+9,39,45,-21,21,'marble')
    for zz in (-19,18): b(x+2,x+6,19,35,zz,zz+1,'brass')
b(-30,30,44,48,-23,23,'stone'); b(-32,32,48,56,-25,25,'marble')
b(-32,32,56,58,-14,14,'ivory')
for zz in (-27,25):
    b(-24,24,24,56,zz,zz+2,'cream')
    for x in (-23,21): b(x,x+2,26,55,zz-1 if zz<0 else zz+2,zz if zz<0 else zz+3,'brass')
    zz=zz-1 if zz<0 else zz+2
    b(-19,19,24,27,zz,zz+1,'brass')
    for x,y in [(0,40),(-6,37),(6,37),(0,34)]:
        b(x-2,x+2,y,y+4,zz,zz+1,'veil')
    b(-3,3,29,32,zz,zz+1,'verdigris')
# Two tiny reliquary plates and a book, not a generic cube.
b(-14,2,58,60,-8,8,'dark')
for x in (-13,-5): b(x,x+7,60,62,-7,7,'page')
b(-6,-5,62,63,-6,6,'brass')
b(11,21,58,60,-5,5,'brass'); b(13,19,60,62,-3,3,'verdigris'); b(15,17,62,64,-1,1,'glow')
# Pew: open underframe, tapered carved end posts, slats and separate cushion.
b=model(749)
for x in (-32,26):
    b(x,x+6,0,11,-24,24,'dark'); b(x+1,x+5,11,34,-16,20,'oak')
    b(x,x+6,34,38,-16,22,'pale'); b(x,x+6,38,56,-24,-16,'oak')
    b(x+1,x+5,46,55,-15,-14,'brass')
    b(x,x+6,56,60,-26,-14,'dark')
b(-26,26,22,28,-16,16,'wood')
for x in (-24,-8,8): b(x,x+15,28,30,-14,14,'veil')
b(-26,26,12,18,-20,-17,'dark')
for y in (31,42,53): b(-26,26,y,y+6,-22,-18,'oak')
for x in (-18,0,18): b(x-2,x+2,30,58,-20,-17,'pale')
b(-32,32,60,64,-26,-14,'pale'); b(-26,26,38,41,-28,-22,'pale')
for x,h,c in [(-15,48,'ember'),(9,47,'tide')]:
    b(x-4,x+4,41,h,-27,-24,c); b(x-3,x+3,h,h+1,-26,-25,'page')
b(-26,26,4,9,20,28,'dark')
# Lectern: turned carved post and stepped writing surface, split parchment leaves and ink.
b=model(750)
b(-26,26,0,5,-26,26,'dark'); b(-16,16,5,9,-16,16,'oak')
for y,a in [(9,10),(13,8),(18,6),(31,8),(35,11),(40,9)]: b(-a,a,y,y+4,-a,a,'oak')
b(-5,5,10,43,-5,5,'wood')
for x in (-5,3): b(x,x+2,19,31,6,7,'brass')
b(-27,27,44,49,-24,22,'oak'); b(-25,25,49,53,-12,20,'wood'); b(-23,23,53,57,0,18,'oak')
b(-27,27,49,53,-26,-22,'pale')
for x in (-18,1):
    b(x,x+17,53,55,-10,0,'page'); b(x,x+17,57,59,2,16,'cream')
    for zz in (4,8,12): b(x+2,x+13,59,60,zz,zz+1,'ink')
b(-1,1,57,59,2,16,'ember')
b(20,24,53,58,-6,-2,'iron'); b(21,23,58,60,-5,-3,'brass')
b(22,23,60,63,-5,-4,'wax')
# Candle stand: sculpted brass socket and split wrought-metal branches.
b=model(751)
b(-24,24,0,4,-5,5,'iron'); b(-5,5,0,5,-24,24,'iron')
b(-5,5,5,12,-5,5,'brass'); b(-3,3,12,42,-3,3,'iron')
for y in (16,28,38): b(-5,5,y,y+3,-5,5,'brass')
for sign in (-1,1):
    for i in range(4):
        x=sign*(5+i*5); y=30+i*3
        b(x-3,x+3,y,y+4,-3,3,'iron')
        b(-3,3,y,y+4,x-3,x+3,'iron')
for x,z,h in [(-23,0,56),(23,0,53),(0,-23,57),(0,23,54),(0,0,59)]:
    b(x-5,x+5,42,45,z-5,z+5,'brass'); b(x-3,x+3,45,47,z-3,z+3,'iron')
    b(x-2,x+2,47,h,z-2,z+2,'wax')
    b(x-1,x+1,h,h+2,z-1,z+1,'fire')
    b(x-1,x+1,h+2,h+4,z-1,z+1,'gold')
    b(x+2,x+3,47,min(h,51),z,z+1,'wax')
# Font: octagonal hollow basin with inset water, stepped rim, embossed tiles.
b=model(752)
b(-24,24,0,6,-24,24,'stone'); b(-18,18,6,11,-18,18,'marble')
b(-10,10,11,34,-10,10,'stone'); b(-13,13,20,24,-13,13,'marble')
for x,z in [(-10,0),(10,0),(0,-10),(0,10)]: b(x-2,x+2,25,32,z-2,z+2,'brass')
b(-22,22,34,40,-22,22,'marble')
for z in (-20,14): b(-28,28,40,58,z,z+6,'stone')
for x in (-28,20): b(x,x+8,40,58,-14,14,'marble')
for z in (-27,20): b(-20,20,40,58,z,z+7,'marble')
# Rim tops and corner medallions.
for z in (-27,23): b(-20,20,58,60,z,z+4,'ivory')
for x in (-28,24): b(x,x+4,58,60,-20,20,'ivory')
for x in (-23,19):
    for z in (-19,15): b(x,x+4,55,59,z,z+4,'brass')
b(-20,20,40,53,-14,14,'water'); b(-11,3,53,54,-7,-6,'glow'); b(1,13,53,54,5,6,'glow')
b(12,24,58,61,-10,8,'cream'); b(14,22,61,62,-8,6,'veil')
# Sigil spire — midnight slate, brass, crystal and parchment. The smaller
# cuboids are deliberately kept inside the original solid cell envelope.
# Paint on a 2/64-cell lattice then merge adjacent same-colour voxels. This
# gives faceted silhouettes and inset detail without overlapping faces.
P.update(slate=0x454960, slatelight=0x777a95, violet=0x8153c5, lilac=0xc5a4ff,
         spark=0xf3e6ff, night=0x26283c, glass=0x83b2c3, copper=0xb87957,
         patina=0x537b77, vellum=0xeed8aa, ink=0x493648)
class Arcane:
    def __init__(self,i): self.i=i; self.v={}
    def box(self,x,X,y,Y,z,Z,c):
        for a in range(x,X):
            for b in range(y,Y):
                for d in range(z,Z): self.v[a,b,d]=c
    def disc(self,x,z,y,Y,r,c,inner=0):
        for a in range(x-r,x+r+1):
            for d in range(z-r,z+r+1):
                dist=(a-x)**2+(d-z)**2
                if inner**2<=dist<=r*r:
                    self.box(a,a+1,y,Y,d,d+1,c)
    def orb(self,x,y,z,r,c,shine):
        for a in range(x-r,x+r+1):
            for b in range(y-r,y+r+1):
                for d in range(z-r,z+r+1):
                    if (a-x)**2+(b-y)**2+(d-z)**2<=r*r:
                        self.v[a,b,d]=shine if a<x-1 and b>y else c
    def hoop(self,plane,x,y,z,r,c):
        for a in range(-r,r+1):
            for b in range(-r,r+1):
                if (r-1.35)**2<=a*a+b*b<=r*r:
                    q=(x+a,y,z+b) if plane=='xz' else (x,y+a,z+b) if plane=='yz' else (x+a,y+b,z)
                    self.v[q]=c
    def done(self):
        # Pick the least costly of the three orthogonal greedy passes.
        # Identical lattice and colours, fewer boxes for a town full of props.
        def pack(order):
            v={tuple(k[i] for i in order):c for k,c in self.v.items() if -16<=k[0]<16 and 0<=k[1]<32 and -16<=k[2]<16}
            out=[]
            while v:
                x,y,z=min(v); c=v[x,y,z]; X=x+1; Y=y+1; Z=z+1
                while v.get((X,y,z))==c: X+=1
                while all(v.get((a,y,Z))==c for a in range(x,X)): Z+=1
                while all(v.get((a,Y,d))==c for a in range(x,X) for d in range(z,Z)): Y+=1
                bounds=[None]*3
                for i,pair in zip(order,((x,X),(y,Y),(z,Z))): bounds[i]=pair
                out.append((*bounds[0],*bounds[1],*bounds[2],c))
                for a in range(x,X):
                    for h in range(y,Y):
                        for d in range(z,Z): del v[a,h,d]
            return out
        b=model(self.i)
        for *q,c in min((pack(order) for order in [(0,1,2),(1,2,0),(2,0,1)]),key=len):
            b(*(a*2 for a in q),c)
# Rune altar: octagonal stepped stone, inset panels and a brass ring around the focus.
g=Arcane(753)
for y,Y,r,c in [(0,2,15,'night'),(2,4,14,'slatelight'),(4,6,12,'slate'),(6,22,10,'slate'),(22,24,12,'slatelight'),(24,26,14,'slate'),(26,27,13,'brass')]: g.disc(0,0,y,Y,r,c)
for x,z in [(-7,-7),(-7,7),(7,-7),(7,7)]:
    g.box(x-1,x+2,6,22,z-1,z+2,'night')
for flip in [False,True]:
    for sign in [-1,1]:
        face=sign*10
        for a,h in [(0,10),(0,11),(0,12),(0,13),(0,14),(-2,15),(2,15),(-3,16),(3,16),(-2,17),(2,17),(0,18)]:
            pos=(face,h,a) if flip else (a,h,face);g.v[pos]='lilac'
        for a in range(-5,6):
            for h in (8,20): g.v[(face,h,a) if flip else (a,h,face)]='brass'
g.disc(0,0,27,28,10,'night');g.disc(0,0,28,29,9,'gold',8)
for x,z in [(0,8),(8,0),(0,-8),(-8,0),(5,5),(-5,5),(5,-5),(-5,-5)]:g.box(x,x+1,29,30,z,z+1,'lilac')
g.disc(0,0,29,30,4,'violet');g.disc(0,0,30,31,2,'lilac');g.box(0,1,31,32,0,1,'spark');g.done()
# Crystal array: stone socket and blackened metal cradle holding asymmetric faceted shards.
g=Arcane(754);g.disc(0,0,0,2,15,'night');g.disc(0,0,2,4,14,'slatelight');g.disc(0,0,4,6,11,'slate');g.disc(0,0,6,7,10,'brass',8)
for x,z in [(-11,0),(11,0),(0,-11),(0,11)]:
    g.box(x-1,x+2,4,10,z-1,z+2,'iron');g.box(x-2,x+3,9,10,z-2,z+3,'copper')
for x,z,h,r in [(0,0,32,5),(-7,-6,20,3),(7,-7,24,3),(-7,7,25,3),(7,6,18,3)]:
    for y in range(7,h):
        rad=max(0,min(r,(h-y)//2+1,(y-5)//2+1))
        for a in range(-rad,rad+1):
            for d in range(-rad,rad+1):
                if abs(a)+abs(d)<=rad+1:
                    g.v[x+a,y,z+d]='spark' if y>=h-2 else 'lilac' if a<0 and d>=0 else 'violet' if d>=0 else 'slate'
g.done()
# Astrolabe: genuine stepped circular hoops on three axes around a gold sun.
g=Arcane(755);g.disc(0,0,0,2,15,'dark');g.disc(0,0,2,4,13,'oak');g.disc(0,0,4,6,6,'brass');g.disc(0,0,6,11,3,'iron');g.disc(0,0,11,12,5,'brass')
g.hoop('xz',0,18,0,15,'brass');g.hoop('yz',0,18,0,13,'copper');g.hoop('xy',0,18,0,12,'steel');g.orb(0,18,0,4,'gold','fire')
for x,y,z,r,c in [(-11,18,-9,2,'violet'),(8,18,12,2,'tidelight'),(0,27,7,2,'emberlight'),(0,9,-8,1,'vellum')]:g.orb(x,y,z,r,c,'cream')
for x in [-12,12]:g.box(x-1,x+2,5,17,-1,2,'iron');g.box(x-2,x+3,4,6,-2,3,'brass')
g.box(-1,2,29,32,-1,2,'gold');g.done()
# Stillroom bench: open lower shelf and drawers, tarnished copper alembic,
# winding condenser, sample bottles and a mortar.
g=Arcane(756)
for x in [-14,11]:
    for z in [-13,10]:g.box(x,x+3,0,17,z,z+3,'dark');g.box(x-1,x+4,0,2,z-1,z+4,'iron')
g.box(-14,14,6,8,-12,12,'oak');g.box(-16,16,16,19,-15,15,'slate')
g.box(-11,11,12,16,-12,12,'wood')
for x in [-6,5]:g.box(x,x+2,13,14,12,14,'brass')
g.disc(-8,-2,19,20,5,'night');g.disc(-8,-2,20,21,3,'fire');g.disc(-8,-2,21,22,4,'iron')
g.orb(-8,26,-2,5,'copper','gold');g.box(-10,-6,29,32,-4,0,'copper');g.box(-6,3,30,32,-3,-1,'copper');g.box(1,3,25,30,-3,-1,'patina')
g.disc(3,-2,19,21,4,'glass');g.disc(3,-2,21,24,3,'violet');g.disc(3,-2,24,26,2,'glass')
for x,z,h,c in [(11,-10,26,'violet'),(11,-3,24,'moss'),(-11,9,25,'tidelight')]:
    g.disc(x,z,19,h-2,2,c);g.disc(x,z,h-2,h-1,1,'glass');g.box(x,x+1,h-1,h,z,z+1,'vellum')
g.disc(9,9,19,21,4,'stone');g.disc(9,9,21,23,3,'slatelight',2);g.box(8,10,21,27,9,10,'pale')
g.box(-6,2,19,20,7,13,'vellum');g.box(-5,1,20,21,9,10,'ink');g.box(-5,1,20,21,11,12,'ink');g.done()
# Archive rack: actual open cubbies, books of varying height, cylindrical rolls
# with contrasting seals and gilded corner caps.
g=Arcane(757);g.box(-16,16,0,2,-15,15,'dark');g.box(-16,16,29,31,-15,15,'oak')
for x in [-16,-6,4,14]:
    g.box(x,x+2,2,29,-14,14,'dark')
    for z in (-14,13):g.box(x,x+2,27,29,z,z+1,'brass')
for y in [10,19]:g.box(-14,14,y,y+1,-14,14,'pale')
g.box(-14,14,2,29,-1,1,'wood')
for j,y in enumerate([2,11,20]):
    for k,x in enumerate([-13,-3,7]):
        for sign in [-1,1]:
            for i in range(3):
                xx=x+2*i;zz=sign*10; color=['vellum','cream','linen'][(i+j+k)%3]
                if (j+k+i+(sign==1))%4==0:
                    h=5+(i+j)%3;g.box(xx,xx+2,y,y+h,min(sign*2,zz),max(sign*2,zz)+1,['ember','tide','violet'][(j+i)%3])
                    g.box(xx,xx+2,y+1,y+2,zz,zz+1,'brass')
                else:
                    for a,d in [(0,0),(1,0),(0,1),(1,1),(0,2),(1,2)]:
                        g.box(xx+a,xx+a+1,y+d,y+d+1,min(sign*2,zz),max(sign*2,zz)+1,color)
                    g.v[xx,y+1,zz+sign]='emberlight' if sign<0 else 'tidelight'
for x in (-16,15):
    for z in (-13,12): g.box(x,x+1,2,29,z,z+1,'copper')
    for y in (4,26): g.box(x,x+1,y,y+1,-11,12,'brass')
    for y,z in [(12,0),(13,-1),(13,1),(14,-2),(14,2),(15,-1),(15,1),(16,0)]:
        g.v[x,y,z]='gold'
g.box(-10,-2,31,32,-8,7,'violet');g.box(2,12,31,32,-6,-2,'vellum');g.done()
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
