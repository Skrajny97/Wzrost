# rim.py: the crimson rim of the riders' fire as on the walk: the black points on the edge of a flame tongue take the crimson of the rim; no point is added or taken away, the line of the white cloth stays black
import sys
HX=lambda h:tuple(int(h[i:i+2],16) for i in (0,2,4))+(255,)
N4=((1,0),(-1,0),(0,1),(0,-1)); N8=[(a,b) for a in (-1,0,1) for b in (-1,0,1) if a or b]
lum=lambda c:.3*c[0]+.59*c[1]+.11*c[2]; red=lambda c:c[0]-max(c[1],c[2])
FIRE={1:lambda x,y:y>=72 and x<=32-(y-72)*.3,3:lambda x,y:y>=71 and x<=36-(y-71)*.45}
def rim(im,n):
    o=im.copy(); p=im.load(); q=o.load(); w,h=im.size; at=lambda x,y:p[x,y] if 0<=x<w and 0<=y<h else (0,0,0,0)
    for y in range(h):
        for x in range(w):
            c=p[x,y]
            if not c[3] or not FIRE[n](x,y) or lum(c)>30 or red(c)>40 or all(at(x+a,y+b)[3] for a,b in N4): continue
            if sum(at(x+a,y+b)[3] and lum(at(x+a,y+b))>58 and red(at(x+a,y+b))<26 for a,b in N8)>1: continue
            q[x,y]=HX('a01e30' if not at(x-1,y)[3] or not at(x,y+1)[3] else '821c28')
    return o
