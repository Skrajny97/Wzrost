# check.py <sheet.png or prefix>…: the numbers of an even walk: lowest row, head and belt against the first picture, the heel of the standing foot on the road's pace, what is drawn anew, pixels that flash up in one picture only
import sys
from PIL import Image
from lib import *
def load8(p):
    if p.endswith('.png'): im=Image.open(p).convert('RGBA'); return [im.crop((128*k,0,128*k+128,128)) for k in range(8)]
    return [Image.open(f'{p}{k}.png').convert('RGBA') for k in range(1,9)]
def same(a,b,box,R=4):
    p,q=a.load(),b.load(); x0,y0,x1,y1=box; P=[(x,y) for y in range(y0,y1) for x in range(x0,x1) if p[x,y][3]]; r=[]
    for dx in range(-R,R+1):
        for dy in range(-R,R+1): r.append((-sum(p[x,y]==q[x+dx,y+dy] for x,y in P if 0<=x+dx<128 and 0<=y+dy<128),abs(dx)+abs(dy),dx,dy))
    n,_,dx,dy=min(r); return dx,dy,round(-100*n/len(P))
far=lambda u,v:(u[3]>0)!=(v[3]>0) or u[3] and max(abs(u[i]-v[i]) for i in range(3))>24
def change(F):
    out=[]
    for k in range(8):
        a,b=F[k].load(),F[(k+1)%8].load(); n=d=0
        for y in range(128):
            for x in range(128):
                u,v=a[x,y],b[x,y]
                if u[3] or v[3]: n+=1; d+=far(u,v)
        out.append(round(100*d/n))
    return out
def flash(F,tol=40):
    """places that are otherwise in one picture than in the one before and the one after, which are alike; and lone ones of them (no neighbour does the same)"""
    out=[]
    for k in range(8):
        a,b,c=F[k-1].load(),F[k].load(),F[(k+1)%8].load(); S=set()
        for y in range(128):
            for x in range(128):
                u,v,w=a[x,y],b[x,y],c[x,y]
                if not far(u,w) and ((v[3]>0)!=(u[3]>0) or v[3] and max(abs(u[i]-v[i]) for i in range(3))>tol): S.add((x,y))
        out.append((len(S),sum(len(g)==1 for g in comps(S))))
    return out
def runs(xs,gap=2):
    out=[]
    for x in sorted(set(xs)):
        if out and x-out[-1][1]<=gap: out[-1][1]=x
        else: out.append([x,x])
    return out
if __name__=='__main__':
    for p in sys.argv[1:]:
        F=load8(p); print(p.split('/')[-1]); print('  lowest row     ',[max(y for y in range(128) for x in range(128) if f.load()[x,y][3]) for f in F])
        print('  head (62,16…)  ',[same(F[0],f,(62,18,76,36)) for f in F]); print('  drawn anew, %  ',change(F)); fl=flash(F); print('  flashes, lone  ',fl,'mean',round(sum(a for a,_ in fl)/8),round(sum(b for _,b in fl)/8,1))
