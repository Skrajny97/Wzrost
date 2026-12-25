# same6.py <base> <mask> <drafts…>: what changed outside the mask, half clear pixels, and loose pixels inside it
import sys
from PIL import Image
b=Image.open(sys.argv[1]).convert('RGBA'); m=Image.open(sys.argv[2]).convert('L').load(); p=b.load()
for f in sys.argv[3:]:
    im=Image.open(f).convert('RGBA'); q=im.load(); out=[(x,y) for y in range(128) for x in range(96) if p[x,y]!=q[x,y] and not m[x,y] and (p[x,y][3] or q[x,y][3])]; half=sum(im.getchannel('A').histogram()[1:255])
    lone=[(x,y) for y in range(1,127) for x in range(1,95) if q[x,y][3] and sum(q[x+a,y+c][3]>0 for a in (-1,0,1) for c in (-1,0,1) if a or c)<=1]
    print(f.split('/')[-1][-30:],'outside the mask',len(out),out[:5],'half clear',half,'loose',lone[:8])
