# legs.py: the wide pleated trousers and the boots. One drawing of each for all eight pictures: every row of the trouser leg is laid between a back and a front edge that follow hip, knee and ankle, so each pleat stays one unbroken line; the boot is one drawing that only turns
import math
from lib import *
import sprite
from pose import *
def smooth(t): t=max(0,min(1,t)); return t*t*(3-2*t)
def curve(P,y):
    """x at row y along points, rounded at the joints (monotone in y)"""
    if y<=P[0][1]: return P[0][0]
    for i,((x0,y0),(x1,y1)) in enumerate(zip(P,P[1:])):
        if y<=y1:
            t=(y-y0)/(y1-y0)
            m=lambda j:(P[j+1][0]-P[j-1][0])/(P[j+1][1]-P[j-1][1]) if 0<j<len(P)-1 else (P[1][0]-P[0][0])/(P[1][1]-P[0][1]) if j==0 else (P[-1][0]-P[-2][0])/(P[-1][1]-P[-2][1])
            h=y1-y0; a,b=m(i)*h,m(i+1)*h; return (2*t**3-3*t*t+1)*x0+(t**3-2*t*t+t)*a+(-2*t**3+3*t*t)*x1+(t**3-t*t)*b
    return P[-1][0]
def shape(k):
    """back edge, front edge, hem corners of the near trouser leg in picture k"""
    h,n,a=leg(k); tilt=max(0,min(1,(n[0]-a[0]-2)/16)); v=(ankle(k+1)[0]-ankle(k-1)[0])/2; lag=-v*.10                 # the cloth is a little late
    yb=a[1]+2.6-5.0*tilt; yf=a[1]+2.6+2.4*tilt
    hb=(a[0]-10.6+lag-1.0*tilt,yb); hf=(a[0]+11.4+lag+3.0*tilt,yf)
    B=[(51.6,62+RISE[k%8]),(51.4,72+RISE[k%8]),(min(51.4+.45*(hb[0]-51.4),n[0]-9.5),n[1]+2),hb]
    F=[(70.0,62+RISE[k%8]),(70.6,71+RISE[k%8]),(max(n[0]+5.6,70.6+.45*(hf[0]-70.6)),n[1]-1),hf]
    return B,F,hb,hf
PLEAT=(.0,.20,.47,.79,1.0)                       # where the valleys between the four broad pleats lie, from the back to the front (PixelLab's own)
def trouser(k,tone=None,top=62):
    B,F,hb,hf=shape(k); out={}; low={}
    for x in range(int(hb[0])-2,int(hf[0])+3):
        t=max(0,min(1,(x+.5-hb[0])/(hf[0]-hb[0]))); low[x]=hb[1]+(hf[1]-hb[1])*smooth(t)
    for y in range(top+RISE[k%8],int(max(hb[1],hf[1]))+3):
        b,f=curve(B,y+.5),curve(F,y+.5)
        if y+.5>hb[1]: b=max(b,hb[0])
        V=[b+u*(f-b) for u in PLEAT]
        for x in range(math.floor(b),math.floor(f)+1):
            c=x+.5; i_=max([j for j in range(len(V)-1) if V[j]<=c] or [0]); w_=(c-V[i_])/max(.01,V[i_+1]-V[i_])
            if y>low.get(x,low[min(low)] if x<min(low) else low[max(low)])+1.15*math.sin(math.pi*max(0,min(1,w_)))-.75: continue       # every pleat ends in its own shallow bow
            if x==math.floor(b) or x==math.floor(f) or any(x==math.floor(v) for v in V[1:-1]): out[x,y]=K; continue
            i=max(j for j in range(len(V)-1) if V[j]<=c); w=(c-V[i])/(V[i+1]-V[i])
            out[x,y]=(tone or flat)(i,w,(y-top-RISE[k%8])/(max(hb[1],hf[1])-top))
    for v in [v for v in out if (v[0],v[1]+1) not in out]: out[v]=K
    return out
INK=dict(a='0e0e11',b='141417',c='1b1a1c',d='212123',e='2a2a2c',f='32302f')
BAND=(((.45,'b'),(.85,'c'),(1,'b')),((.28,'b'),(.50,'c'),(.86,'d'),(1,'b')),((.14,'c'),(.46,'d'),(.66,'e'),(.86,'d'),(1,'b')),((.30,'d'),(.72,'f'),(1,'d')))
def flat(i,w,t):
    return H(INK[next(h for m,h in BAND[i] if w<=m)])
# the boot
def boot_still():
    s=cut(dic('b-3.png'),[(72,115),(92,115),(92,124),(72,124)]); s={v:c for v,c in s.items() if not (v[1]<117 and v[0]>83)}
    x0=min(x for x,y in s if y>=121); y0=max(y for _,y in s); s=move(s,-x0,-y0)
    for y in range(-20,-6):                          # the shaft goes on up under the hem
        for x in range(0,12): s.setdefault((x,y),K if x in (0,11) else H('212123' if 5<x<9 else '121215'))
    return s
BOOT=boot_still()
def boot(k):
    (x,y),a=HEEL[k%8],TURN[k%8]; x,y=round(x),round(y)-1
    return move(BOOT,x,y) if not a else sprite.turn(BOOT,(0,0),-a,(x,y))
def near(k,tone=None): b=boot(k); t=trouser(k,tone); return {**b,**t}
def far(k,f=.62): return {(x+2,y):(c if lum(c)<9 else tuple(int(v*f) for v in c[:3])+(255,)) for (x,y),c in near(k+4).items()}
