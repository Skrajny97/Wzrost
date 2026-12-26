# walker.py: the walk put together from layers, one drawing per layer for all eight frames, so that nothing can flicker. Layers only shift, lean, turn (sprite.turn) or wave
import math
from PIL import Image
from lib import *
import sprite
RISE=(0,-1,-2,-1)*2; AWAY=(1,.5,0,.5)*2; COS=lambda k,l=0:math.cos(math.pi*k/4-l)
def move(D,dx,dy=0): return {(x+dx,y+dy):c for (x,y),c in D.items()} if dx or dy else dict(D)
def lean(D,f): return {(x+f(y),y):c for (x,y),c in D.items()}
def stretch(D,dy,y0,y1):
    """the upper end rises by dy, the lower end stays: whole rows, one doubled for every pixel"""
    if not dy: return dict(D)
    R={}
    for (x,y),c in D.items(): R.setdefault(y,{})[x]=c
    lo,hi=min(R),max(R); out={}
    for Y in range(lo+min(dy,0),hi+1+max(dy,0)):
        t=max(0,min(1,(Y-y0)/(y1-y0))); y=round(Y-dy*(1-t))
        for x,c in R.get(y,{}).items(): out[x,Y]=c
    return out
def dim(D,f=.7,b=1.04): return {v:(int(c[0]*f),int(c[1]*f),min(255,int(c[2]*f*b)),255) if lum(c)>6 else c for v,c in D.items()}
# ---- the arm: two stiff parts on the pendulum of arm.py (hand on a cosine)
UP,FO=19,17
def pt(p,a,l): a=math.radians(a); return p[0]+l*math.sin(a),p[1]+l*math.cos(a)
class Arm:
    def __init__(s,upper,fore,S,E,W,back=(-26,-9),mid=(-3,13),front=(24,47),up=None,fo=None,over='upper',sway=1.6):
        s.u,s.f,s.S,s.E,s.W,s.B,s.M,s.F,s.over,s.sway=upper,fore,S,E,W,back,mid,front,over,sway; d=lambda a,b:math.hypot(a[0]-b[0],a[1]-b[1]); s.up=up or d(S,E); s.fo=fo or d(E,W); g=lambda a,b:math.degrees(math.atan2(b[0]-a[0],b[1]-a[1])); s.a0,s.b0=g(S,E),g(E,W); s.cache={}
    def angles(s,t):
        a,b,u=(s.B,s.M,t*2) if t<.5 else (s.M,s.F,t*2-1); return tuple(p+(q-p)*u for p,q in zip(a,b))
    def bones(s,k,S):
        S=(S[0]-s.sway*COS(k),S[1]+RISE[k%8]); f=lambda t:pt(pt(S,s.angles(t)[0],s.up),s.angles(t)[1],s.fo)[0]; x0,x1=f(0),f(1); want=(x0+x1)/2-(x1-x0)/2*COS(k); lo,hi=0,1
        for _ in range(40): m=(lo+hi)/2; lo,hi=(m,hi) if f(m)<want else (lo,m)
        a=s.angles(lo); E=pt(S,a[0],s.up); return S,E,pt(E,a[1],s.fo),a
    def pose(s,k,S):
        """k and 8-k are the same place of the pendulum and the same picture"""
        k=min(k%8,8-k%8); q=(k,S)
        if q not in s.cache:
            S1,E1,W1,a=s.bones(k,S); r=lambda p:(round(p[0]*2)/2,round(p[1]*2)/2); U=sprite.turn(s.u,s.S,a[0]-s.a0,r(S1)); F=sprite.turn(s.f,s.E,a[1]-s.b0,r(E1)); s.cache[q]={**F,**U} if s.over=='upper' else {**U,**F}
        return dict(s.cache[q])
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
    return G
def finish(C,bare=(),fill=lambda x,y:(12,12,29,255),sole=True,least=9,hole=8,line=24):
    """bare: places without a line of their own (hair, antennae, foam). No pinholes, a dark line round every open light edge, no crumbs, the soles on a dark line"""
    C={v:c for v,c in C.items() if 0<=v[0]<128 and 0<=v[1]<128}; bare=set(bare)
    if sole:
        for x in range(20,112):
            ys=[y for y in range(112,126) if (x,y) in C and (x,y) not in bare]
            if ys and lum(C[x,max(ys)])>22: C[x,max(ys)]=K
    free={(x,y) for x in range(-1,129) for y in range(-1,129)}-set(C); G=comps(free,N4); G.sort(key=len)
    for g in G[:-1]:
        if len(g)<=hole:
            for v in g:
                n=[C[v[0]+a,v[1]+b] for a,b in N8 if (v[0]+a,v[1]+b) in C]; C[v]=sorted(n,key=lum)[len(n)//4] if n else fill(*v)
    for (x,y) in [v for v in C if v not in bare and lum(C[v])>line]:
        for a,b in N4:
            v=(x+a,y+b)
            if 0<=v[0]<128 and 0<=v[1]<128 and v not in C: C[v]=K
    for _ in range(2):
        for v in [v for v in C if v not in bare and lum(C[v])<26 and sum((v[0]+a,v[1]+b) in C for a,b in N4)<=1 and sum((v[0]+a,v[1]+b) in C for a,b in N8)<=3]: C.pop(v)
    for g in comps(C):
        if len(g)<least and not g&bare:
            for v in g: C.pop(v)
    return C
def sheet(F,out):
    W=Image.new('RGBA',(1024,128),CL)
    for k,f in enumerate(F): W.paste(f,(k*128,0))
    W.save(out,optimize=True)
