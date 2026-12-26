# check_gm.py <mm|dm|mf|df>: the measures: head and trunk 0, 1, 2, 1 px up twice a cycle and never sideways; the standing foot on the road (11.75 px a frame); the swing of the hand; what is not the same drawing from frame to frame
import importlib,sys
from lib import *
who=sys.argv[1]; w=importlib.import_module('walk_'+who); F=[load(f'w-{who}-{k}.png') for k in range(1,9)]
def best(a,b,box,R=4):
    p,q=a.load(),b.load(); x0,y0,x1,y1=box; P=[(x,y) for y in range(y0,y1) for x in range(x0,x1) if p[x,y][3]]; r=[]
    for dx in range(-R,R+1):
        for dy in range(-R,R+1): r.append((-sum(p[x,y]==q[x+dx,y+dy] for x,y in P if 0<=x+dx<128 and 0<=y+dy<128),abs(dx)+abs(dy),dx,dy))
    n,_,dx,dy=min(r); return dx,dy,round(-100*n/len(P))
B=dict(mm=dict(head=(58,22,78,40),belt=(64,56,74,70)),dm=dict(head=(58,20,72,38),belt=(66,69,76,76))).get(who[:1]+'m',{})
for n,b in B.items(): print(f'{n:6} dx, dy, % the same', [best(F[0],g,b) for g in F])
def heel(S):
    lo=max(y for _,y in S); X=[x for x,y in S if y>=lo-1]; r=[]; 
    for x in sorted(set(X)):
        if r and x-r[-1][1]<=2: r[-1][1]=x
        else: r.append([x,x])
    return max(r,key=lambda q:q[1]-q[0])
L=[w.legs(k) for k in range(8)]
for name,seq in (('near',[(0,'near'),(1,'near'),(2,'near'),(3,'near')]),('far',[(4,'far'),(5,'far'),(6,'near'),(7,'far')])):
    h=[heel(L[k][n])[0] for k,n in seq]; d=[a-b for a,b in zip(h,h[1:])]; print(f'{name} foot stands with its heel at',h,'steps',d,'slip on the road',[round(h[0]-11.75*i-h[i],1) for i in range(4)])
sizes=[f.getchannel('A').getbbox() for f in F]; print('box',sizes); print('colours',[len({c for c in f.get_flattened_data() if c[3]}) for f in F])
for i,f in enumerate(F):                          # loose pixels, half transparent pixels
    p=f.load(); half=sum(0<p[x,y][3]<255 for x in range(128) for y in range(128)); alone=[(x,y) for x in range(1,127) for y in range(1,127) if p[x,y][3] and not any(p[x+a,y+b][3] for a,b in N8)]
    if half or alone: print('frame',i+1,'half transparent',half,'alone',alone)
