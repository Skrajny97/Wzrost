# seat.py: what the riders are made with: a layer made smaller (every new pixel takes the colour that fills most of its place) and the walk's own upper body, seated, with the near arm wherever it is asked. Riders: 96 x 104, the saddle at (42, 67), the eye 35 px over it, the sole 60 px under the eye, as all accepted ones
import sys
from lib import *
from motion import *
import parts as p, coat as co, legs as l, walk as w, sprite
S_=.7578; MAP=(-7,8); W_,H_=96,104
def scaled(D,s,a,b,need=.45,n=7,like=lambda c:1.0,sy=None):
    """smaller about its point a, laid with a on b"""
    sy=sy or s; X=[x for x,_ in D]; Y=[y for _,y in D]; out={}
    for y in range(int(b[1]+(min(Y)-a[1])*sy)-1,int(b[1]+(max(Y)-a[1])*sy)+3):
        for x in range(int(b[0]+(min(X)-a[0])*s)-1,int(b[0]+(max(X)-a[0])*s)+3):
            C={}
            for i in range(n):
                for j in range(n):
                    c=D.get((math.floor((x+(i+.5)/n-b[0])/s+a[0]),math.floor((y+(j+.5)/n-b[1])/sy+a[1])))
                    if c: C[c]=C.get(c,0)+1
            if sum(C.values())>=need*n*n: out[x,y]=max(C,key=lambda c:C[c]*like(c))
    return out
small=lambda D,**k:scaled(D,S_,(0,0),MAP,**k)
U=5; OX=0
P=w.P
def upper(up=25,fore=95,k=1):
    """layers of the upper body at the walk's size, seated: {name: pixels}"""
    L={}; ox,oy=OX,2+U
    L['trunk']=move(P['trunk'],ox,oy); kn,a,b=P['tassels']; L['knot']=move(kn,ox,oy)
    def wv(x,y):
        u=max(0,min(1.05,((62-x)*.80+(y-24)*.46)/46)); return 1.1*u**1.4*math.cos(2*math.pi*k/8-3.0*u),2.5*u**1.2*math.sin(2*math.pi*k/8-3.6*u+.6)
    L['mane']=move(tidy(flow(P['mane'],wv)),ox,oy+w.LOW)
    S=(w.SH[0]+1+ox,w.SH[1]+U); pt=Arm.pt; E=pt(S,up,w.ARM.up); W=pt(E,fore,w.ARM.fo); L['arm']={v:c[:3]+(255,) for v,c in w.ARM.turn(0,S,bones=(S,E,W)).items()}; L['neck']=move(P['neck'],ox,oy)
    for i,(B,d) in enumerate(zip(P['beads'],(1,2,1,1,1))): L['bead%d'%i]=move(B,ox-(i==1)+(i in (1,2)),oy+d)
    L['mask']=move(P['mask'],ox,oy+w.LOW); return L
