# layersheet.py <folder> <out> <zoom> <names…>: still layers beside each other with their boxes
from PIL import Image,ImageDraw
import sys,os
D,out,z,N=sys.argv[1]+'/',sys.argv[2],int(sys.argv[3]),sys.argv[4:]; T=[]
for n in N:
    if not os.path.exists(D+n+'.png'): print('no',n); continue
    im=Image.open(D+n+'.png').convert('RGBA'); b=im.getbbox()
    if not b: continue
    b=(max(0,b[0]-1),max(0,b[1]-1),min(128,b[2]+1),min(128,b[3]+1)); g=Image.new('RGBA',im.size,(90,100,92,255)); g.alpha_composite(im); T.append((n,b,g.convert('RGB').crop(b).resize(((b[2]-b[0])*z,(b[3]-b[1])*z),0)))
rows=[]; row=[]; w=0
for t in T:
    if w+max(t[2].width,90)+10>2100: rows.append(row); row=[]; w=0
    row.append(t); w+=max(t[2].width,90)+10
rows.append(row); H=sum(max(t[2].height for t in r)+26 for r in rows); W=Image.new('RGB',(2110,H),(20,20,20)); d=ImageDraw.Draw(W); y=0
for r in rows:
    x=0
    for n,b,c in r: W.paste(c,(x,y+20)); d.text((x+2,y+4),f'{n} {b[0]},{b[1]}',fill=(255,255,120)); x+=max(c.width,90)+10
    y+=max(t[2].height for t in r)+26
W.save(out); print(W.size)
