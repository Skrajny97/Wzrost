# lib.py: common tools for the new walks of Duch Gór and Zmierzchnica
import math
from PIL import Image
CL=(0,0,0,0); K=(0,1,6,255); N4=((1,0),(-1,0),(0,1),(0,-1)); N8=[(a,b) for a in (-1,0,1) for b in (-1,0,1) if a or b]
H=lambda h:tuple(int(h[i:i+2],16) for i in (0,2,4))+(255,)
hx=lambda c:'%02x%02x%02x'%tuple(c[:3])
lum=lambda c:(3*c[0]+6*c[1]+c[2])/10
def inside(P,x,y):
    r=False; n=len(P)
    for i in range(n):
        (x0,y0),(x1,y1)=P[i],P[i-1]
        if (y0>y)!=(y1>y) and x<(x1-x0)*(y-y0)/(y1-y0)+x0: r=not r
    return r
def poly(P,w=128,h=128): 
    x0,x1=max(0,int(min(x for x,_ in P))-1),min(w,int(max(x for x,_ in P))+2); y0,y1=max(0,int(min(y for _,y in P))-1),min(h,int(max(y for _,y in P))+2)
    return {(x,y) for y in range(y0,y1) for x in range(x0,x1) if inside(P,x+.5,y+.5)}
def load(f):
    im=(Image.open(f) if isinstance(f,str) else f).convert('RGBA'); p=im.load()
    for y in range(im.height):
        for x in range(im.width): p[x,y]=p[x,y][:3]+(255,) if p[x,y][3]>=128 else CL
    return im
def dic(im,S=None):
    p=im.load(); return {(x,y):p[x,y] for y in range(im.height) for x in range(im.width) if p[x,y][3] and (S is None or (x,y) in S)}
def pic(d,w=128,h=128):
    im=Image.new('RGBA',(w,h),CL); p=im.load()
    for (x,y),c in d.items():
        if 0<=x<w and 0<=y<h: p[x,y]=c
    return im
def seg(P):
    out=[]
    for (x0,y0),(x1,y1) in zip(P,P[1:]):
        n=max(abs(round(x1-x0)),abs(round(y1-y0)),1)
        for i in range(n+1):
            v=(round(x0+(x1-x0)*i/n),round(y0+(y1-y0)*i/n))
            if v not in out: out.append(v)
    return out
def place(src,a,b,sx=1,sy=None,flip=False,rot=0,soft=True,only=None):
    """a dictionary of pixels scaled by sx, sy (mirrored, turned by rot degrees) about its point a, laid with a on b"""
    sy=sy or sx; im=pic(src); q=im.load(); f=-1 if flip else 1; r=math.radians(rot); c,s=math.cos(r),math.sin(r); out={}
    pm=Image.new('RGBA',(128,128),CL); t=pm.load()
    for y in range(128):
        for x in range(128):
            if q[x,y][3]: t[x,y]=q[x,y]
    # inverse map: v on the picture -> place in the source
    A=(c*f/sx, s*f/sx, a[0]-(c*f/sx)*b[0]-(s*f/sx)*b[1], -s/sy, c/sy, a[1]+(s/sy)*b[0]-(c/sy)*b[1])
    u=pm.transform((128,128),Image.AFFINE,A,Image.BILINEAR if soft else Image.NEAREST).load()
    for y in range(128):
        for x in range(128):
            r_,g,b_,k=u[x,y]
            if k>=128 and (only is None or (x,y) in only): out[x,y]=(min(255,r_),min(255,g),min(255,b_),255) if not soft else (min(255,r_*255//max(k,1)) if False else r_,g,b_,255)
    return out
def lay(p,d):
    for (x,y),c in d.items():
        if 0<=x<128 and 0<=y<128: p[x,y]=c
def specks(im,least=5):
    p=im.load(); left={(x,y) for y in range(im.height) for x in range(im.width) if p[x,y][3]}
    while left:
        s=left.pop(); C={s}; Q=[s]
        while Q:
            x,y=Q.pop()
            for a,b in N8:
                v=(x+a,y+b)
                if v in left: left.remove(v); C.add(v); Q.append(v)
        if len(C)<least:
            for v in C: p[v]=CL
def save_mask(M,f,w=128,h=128):
    m=Image.new('L',(w,h),0)
    for x,y in M:
        if 0<=x<w and 0<=y<h: m.putpixel((x,y),255)
    m.save(f)
def show_mask(im,M,f):
    g=im.convert('RGBA').copy(); q=g.load()
    for x,y in M:
        if 0<=x<128 and 0<=y<128 and (x+y)%4==0: q[x,y]=(255,0,200,255)
    g.save(f)
