# grid.py <out> <z> <file:x0,y0,x1,y1> …: enlarged pieces with pixel rulers every ten pixels
import sys
from PIL import Image,ImageDraw
from view import on
I=[]
for a in sys.argv[3:]:
    z=int(sys.argv[2]); f,b=a.split(':'); x0,y0,x1,y1=map(int,b.split(',')); im=on(Image.open(f).convert('RGBA').crop((x0,y0,x1,y1))).resize(((x1-x0)*z,(y1-y0)*z),0); W=Image.new('RGB',(im.width+30,im.height+18),(20,20,20)); W.paste(im,(30,18)); d=ImageDraw.Draw(W)
    for x in range(x0,x1):
        if x%5==0: d.line([(30+(x-x0)*z,18 if x%10==0 else 18),(30+(x-x0)*z,im.height+18)],fill=(120,120,60) if x%10==0 else (70,78,60),width=1); 
        if x%10==0: d.text((32+(x-x0)*z,2),str(x),fill=(240,240,160))
    for y in range(y0,y1):
        if y%5==0: d.line([(30,18+(y-y0)*z),(W.width,18+(y-y0)*z)],fill=(120,120,60) if y%10==0 else (70,78,60),width=1)
        if y%10==0: d.text((2,20+(y-y0)*z),str(y),fill=(240,240,160))
    I.append(W)
W=Image.new('RGB',(sum(i.width+6 for i in I),max(i.height for i in I)),(90,90,90)); x=0
for i in I: W.paste(i,(x,0)); x+=i.width+6
W.save(sys.argv[1]); print(W.size)
