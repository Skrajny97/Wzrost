# walklib.py: the walk of a man or woman put together from parts that are each drawn once: moves, leans, the arm as a puppet with two joints, one wave for plume and hair, the legs out of PixelLab's frames
import glob,math
from lib import *
COS=lambda k,l=0:math.cos(math.pi*k/4-l)
RISE=(0,-1,-2,-1)*2
def move(S,dx,dy): return {(x+dx,y+dy):c for (x,y),c in S.items()}
def lean(S,f):
    """whole rows shifted by f(y)"""
    G={}; out={}
    for (x,y),c in S.items():
        if y not in G: G[y]=f(y)
        out[x+G[y],y]=c
    return out
def stretch(S,dy,y0,y1):
    """the upper end goes by dy, the lower end stays: whole rows, one doubled or left out for every pixel"""
    if not dy: return S
    R={}
    for (x,y),c in S.items(): R.setdefault(y,{})[x]=c
    lo,hi=min(R),max(R); out={}
    for Y in range(lo+min(dy,0),hi+1+max(dy,0)):
        t=max(0,min(1,(Y-y0)/(y1-y0))); y=round(Y-dy*(1-t))
        for x,c in R.get(y,{}).items(): out[x,Y]=c
    return out
def dim(S,f=.7,cool=1.04): return {v:(int(c[0]*f),int(c[1]*f),int(min(255,c[2]*f*cool)),255) if lum(c)>9 else c for v,c in S.items()}
def draw(C,size=128):
    im=Image.new('RGBA',(size,size),CL); p=im.load()
    for (x,y),c in C.items():
        if 0<=x<size and 0<=y<size: p[x,y]=c
    return im
# ---- the arm
class Arm:
    """src: the arm's own pixels; S, E, W: shoulder, elbow, wrist in that drawing; the places of the swing as in the accepted walk"""
    UP,FO=19,17
    def __init__(a,src,S,E,W,back=(-26,-9),mid=(-3,13),front=(24,47),hand=lambda c:c[0]>c[2]+22 and c[0]>c[1]+12 and lum(c)>50): a.src,a.S,a.E,a.W,a.back,a.mid,a.front,a.hand=src,S,E,W,back,mid,front,hand
    @staticmethod
    def pt(p,g,l): g=math.radians(g); return p[0]+l*math.sin(g),p[1]+l*math.cos(g)
    def angles(a,t):
        p,q,u=(a.back,a.mid,t*2) if t<.5 else (a.mid,a.front,t*2-1); return tuple(m+(n-m)*u for m,n in zip(p,q))
    def bones(a,k,s):
        S=(s[0]-1.6*COS(k),s[1]+RISE[k%8]); f=lambda t:a.pt(a.pt(S,a.angles(t)[0],a.UP),a.angles(t)[1],a.FO)[0]; x0,x1=f(0),f(1); want=(x0+x1)/2-(x1-x0)/2*COS(k); lo,hi=0,1
        for _ in range(40): m=(lo+hi)/2; lo,hi=(m,hi) if f(m)<want else (lo,m)
        g=a.angles(lo); E=a.pt(S,g[0],a.UP); return S,E,a.pt(E,g[1],a.FO)
    def turn(a,k,s,n=6):
        S0,E0,W0=a.S,a.E,a.W; S,E,W=a.bones(k,s); ang=lambda p,q:math.atan2(q[0]-p[0],q[1]-p[1]); r1=ang(S,E)-ang(S0,E0); r2=ang(E,W)-ang(E0,W0); V={}; ux,uy=E0[0]-S0[0],E0[1]-S0[1]; L=math.hypot(ux,uy)
        rot=lambda p,c,r,t:(t[0]+(p[0]-c[0])*math.cos(r)+(p[1]-c[1])*math.sin(r),t[1]-(p[0]-c[0])*math.sin(r)+(p[1]-c[1])*math.cos(r))
        for (x,y),c in a.src.items():
            for i in range(n):
                for j in range(n):
                    q=(x+(i+.5)/n,y+(j+.5)/n); u=((q[0]-S0[0])*ux+(q[1]-S0[1])*uy)/L-L; w=max(0,min(1,(u+3.5)/7)); w=w*w*(3-2*w); a1=rot(q,S0,r1,S); a2=rot(q,E0,r2,E); t=(a1[0]*(1-w)+a2[0]*w,a1[1]*(1-w)+a2[1]*w); v=(math.floor(t[0]),math.floor(t[1])); V.setdefault(v,{}); V[v][c]=V[v].get(c,0)+1
        out={}
        for v,h in V.items():
            if sum(h.values())>=n*n*.45: out[v]=max(h,key=lambda c:h[c]*(1.35 if lum(c)>140 else 1.2 if lum(c)<8 else 1))
        for x,y in list(out):
            for p_,q_ in N4:
                v=(x+p_,y+q_)
                if v not in out and sum((v[0]+i,v[1]+j) in out for i,j in N4)>=3: out[v]=out[x,y]
        for _ in range(2):
            for v in [v for v in out if sum((v[0]+i,v[1]+j) in out for i,j in N4)<=1]: out.pop(v)
        return out
# ---- hair and plume
def tidy(out,far=9):
    """where a wave steps by a pixel the edge must not grow a spike, a notch or a loose point"""
    for _ in range(3):
        cut=[]
        for (x,y) in out:
            for s in (1,-1):
                if (x,y+s) in out and (x-1,y) not in out and (x+1,y) not in out and (x,y-s) not in out and (x-1,y+s) in out and (x+1,y+s) in out: cut.append((x,y)); break
        for v in cut: out.pop(v,None)
        add={}
        for (x,y) in {(x+a,y+b) for x,y in out for a,b in N4}-set(out):
            if sum((x+a,y+b) in out for a,b in N4)>=3: c=[out[v] for v in ((x-1,y),(x+1,y),(x,y+1),(x,y-1)) if v in out]; add[x,y]=sorted(c,key=lum)[(len(c)-1)//2]
        out.update(add)
        if not cut and not add: break
    left=set(out); G=[]
    while left:
        q=left.pop(); g={q}; Q=[q]
        while Q:
            x,y=Q.pop()
            for a,b in N8:
                u=(x+a,y+b)
                if u in left: left.remove(u); g.add(u); Q.append(u)
        G.append(g)
    G.sort(key=len); main=G[-1]
    for g in G[:-1]:
        if len(g)>12: continue
        for v in g: out.pop(v,None)
    return out
def flow(S,f):
    """every place takes the pixel carried there: f(x,y) -> (dx,dy); first whole rows, then whole columns, so that no line tears"""
    X=[x for x,_ in S]; Y=[y for _,y in S]; A={}
    for y in range(min(Y),max(Y)+1):
        for x in range(min(X)-6,max(X)+7):
            v=(x-round(f(x,y)[0]),y)
            if v in S: A[x,y]=S[v]
    X=[x for x,_ in A]; out={}
    for x in range(min(X),max(X)+1):
        for y in range(min(Y)-6,max(Y)+7):
            v=(x,y-round(f(x,y)[1]))
            if v in A: out[x,y]=A[v]
    return out
# ---- legs
def frames(ident,seed,where='drafts'):
    F=sorted(glob.glob(f'{where}/{ident}-2026*-{seed}-[1-8].png')); assert len(F)==8,(ident,seed,len(F)); return [load(q) for q in F]
