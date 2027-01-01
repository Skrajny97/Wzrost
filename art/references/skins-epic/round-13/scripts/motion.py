# motion.py: how a layer moves: shift, lean, stretch, the arm with two joints and a wrist, one wave for the mane (after walklib.py, arm3.py and fin.py of the accepted walks)
from lib import *
from pose import RISE,COS
AWAY=lambda k,l=0:.5+.5*math.cos(math.pi*(k-l)/2)       # twice in a cycle: 1 when the feet are far apart, 0 when they pass
def lean(S,f):
    """whole rows shifted by f(y)"""
    G={}; out={}
    for (x,y),c in S.items():
        if y not in G: G[y]=int(round(f(y)))
        out[x+G[y],y]=c
    return out
def stretch(S,dy,y0,y1):
    """the upper end goes by dy, the lower end stays: whole rows, one doubled or left out for every pixel"""
    if not dy: return dict(S)
    R={}
    for (x,y),c in S.items(): R.setdefault(y,{})[x]=c
    lo,hi=min(R),max(R); out={}
    for Y in range(lo+min(dy,0),hi+1+max(dy,0)):
        t=max(0,min(1,(Y-y0)/(y1-y0))); y=round(Y-dy*(1-t))
        for x,c in R.get(y,{}).items(): out[x,Y]=c
    return out
def dim(S,f=.62): return {v:(c if lum(c)<9 else (int(c[0]*f),int(c[1]*f),int(c[2]*f),255)) for v,c in S.items()}
class Arm:
    """src: the arm's own pixels; S, E, W: shoulder, elbow, wrist in that drawing; hand: its pixels, which follow only a part of the forearm's turn"""
    def __init__(a,src,S,E,W,hand,back,mid,front,rest=.5,sway=1.6):
        a.src,a.S,a.E,a.W,a.H,a.B,a.M,a.F,a.rest,a.sway=src,S,E,W,set(hand),back,mid,front,rest,sway; a.up=math.dist(S,E); a.fo=math.dist(E,W); a.cache={}
    @staticmethod
    def pt(p,g,l): g=math.radians(g); return p[0]+l*math.sin(g),p[1]+l*math.cos(g)
    def angles(a,t):
        p,q,u=(a.B,a.M,t*2) if t<.5 else (a.M,a.F,t*2-1); return tuple(m+(n-m)*u for m,n in zip(p,q))
    def bones(a,k,s):
        """the hand goes on a cosine between its two ends"""
        S=(s[0]-a.sway*COS(k),s[1]+RISE[k%8]); f=lambda t:a.pt(a.pt(S,a.angles(t)[0],a.up),a.angles(t)[1],a.fo)[0]; x0,x1=f(0),f(1); want=(x0+x1)/2-(x1-x0)/2*COS(k); lo,hi=0,1
        for _ in range(40): m=(lo+hi)/2; lo,hi=(m,hi) if f(m)<want else (lo,m)
        g=a.angles(lo); E=a.pt(S,g[0],a.up); return S,E,a.pt(E,g[1],a.fo)
    def turn(a,k,s,n=6,bones=None):
        k=min(k%8,8-k%8)                             # there and back the arm passes the same places: the same picture
        if bones is None and (k,s) in a.cache: return dict(a.cache[k,s])
        S0,E0,W0=a.S,a.E,a.W; S,E,W=bones or a.bones(k,s); ang=lambda p,q:math.atan2(q[0]-p[0],q[1]-p[1]); r1=ang(S,E)-ang(S0,E0); r2=ang(E,W)-ang(E0,W0); V={}; ux,uy=E0[0]-S0[0],E0[1]-S0[1]; L=math.hypot(ux,uy)
        rot=lambda p,c,r,t:(t[0]+(p[0]-c[0])*math.cos(r)+(p[1]-c[1])*math.sin(r),t[1]-(p[0]-c[0])*math.sin(r)+(p[1]-c[1])*math.cos(r)); Wn=rot(W0,E0,r2,E)
        for (x,y),c in a.src.items():
            h=(x,y) in a.H
            for i in range(n):
                for j in range(n):
                    q=(x+(i+.5)/n,y+(j+.5)/n)
                    if h: t=rot(q,W0,r2*a.rest,Wn)
                    else: u=((q[0]-S0[0])*ux+(q[1]-S0[1])*uy)/L-L; w=max(0,min(1,(u+3.5)/7)); w=w*w*(3-2*w); a1=rot(q,S0,r1,S); a2=rot(q,E0,r2,E); t=(a1[0]*(1-w)+a2[0]*w,a1[1]*(1-w)+a2[1]*w)
                    v=(math.floor(t[0]),math.floor(t[1])); V.setdefault(v,{}); V[v][c]=V[v].get(c,0)+1
        out={}
        for v,h in V.items():
            if sum(h.values())>=n*n*.45: out[v]=max(h,key=lambda c:h[c]*(1.25 if lum(c)>190 else 1.2 if lum(c)<8 else 1))
        for x,y in list(out):
            for p_,q_ in N4:
                v=(x+p_,y+q_)
                if v not in out and sum((v[0]+i,v[1]+j) in out for i,j in N4)>=3: out[v]=out[x,y]
        for _ in range(2):
            for v in [v for v in out if sum((v[0]+i,v[1]+j) in out for i,j in N4)<=1]: out.pop(v)
        if bones is None: a.cache[k,s]=dict(out)
        return out
TAG=254                                           # the alpha that marks a bandage in the drawing of an arm
def tag(S,V): return {v:(c[:3]+(TAG,) if v in V else c) for v,c in S.items()}
def span(a):
    """where the bandage begins and ends along the forearm, in the drawing"""
    L=math.dist(a.E,a.W); ux,uy=(a.W[0]-a.E[0])/L,(a.W[1]-a.E[1])/L; T=[(x+.5-a.E[0])*ux+(y+.5-a.E[1])*uy for (x,y),c in a.src.items() if c[3]==TAG]; return min(T)+.6,max(T)-.6
def wrap(A,E,W,t0,at=(0,2.5,4.9,7.4,9.9,12.3),slant=(0,.14,-.08,.16,-.06,0)):
    """the bandage of a turned forearm laid anew along its bone: a line a pixel thick breaks into points when it is turned, so the strips and the gaps between them are drawn again in every picture, always at the same places of the arm"""
    L=math.dist(E,W); ux,uy=(W[0]-E[0])/L,(W[1]-E[1])/L; m=max(abs(ux),abs(uy)); M={}; R={}
    for v,c in A.items():
        if c[3]==TAG: q=(v[0]+.5-E[0],v[1]+.5-E[1]); M[v]=(q[0]*ux+q[1]*uy-t0,q[0]*uy-q[1]*ux)
    for t,s in M.values(): R.setdefault(round(t),[]).append(s)
    for v,(t,s) in M.items():
        a,b=min(R[round(t)]),max(R[round(t)]); w=(s-a)/max(1,b-a); G=[g+k*s for g,k in zip(at,slant)]
        if any(-.5*m<=t-g<.5*m for g in G): A[v]=H('a1a097' if w<.16 else '807c71' if w<.72 else '67615c')
        else: n=max([g for g in G if g<=t] or [0]); A[v]=H('dad7cf' if w<.10 else 'c2beb1' if w>.88 else 'f0ebe5' if t-n<1.5*m and w<.6 else 'e5e2db' if w<.6 else 'dad7cf')
    return A
def tidy(out):
    """where a wave steps by a pixel the edge must not grow a spike, a notch or a loose point"""
    for _ in range(3):
        cut_=[]
        for (x,y) in out:
            for s in (1,-1):
                if (x,y+s) in out and (x-1,y) not in out and (x+1,y) not in out and (x,y-s) not in out and (x-1,y+s) in out and (x+1,y+s) in out: cut_.append((x,y)); break
        for v in cut_: out.pop(v,None)
        add={}
        for (x,y) in {(x+a,y+b) for x,y in out for a,b in N4}-set(out):
            if sum((x+a,y+b) in out for a,b in N4)>=3: c=[out[v] for v in ((x-1,y),(x+1,y),(x,y+1),(x,y-1)) if v in out]; add[x,y]=sorted(c,key=lum)[(len(c)-1)//2]
        out.update(add)
        if not cut_ and not add: break
    for g in comps(out)[1:]:
        if len(g)<=12:
            for v in g: out.pop(v,None)
    return out
def flow(S,f):
    """every place takes the pixel carried there, f(x, y) -> (dx, dy): first whole rows, then whole columns, so that no line tears"""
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
def finish(C,bare=(),line='030304',hole=8):
    """pinholes closed, one dark line round what has none of its own, no crumbs, the sole on a dark line"""
    C={v:c for v,c in C.items() if 0<=v[0]<128 and 0<=v[1]<128}; free={(x,y) for x in range(-1,129) for y in range(-1,129)}-set(C)
    for g in comps(free,N4)[1:]:
        if len(g)<=hole:
            for v in g:
                n=[C[v[0]+a,v[1]+b] for a,b in N8 if (v[0]+a,v[1]+b) in C]; C[v]=sorted(n,key=lum)[len(n)//4] if n else K
    for (x,y) in [v for v in C if v not in bare and lum(C[v])>26]:
        for a,b in N4:
            v=(x+a,y+b)
            if 0<=v[0]<128 and 0<=v[1]<128 and v not in C: C[v]=H(line)
    for _ in range(2):                               # no dark spur that stands out of the line by itself
        for v in [v for v in C if v not in bare and lum(C[v])<16 and sum((v[0]+a,v[1]+b) in C for a,b in N4)<=1 and sum((v[0]+a,v[1]+b) in C for a,b in N8)<=3]: C.pop(v)
    for g in comps(C)[1:]:
        if len(g)<8:
            for v in g: C.pop(v)
    return C
