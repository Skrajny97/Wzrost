# rideview.py <out> <zoom> <name> <x0,y0,x1,y1>: the ride's picture and beside it its map, every piece in a colour of its own
import sys
from PIL import Image
out,z,name,b=sys.argv[1],int(sys.argv[2]),sys.argv[3],[int(v) for v in sys.argv[4].split(',')]
R='/tmp/claude-0/s/948221237035/scratchpad/ptakwt/'; im=Image.open(R+f'src/client/art/riders/{name}.png').convert('RGBA'); m=Image.open(R+f'art/epic/{name}-rider.map.png').convert('RGBA')
hues=[(230,60,60),(60,200,90),(70,120,250),(240,200,60),(200,80,230),(60,220,220),(250,140,60),(160,160,250),(180,240,120)]
p,q=im.load(),m.load(); w,h=b[2]-b[0],b[3]-b[1]; W=Image.new('RGB',(2*w+1,h),(20,20,24)); o=W.load()
for y in range(h):
    for x in range(w):
        c=p[b[0]+x,b[1]+y]; d=q[b[0]+x,b[1]+y]; o[x,y]=c[:3] if c[3] else (74,80,76)
        o[w+1+x,y]=(74,80,76) if not c[3] else tuple(int(v*.45) for v in c[:3]) if not d[3] else (255,0,255) if d[0]==255 else (0,230,255) if d[0]==254 else (255,255,255) if d[0]==4 else tuple(int(v*(1-(d[2]%16)/20)) for v in hues[(d[1]+d[0])%9])
W.resize((W.width*z,W.height*z),0).save(out); print(im.size,m.size,W.size)
