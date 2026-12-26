# lib.py: small tools for pixel pictures of 128 x 128: loading, polygons, colour ramps, pieces turned and scaled as hints, outlines, crumbs, groups
import math
from PIL import Image
S=128; CL=(0,0,0,0); K=(0,1,6,255); N4=((1,0),(-1,0),(0,1),(0,-1)); N8=[(a,b) for a in (-1,0,1) for b in (-1,0,1) if a or b]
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
def poly(P):
    x0,x1=int(min(p[0] for p in P))-1,int(max(p[0] for p in P))+2; y0,y1=int(min(p[1] for p in P))-1,int(max(p[1] for p in P))+2
    return {(x,y) for y in range(max(0,y0),min(S,y1)) for x in range(max(0,x0),min(S,x1)) if inside(P,x+.5,y+.5)}
def load(f):
    im=(f if isinstance(f,Image.Image) else Image.open(f)).convert('RGBA'); p=im.load()
    for y in range(im.height):
        for x in range(im.width): p[x,y]=p[x,y][:3]+(255,) if p[x,y][3]>=128 else CL
    return im
def ramp(R,t):
    t=max(0,min(1,t))
    for (a,ca),(b,cb) in zip(R,R[1:]):
        if t<=b: k=(t-a)/(b-a) if b>a else 0; A,B=H(ca),H(cb); return tuple(round(A[i]+(B[i]-A[i])*k) for i in range(3))+(255,)
    return H(R[-1][1])
def seg(P):
    out=[]
    for (x0,y0),(x1,y1) in zip(P,P[1:]):
        n=max(1,round(max(abs(x1-x0),abs(y1-y0))))
        for i in range(n+1):
            v=(round(x0+(x1-x0)*i/n),round(y0+(y1-y0)*i/n))
            if v not in out: out.append(v)
    return out
def save(im,M,n,d='in'):
    im.save(f'{d}/{n}.png'); m=Image.new('L',im.size,0)
    for v in M:
        if 0<=v[0]<im.width and 0<=v[1]<im.height: m.putpixel(v,255)
    m.save(f'{d}/{n}-mask.png')
def show(n,d='in'):
    """the pattern with its mask dotted over it"""
    g=Image.open(f'{d}/{n}.png').convert('RGBA'); m=Image.open(f'{d}/{n}-mask.png').load(); q=g.load()
    for y in range(g.height):
        for x in range(g.width):
            if m[x,y] and (x+y)%4==0: q[x,y]=(255,0,200,255)
    return g
def piece(src,Sx):
    p=src.load(); im=Image.new('RGBA',src.size,CL); q=im.load()
    for v in Sx:
        if 0<=v[0]<src.width and 0<=v[1]<src.height and p[v][3]: q[v]=p[v]
    return im
def put(p,im,a,b,sx,sy=None,turn=0,flip=False,only=None,shade=1.0,soft=True):
    """`im` scaled by sx, sy and turned by `turn` degrees (clockwise on the screen) about its point a, laid with a on b."""
    sy=sy or sx; r=math.radians(turn); ca,sa=math.cos(r),math.sin(r); s=im.load(); f=-1 if flip else 1; out=set(); W=max(im.size)*max(sx,sy)*1.5
    for y in range(S):
        for x in range(S):
            if only is not None and (x,y) not in only: continue
            acc=[0,0,0,0]; n=3 if soft else 1
            for i in range(n):
                for j in range(n):
                    dx,dy=x+(i+.5)/n-b[0],y+(j+.5)/n-b[1]; u=(dx*ca+dy*sa)/sx*f+a[0]; v=(-dx*sa+dy*ca)/sy+a[1]; X,Y=math.floor(u),math.floor(v)
                    if 0<=X<im.width and 0<=Y<im.height and s[X,Y][3]:
                        for c in range(3): acc[c]+=s[X,Y][c]
                        acc[3]+=1
            if acc[3]*2>n*n: k=acc[3]; p[x,y]=tuple(min(255,int(acc[c]/k*shade)) for c in range(3))+(255,); out.add((x,y))
    return out
def groups(p,w=S,h=S,test=lambda c:c[3]):
    left={(x,y) for y in range(h) for x in range(w) if test(p[x,y])}; out=[]
    while left:
        s=left.pop(); C={s}; Q=[s]
        while Q:
            x,y=Q.pop()
            for a,b in N8:
                v=(x+a,y+b)
                if v in left: left.remove(v); C.add(v); Q.append(v)
        out.append(C)
    return sorted(out,key=len,reverse=True)
def specks(im,least=5):
    p=im.load()
    for g in groups(p,*im.size):
        if len(g)<least:
            for v in g: p[v]=CL
def border(p,v): return p[v][3] and any(not(0<=v[0]+a<S and 0<=v[1]+b<S) or not p[v[0]+a,v[1]+b][3] for a,b in N4)
def lay(im,f,m,keep=None):
    """the drawing f inside the white of the mask m"""
    p=im.load(); q=(f if isinstance(f,Image.Image) else load(f)).load(); k=Image.open(m).load()
    for y in range(S):
        for x in range(S):
            if k[x,y] and (keep is None or (x,y) not in keep): p[x,y]=q[x,y]
    return im
def lerp(a,b,t): A,B=H(a),H(b); return tuple(round(A[i]+(B[i]-A[i])*max(0,min(1,t))) for i in range(3))+(255,)
SIG='\n\nCo-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>\nClaude-Session: https://claude.ai/code/session_01EFZUMqpHps3KDRogHBzjf3\n'
