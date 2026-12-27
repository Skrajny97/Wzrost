# measure.py <frames prefix> [<prefix> …]: the numbers of the brief for a finished walk: heel of the standing foot and its slip on the game's road, head and trunk, the far edge of cloak and plume, how much is drawn anew from frame to frame
import sys
from PIL import Image
from lib import *
ROAD=94/8
def load8(pre): return [Image.open(f'{pre}{k}.png').convert('RGBA') for k in range(1,9)]
def runs(xs,gap=2):
    out=[]
    for x in sorted(set(xs)):
        if out and x-out[-1][1]<=gap: out[-1][1]=x
        else: out.append([x,x])
    return out
def same(a,b,box,R=4):
    p,q=a.load(),b.load(); x0,y0,x1,y1=box; P=[(x,y) for y in range(y0,y1) for x in range(x0,x1) if p[x,y][3]]; r=[]
    for dx in range(-R,R+1):
        for dy in range(-R,R+1): r.append((-sum(p[x,y]==q[x+dx,y+dy] for x,y in P if 0<=x+dx<128 and 0<=y+dy<128),abs(dx)+abs(dy),dx,dy))
    n,_,dx,dy=min(r); return dx,dy,round(-100*n/len(P))
def change(F):
    out=[]
    for k in range(8):
        a,b=F[k].load(),F[(k+1)%8].load(); n=d=0
        for y in range(128):
            for x in range(128):
                u,v=a[x,y],b[x,y]
                if u[3] or v[3]: n+=1; d+=(u[3]>0)!=(v[3]>0) or max(abs(u[i]-v[i]) for i in range(3))>24
        out.append(round(100*d/n))
    return out
for pre in sys.argv[1:]:
    F=load8(pre); print(pre); lo=[max(y for y in range(128) for x in range(128) if f.load()[x,y][3]) for f in F]; print('  lowest row        ',lo)
    print('  head              ',[same(F[0],f,(62,16,80,38)) for f in F]); print('  belt              ',[same(F[0],f,(64,64,76,68)) for f in F])
    for name,box in (('cloak, left edge',(0,84,40,122)),('plume or hair, left',(0,4,60,60))):
        print(f'  {name:19}',[min((x for y in range(box[1],box[3]) for x in range(box[0],box[2]) if f.load()[x,y][3]),default=None) for f in F])
    print('  drawn anew, %     ',change(F))
