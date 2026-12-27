# smwalk.py: the walk of the System, him: the wing of light leans from its root and follows the step a moment later, under it the torn cloak; legs out of PixelLab's walk on the even skeleton
import sys
from fin import *
import smparts,smlegs
from arm3 import Arm3
OFF=(-2,1); P=smparts.parts(); LEG=smlegs.dyed(smlegs.bird('birdlegs')); D=(3,1,-2,-5,-2,0,1,2)
for v in [v for v in P['cape'] if v[1]>=104 and v[0]>=32 and v[0]<44 or v[1]>=113]:      # squares that hang loose under the hem
    if smparts.light(P['cape'][v]) or v[1]>=113: P['cape'].pop(v)
near_leg=lambda k:lean(LEG[k%8],lambda y:round(D[k%8]*max(0,min(1,(y-80)/38))))
def shade(c,f=.56): return c if lum(c)<9 else (int(c[0]*f),int(c[1]*f+3),int(c[2]*f+4),255)
def far_leg(k): return move({v:shade(c) for v,c in near_leg(k+4).items()},1,0)
HAND={v for v in P['arm'] if v[1]>=75}
A=Arm3(P['arm'],(59.4,43),(55.6,60.2),(57.4,74.6),HAND,rest=.5,up=17.4,fo=15.2); SH=(58.4,44.2)
FAR=(6,-1); FW={}
for v,c in P['wing'].items():                     # the other wing, a step further and in the shade
    l=lum(c)
    if l>9: FW[v]=H('1c5054' if l<120 else '226064' if l<175 else '2a7274')
def wing(S,k,lag,reach=3.0,dx=0,dy=0):
    """the wing hangs at its root (54, 44): below it the feathers lean back and follow, the bend above nods a pixel the other way"""
    r=RISE[int(round(k-lag))%8]
    def f(x,y):
        low=max(0,(y-46)/42); up=max(0,(34-y)/20); return -(reach*low**1.2*swing(k,lag))+1.2*up*swing(k,lag+.4)
    return move(flowx(S,f),OFF[0]+dx,OFF[1]+r+dy)
def cape(k):
    return move(flowx(stretch(P['cape'],RISE[k],60,112),lambda x,y:-3.6*max(0,(y-58)/54)**1.3*swing(k,.5+.5*max(0,(60-x)/40))),OFF[0],OFF[1])
def lined(S,on,c='05080b',least=20):
    out=dict(S)
    for x,y in S:
        for a,b in N4:
            v=(x+a,y+b)
            if v not in S and v in on and lum(S[x,y])>least: out[v]=H(c)
    return out
TAG={}
def frame(k,cloak=True):
    C={}; T={}; ox,oy=OFF; dy=oy+RISE[k]; kf=(k+4)%8; back=COS(k,.35)
    def lay(S,name):
        for v,c in S.items(): C[v]=c; T[v]=name
    if cloak: lay(wing(FW,k,.9,2.4,*FAR),'far-wing')
    if kf in (3,4,5): lay({v:shade(c,.6) for v,c in A.turn(kf,(SH[0]+5,SH[1])).items()},'far-arm')
    lay(far_leg(k),'far-leg')
    if cloak: lay(cape(k),'cape')
    lay(far_leg(k),'far-leg')
    lay(lean(move(stretch(P['farhip'],RISE[k],69,88),ox,oy),lambda y:round(-1.8*max(0,(y-70)/18)**1.1*back)),'far-hip-plate')
    lay(near_leg(k),'near-leg')
    if cloak: lay(wing(P['wing'],k,.3),'wing')
    lay(move(P['trunk'],ox,dy),'trunk'); lay(move(P['collar'],ox,dy),'trunk')
    lay(lean(move(stretch(P['hip'],RISE[k],69,90),ox,oy),lambda y:round(2.2*max(0,(y-70)/20)**1.1*back)),'hip-plate')
    lay(lined(A.turn(k,SH),set(C)),'near-arm')
    lay(move(P['head'],ox,dy),'head')
    lay(move(P['shoulder'],ox-round(1.6*COS(k)),dy),'near-shoulder')
    pinholes(C,T); TAG[k]=T; bare={v for v in C if T[v]=='wing' and smparts.light(C[v])}
    im=finish(C,bare); return im
if __name__=='__main__':
    from row import row
    F=[frame(k) for k in range(8)]
    for k,f in enumerate(F): f.save(f'w-sm-{k+1}.png')
    print(row(F,(8,8,100,126),'a.png',4,5),[f.getbbox() for f in F])
