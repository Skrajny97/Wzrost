# mapview.py <map.png> <out> <zoom> <frames…>: a stored map, every piece in a colour of its own, darker along it
from PIL import Image
import sys
m=Image.open(sys.argv[1]).convert('RGBA'); p=m.load(); z=int(sys.argv[3]); K=[int(k) for k in sys.argv[4:]] or [0]; w=128 if m.width==1024 else m.width
hues=[(230,60,60),(60,200,90),(70,120,250),(240,200,60),(200,80,230),(60,220,220),(250,140,60),(160,160,250),(180,240,120)]
W=Image.new('RGB',(len(K)*(w+2),m.height),(30,30,34)); q=W.load()
for i,k in enumerate(K):
    for y in range(m.height):
        for x in range(w):
            c=p[k*w+x if m.width==1024 else x,y]
            q[i*(w+2)+x,y]=(74,80,76) if not c[3] else (255,0,255) if c[0]==255 else (0,230,255) if c[0]==254 else (255,255,255) if c[0]==4 else tuple(int(v*(1-(c[2]%16)/20)) for v in hues[(c[1]+c[0])%9])
W.resize((W.width*z,W.height*z),0).save(sys.argv[2]); print(W.size)
