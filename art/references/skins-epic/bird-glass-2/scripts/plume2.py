# plume2.py: the six feathers of the cloak, each a complete drawing of its own: a clear lighter shaft, slanted barbs in two tones on both sides, light on the upper side; the eyes are PixelLab's own (bm-b3)
import math
from lib import *
from plume import coords
from dye_bird import TF,near
STEP=('04161a','072a33','0b342a','0b433c','0d4f48','175c4b','176b57','1a7b61','1c8c6c','20996a','2ba66b','45b069','5fbd6d','74c178','82ca71','9fd982','bfe89c')
PER=4.0
def st(k): return H(STEP[max(0,min(len(STEP)-1,round(k)))])
# name, curve, half width, tone, contrast of the barbs, where the eye lies along it
FAN=[('f1',[(48.4,52),(42.4,74),(12,96)],5.6,-2.7,.6,.78),('f6',[(52,56),(55,84),(53,107)],4.8,-4.0,.5,.80),('f2',[(48.4,51),(44,78),(16.6,108)],6.0,-.7,.9,.79),('f5',[(50.6,51),(52,86),(46.4,118)],6.0,-1.3,.8,.80),('f3',[(48.8,51),(46.4,82),(25,116.6)],6.3,.3,1.0,.80),('f4',[(49.6,51),(49.2,84),(36.4,121)],6.4,1.2,1.0,.81)]
CLOTH=[(47.4,50),(58,50),(58,70),(58,92),(54,102),(49,109),(40,106),(28,98),(21,94),(37,74),(45,60)]
EYES=load('bm-b3.png').load()
violet=lambda c:c[2]>c[1]+12 and c[2]>60
def own_eye(G,L,eye):
    """the pixels of PixelLab's eye that lie in this feather: violet, indigo and the golden ring"""
    out={}
    for v,(u,a,d,hw,_) in G.items():
        s=(u-eye)*L
        if abs(s)>8 or math.hypot(a/.92,s/7.4)>1: continue
        c=EYES[v]
        if c[3] and (violet(c) or c[0]>c[1]-4 and c[0]>c[2]+34 and lum(c)>58): out[v]=c
    return out
def one(P,w,tone,con,eye,line='020c06'):
    G=coords(P,w); L=next(iter(G.values()))[4]; out={}
    tone_at=lambda t: 1.3+12.0*max(0,min(1,(t-.14)/.66))          # how light the feather is at t
    for v,(u,a,d,hw,_) in G.items():
        s=u*L; q=s-abs(d)*.95; n=math.floor(q/PER); low=(q/PER-n)<.5; k=round(tone_at((n+.5)*PER/L)+tone)      # one pair of barbs, light and dark, has one light
        if u>eye+.055: q=abs(d)+s*.42; low=(q%3.0)<1.2; k=round(tone_at(u)+tone)-1       # the barbs spread in the rounded end
        dark=round(1+con) if u>.40 else 1
        if low and u>.24: k-=dark
        if a>.62 and hw>2.2 or a<-.82 and hw>2.2: k-=1
        if abs(d)<.62: k=round(tone_at(u)+tone)+(3 if u>.2 else 1)      # the shaft
        out[v]=st(k)
    e=own_eye(G,L,eye); out.update(e)
    E={}
    for x,y in out:
        for i,j in N4:
            if (x+i,y+j) not in out: E[x+i,y+j]=H('07201f' if G[x,y][0]<.34 else line)
    return out,E,e
def fan(): return {n:one(P,w,t,c,e) for n,P,w,t,c,e in FAN}
if __name__=='__main__':
    from row import row
    import bird_cloak as bc, birdfin
    F=fan(); im=Image.new('RGBA',(128,128),CL); p=im.load(); bc.cloth(p,CLOTH)
    for n,_,_,_,_,_ in FAN:
        A,E,e=F[n]; print(n,len(A),len(e))
        for v,c in {**E,**A}.items(): p[v]=c
    b=load('bm-fin.png'); r=b.load(); o=b.copy(); q=o.load(); m=Image.open('in/skin2-bird-male-b-mask.png').load()
    for y in range(44,128):
        for x in range(0,62):
            if m[x,y]: q[x,y]=p[x,y]
    o.save('v-fine.png'); print(row([b,o],(4,40,64,126),'v1.png',2,16)); print(row(['p-bird-flip.png',b,o],(4,2,100,126),'v2.png',3,5))
