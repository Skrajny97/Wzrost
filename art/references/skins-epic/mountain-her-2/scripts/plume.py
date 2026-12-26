# plume.py: one peacock feather drawn the way the portrait draws it: dark quill, slanted barbs in clear clusters, violet blue eye in a golden ring, slits in the rounded end; complete by itself, so that every feather can move on its own
import math
from lib import *
from feather import bez,width
GREEN=[(0,'072a33'),(.14,'0b342a'),(.26,'0d4f48'),(.40,'176b57'),(.54,'1c8c6c'),(.66,'2ba66b'),(.78,'5ba252'),(.90,'74c178'),(1,'82ca71')]
STEP=('072a33','0b433c','0d4f48','175c4b','176b57','1a7b61','1c8c6c','20996a','2ba66b','45ad63','5ba252','74c178','82ca71','a3d880')
def coords(P,w):
    """for every pixel of the feather: u along it, v across it (-1 … 1), d in pixels, the half width there"""
    N=300; C=[bez(P,i/N) for i in range(N+1)]; L=[0]
    for a,b in zip(C,C[1:]): L.append(L[-1]+math.dist(a,b))
    xs=[c[0] for c in C]; ys=[c[1] for c in C]; out={}
    for y in range(int(min(ys)-w-2),int(max(ys)+w+3)):
        for x in range(int(min(xs)-w-2),int(max(xs)+w+3)):
            px,py=x+.5,y+.5; i=min(range(0,N+1),key=lambda i:(C[i][0]-px)**2+(C[i][1]-py)**2); u=L[i]/L[-1]; j=min(N-1,i); tx,ty=C[j+1][0]-C[j][0],C[j+1][1]-C[j][1]; n=math.hypot(tx,ty) or 1
            d=((px-C[i][0])*(-ty)+(py-C[i][1])*tx)/n; dist=math.hypot(px-C[i][0],py-C[i][1]); hw=width(u,w)
            if dist<=hw and (0<i<N or abs(abs(d)-dist)<.75): out[x,y]=(u,d/hw,d,hw,L[-1])
    return out
def fine(P,w,tone=0.0,eye=.80,ew=.62,eh=5.3,line='020c06',phase=0.0,gold=1.0):
    """tone: how much darker (-) or lighter (+) the feather is, in steps of the palette"""
    G=coords(P,w); out={}
    for v,(u,a,d,hw,L) in G.items():
        s=u*L; base=1.2+10.6*max(0,min(1,(u-.10)/.72))**.92; e=math.hypot(a/ew,(s-eye*L)/eh)
        barb=(s-abs(d)*1.05+phase)%4.0; k=base+tone
        k+= .9 if a<-.15 else -.35 if a>.45 else .25
        if barb<1.25: k-=2.1
        elif barb>3.0: k+=.6
        if abs(d)<.62 and u<eye-eh/L*1.25: k=min(k-2.6,4.2+tone*.5)                 # the quill
        if u>eye+eh/L*1.28 and hw>1.6:                               # the fringe of the end: slits
            k=base+tone+(.8 if round(d+60)%2 else -2.4)
        c=H(STEP[max(0,min(len(STEP)-1,round(k)))])
        if e<=1.34:                                 # the eye
            q=math.hypot((a+.10)/ew,(s-eye*L-.4)/eh)
            c=H('ded08c' if (a<.1) else 'c9a24e') if e>1.0 else H('6b7cdb') if q>.60 else H('2f2a6a')
            if e<=1.0 and q>.60 and (a>.28 or s>eye*L+eh*.55): c=H('5a62bd')
            if e<=1.0 and q>.60 and a<-.2 and s<eye*L-eh*.2: c=H('8f9cf0')
            if tone<0: f=1+tone*.085; c=tuple(int(t*f) for t in c[:3])+(255,)
        out[v]=c
    E={}
    for x,y in out:
        for a,b in N4:
            if (x+a,y+b) not in out: E[x+a,y+b]=H(line)
    return out,E
FAN=[('far',[(48.4,52),(42.4,74),(12,96)],5.6,-3.4,.78),('near leg',[(52,56),(55,84),(53,107)],4.8,-4.4,.80),('4',[(48.4,51),(44,78),(16.6,108)],6.0,-1.3,.79),('5',[(50.6,51),(52,86),(46.4,118)],6.0,-1.6,.80),('3',[(48.8,51),(46.4,82),(25,116.6)],6.3,-.5,.80),('2',[(49.6,51),(49.2,84),(36.4,121)],6.4,.2,.81)]
if __name__=='__main__':
    from row import row
    import bird_cloak as bc
    b=load('bm-b3.png'); q=b.copy().load(); im=Image.new('RGBA',(128,128),CL); p=im.load(); bc.cloth(p,bc.VAR['two']['base'])
    for n,P,w,t,e in FAN:
        A,E=fine(P,w,t,e)
        for v,c in E.items(): p[v]=c
        for v,c in A.items(): p[v]=c
    m=Image.open('in/skin2-bird-male-b-mask.png').load(); O=b.copy(); r=O.load()
    for y in range(44,128):
        for x in range(0,62):
            if m[x,y]: r[x,y]=p[x,y]
    O.save('v-fine.png'); print(row(['bm-b3.png',O],(4,2,90,126),'v1.png',2,11)); print(row(['bm-b3.png',O,'p-bird-flip.png'],(4,2,100,126),'v2.png',3,5))
