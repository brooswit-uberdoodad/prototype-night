"""Render offline cutaways of the current wall interior variants, not game screenshots.
Usage: python3 tools/art/render-wall-variants.py OUTPUT.png
"""
import sys
from PIL import Image,ImageDraw,ImageFont
from pathlib import Path
import json
root=Path(__file__).resolve().parents[2]; catalog={i['id']:i for i in json.loads((root/'Assets/Resources/PrototypeNightTiles.json').read_text())['definitions']}; t=json.loads((root/'server/world.json').read_text())['towns']['tilesets']['town']
variants=[v for v in t['tiles'] if v['name'] in ['postern-stores','postern-watch','postern-rest','rampart-signal','rampart-lookout']]
W,H=1440,1090; im=Image.new('RGB',(W,H),'#161923'); draw=ImageDraw.Draw(im); B='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'; F='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
def font(n,b=False):return ImageFont.truetype(B if b else F,n)
draw.text((38,26),'HILLSIDE WALLS  /  INTERIOR VARIANTS',font=font(31,True),fill='#ede9dc');draw.text((38,68),'Offline cutaway previews from actual tile definitions. Roofs and walls omitted to show the walking lanes.',font=font(19),fill='#b9c0ca')
def faces(x,y,z,w,h,d,rgb):
 X,Y,Z=x+w,y+h,z+d; return [([(X,y,z),(X,Y,z),(X,Y,Z),(X,y,Z)],.75), ([(x,Y,z),(x,Y,Z),(X,Y,Z),(X,Y,z)],1), ([(x,y,Z),(X,y,Z),(X,Y,Z),(x,Y,Z)],.87)]
def tint(v,f):return tuple(round(((v>>i)&255)*f) for i in [16,8,0])
for i,tile in enumerate(variants):
 col,row=i%3,i//3; x0=30+col*470;y0=110+row*476; draw.rounded_rectangle((x0,y0,x0+445,y0+448),radius=12,fill='#252b36',outline='#46515b'); cx=x0+222;cy=y0+248
 def proj(p):x,y,z=p;return(cx+(x-z)*32,cy+(x+z-6)*16-y*34)
 # Base tiles, same floor color, a training cutaway shows the center cross in a gentle contrasting shade.
 for x in range(6):
  for z in range(6):
   points=[proj((x,0,z)),proj((x+1,0,z)),proj((x+1,0,z+1)),proj((x,0,z+1))];draw.polygon(points,fill='#9b8664' if x in (2,3) or z in (2,3) else '#76674f',outline='#544b3d')
 boxes=[]
 for r,line in enumerate(tile['rows']):
  for x,c in enumerate(line):
   if c=='.':continue
   ref=t['legend'][c]; z=5-r; model=catalog[ref['id']]
   for stack in range(ref.get('tall',1)):
    for b in model['boxes']:
     w,d,h=b['width'],b['depth'],b['height']; X=x+.5+b.get('x',0)-w/2;Z=z+.5+b.get('z',0)-d/2;Y=stack+b['base'];boxes.append((X,Y,Z,w,h,d,b['rgb']))
 for box in sorted(boxes,key=lambda b:b[0]+b[2]+b[1]*.6):
  X,Y,Z,w,h,d,rgb=box
  for face,shade in faces(X,Y,Z,w,h,d,rgb):draw.polygon([proj(p) for p in face],fill=tint(rgb,shade))
 draw.text((x0+18,y0+16),tile['name'].replace('-',' ').upper(),font=font(22,True),fill='#e6bd80');draw.text((x0+18,y0+405),'6 × 6 cells  ·  clear crossing lanes',font=font(16),fill='#bec5cd')
im.save(Path(sys.argv[1]))
