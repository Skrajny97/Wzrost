# arm3.py: the arm of walklib.py with a third joint: the hand follows only a part of the forearm's turn and so hangs relaxed from the wrist
from walklib import *
class Arm3(Arm):
    def __init__(a,src,S,E,W,hand,rest=.35,up=19,fo=17,**k): super().__init__(src,S,E,W,**k); a.H=set(hand); a.rest=rest; a.UP,a.FO=up,fo
    def turn(a,k,s,n=6,bones=None):
        S0,E0,W0=a.S,a.E,a.W; S,E,W=bones or a.bones(k,s); ang=lambda p,q:math.atan2(q[0]-p[0],q[1]-p[1]); r1=ang(S,E)-ang(S0,E0); r2=ang(E,W)-ang(E0,W0); V={}; ux,uy=E0[0]-S0[0],E0[1]-S0[1]; L=math.hypot(ux,uy)
        rot=lambda p,c,r,t:(t[0]+(p[0]-c[0])*math.cos(r)+(p[1]-c[1])*math.sin(r),t[1]-(p[0]-c[0])*math.sin(r)+(p[1]-c[1])*math.cos(r)); Wn=rot(W0,E0,r2,E)
        for (x,y),c in a.src.items():
            hand=(x,y) in a.H
            for i in range(n):
                for j in range(n):
                    q=(x+(i+.5)/n,y+(j+.5)/n)
                    if hand: t=rot(q,W0,r2*a.rest,Wn)
                    else: u=((q[0]-S0[0])*ux+(q[1]-S0[1])*uy)/L-L; w=max(0,min(1,(u+3.5)/7)); w=w*w*(3-2*w); a1=rot(q,S0,r1,S); a2=rot(q,E0,r2,E); t=(a1[0]*(1-w)+a2[0]*w,a1[1]*(1-w)+a2[1]*w)
                    v=(math.floor(t[0]),math.floor(t[1])); V.setdefault(v,{}); V[v][c]=V[v].get(c,0)+1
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
