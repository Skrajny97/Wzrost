# lib.py: small tools for pixel pictures of 128 x 128 (after bird-glass-2 and mountain-moth-2): dictionaries {(x, y): colour}, polygons, ramps, outlines, groups
import math,os
from PIL import Image
DRAFTS=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','drafts')      # PixelLab's drawings, see notes.md
S=128; CL=(0,0,0,0); K=(3,3,4,255); N4=((1,0),(-1,0),(0,1),(0,-1)); N8=[(a,b) for a in (-1,0,1) for b in (-1,0,1) if a or b]
H=lambda h:tuple(int(h[i:i+2],16) for i in (0,2,4))+(255,)
HX=lambda c:'%02x%02x%02x'%tuple(c[:3])
lum=lambda c:(3*c[0]+6*c[1]+c[2])/10
def inside(P,x,y):
    r=False; j=len(P)-1
    for i in range(len(P)):
        (xi,yi),(xj,yj)=P[i],P[j]
        if (yi>y)!=(yj>y) and x<(xj-xi)*(y-yi)/(yj-yi)+xi: r=not r
        j=i
    return r
def poly(P,w=S,h=S):
    x0,x1=int(min(p[0] for p in P))-1,int(max(p[0] for p in P))+2; y0,y1=int(min(p[1] for p in P))-1,int(max(p[1] for p in P))+2
    return {(x,y) for y in range(max(0,y0),min(h,y1)) for x in range(max(0,x0),min(w,x1)) if inside(P,x+.5,y+.5)}
def load(f):
    if isinstance(f,str) and not os.path.exists(f): f=os.path.join(DRAFTS,f)
    im=(f if isinstance(f,Image.Image) else Image.open(f)).convert('RGBA'); p=im.load()
    for y in range(im.height):
        for x in range(im.width): p[x,y]=p[x,y][:3]+(255,) if p[x,y][3]>=128 else CL
    return im
def dic(im):
    im=im if isinstance(im,Image.Image) else load(im); p=im.load(); return {(x,y):p[x,y] for y in range(im.height) for x in range(im.width) if p[x,y][3]}
def pic(D,w=S,h=S):
    im=Image.new('RGBA',(w,h),CL); p=im.load()
    for (x,y),c in D.items():
        if 0<=x<w and 0<=y<h: p[x,y]=c
    return im
def cut(D,P,no=None): V=poly(P) if not isinstance(P,(set,frozenset)) else P; return {v:D[v] for v in V if v in D and not (no and no(D[v]))}
def move(D,dx,dy=0): return {(x+dx,y+dy):c for (x,y),c in D.items()}
def ramp(R,t):
    t=max(0,min(1,t))
    for (a,ca),(b,cb) in zip(R,R[1:]):
        if t<=b: k=(t-a)/(b-a) if b>a else 0; A,B=H(ca),H(cb); return tuple(round(A[i]+(B[i]-A[i])*k) for i in range(3))+(255,)
    return H(R[-1][1])
def step(R,t): return H(R[max(0,min(len(R)-1,int(t*len(R))))])
def seg(P):
    out=[]
    for (x0,y0),(x1,y1) in zip(P,P[1:]):
        n=max(1,round(max(abs(x1-x0),abs(y1-y0))))
        for i in range(n+1):
            v=(round(x0+(x1-x0)*i/n),round(y0+(y1-y0)*i/n))
            if v not in out: out.append(v)
    return out
def comps(V,nb=N8):
    V=set(V); G=[]
    while V:
        q=V.pop(); g={q}; Q=[q]
        while Q:
            x,y=Q.pop()
            for a,b in nb:
                u=(x+a,y+b)
                if u in V: V.remove(u); g.add(u); Q.append(u)
        G.append(g)
    return sorted(G,key=len,reverse=True)
def rows(x0,y0,R,P):
    """a small drawing typed in rows: a letter is a colour of the palette P, a dot nothing"""
    return {(x0+i,y0+j):H(P[c]) for j,r in enumerate(R) for i,c in enumerate(r) if c not in '. '}
def save(im,M,n,d='in'):
    im.save(f'{d}/{n}.png'); m=Image.new('L',im.size,0)
    for v in M:
        if 0<=v[0]<im.width and 0<=v[1]<im.height: m.putpixel(v,255)
    m.save(f'{d}/{n}-mask.png')
def show(im,M):
    g=im.convert('RGBA').copy(); q=g.load()
    for x,y in M:
        if 0<=x<g.width and 0<=y<g.height and (x+y)%4==0: q[x,y]=(255,0,200,255)
    return g
