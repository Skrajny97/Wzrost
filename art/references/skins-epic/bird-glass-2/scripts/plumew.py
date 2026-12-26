# plumew.py: the bird woman's cloak: five slimmer feathers drawn like his, the eye of his front feather in every one of them
import math
from lib import *
from plume import coords
import plume2
from plume2 import st,PER
FANW=[('w1',[(49.6,47),(43.6,70),(14,92)],4.9,-2.0,.6,.78),('w2',[(50,46),(45.6,75),(17.4,104)],5.2,-.2,.9,.79),('w5',[(52.6,46),(53.2,83),(46,115)],5.1,-.8,.8,.80),('w3',[(50.6,46),(47.8,79),(25.6,113.4)],5.4,.7,1.0,.80),('w4',[(51.4,46),(50.2,82),(35.8,118.6)],5.5,1.6,1.0,.81)]
_n,_P,_w,_t,_c,_e=next(f for f in plume2.FAN if f[0]=='f4'); _G=coords(_P,_w); _L=next(iter(_G.values()))[4]; _E=plume2.own_eye(_G,_L,_e)
TEX=[((_G[v][0]-_e)*_L,_G[v][2],c) for v,c in _E.items()]
def eye_at(s,d,k):
    b=min(TEX,key=lambda t:(t[0]-s*k)**2+(t[1]-d*k)**2); return b[2] if (b[0]-s*k)**2+(b[1]-d*k)**2<.62 else None
def one(P,w,tone,con,eye,line='020c06'):
    G=coords(P,w); L=next(iter(G.values()))[4]; out={}; tone_at=lambda t:1.3+12.0*max(0,min(1,(t-.14)/.66)); k_=_w/w
    for v,(u,a,d,hw,_) in G.items():
        s=u*L; q=s-abs(d)*.95; n=math.floor(q/PER); low=(q/PER-n)<.5; k=round(tone_at((n+.5)*PER/L)+tone)
        if u>eye+.055: q=abs(d)+s*.42; low=(q%3.0)<1.2; k=round(tone_at(u)+tone)-1
        dark=round(1+con) if u>.40 else 1
        if low and u>.24: k-=dark
        if a>.62 and hw>2.2 or a<-.82 and hw>2.2: k-=1
        if abs(d)<.62: k=round(tone_at(u)+tone)+(3 if u>.2 else 1)
        c=st(k); e=eye_at(s-eye*L,d,k_*1.02) if abs(s-eye*L)<8.5 else None
        if e: f=min(1,1+min(0,tone)*.075); c=(int(e[0]*f),int(e[1]*f),int(e[2]*f),255)
        out[v]=c
    E={}
    for x,y in out:
        for i,j in N4:
            if (x+i,y+j) not in out: E[x+i,y+j]=H('07201f' if G[x,y][0]<.34 else line)
    return out,E
def fan(): return {n:one(P,w,t,c,e) for n,P,w,t,c,e in FANW}
TIPW={n:P[2] for n,P,*_ in FANW}
if __name__=='__main__':
    from row import row
    F=fan(); im=Image.new('RGBA',(128,128),CL); p=im.load()
    for n,*_ in FANW:
        A,E=F[n]
        for v,c in {**E,**A}.items(): p[v]=c
    b=load('bf-a2.png'); r=b.load(); o=im.copy(); q=o.load()
    for y in range(128):
        for x in range(128):
            if r[x,y][3]: q[x,y]=r[x,y]
    print(row([im,o],(0,0,92,126),'v1.png',2,9))
