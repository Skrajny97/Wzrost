# swwalk.py: the walk of the System, her: his wing and cloak behind her long black hair, slim legs out of PixelLab's walk of Ptak, her, in graphite
import sys
from fin import *
import swparts,smlegs
from arm3 import Arm3
from sysdye import dye
OFF=(2,1); P=swparts.parts(); D=(4,2,-1,-2,-1,0,0,2)
LEG=[{v:(K if lum(c)<14 else dye(c,1.18)) for v,c in l.items()} for l in smlegs.bird('birdwlegs','legsw')]
near_leg=lambda k:lean({v:c for v,c in LEG[k%8].items() if v[1]>=70+RISE[k%8]},lambda y:round(D[k%8]*max(0,min(1,(y-80)/38))))
def shade(c,f=.56): return c if lum(c)<9 else (int(c[0]*f),int(c[1]*f+3),int(c[2]*f+4),255)
def far_leg(k): return move({v:shade(c) for v,c in near_leg(k+4).items()},1,0)
HAND={v for v in P['arm'] if v[1]>=75}
A=Arm3(P['arm'],(55,42.6),(53,59.4),(54.4,74),HAND,rest=.5,up=16.4,fo=14.6,back=(-21,-7),mid=(-3,11),front=(18,38)); SH=(56.6,43.8)
FAR=(6,-1); FW={}
for v,c in P['wing'].items():
    l=lum(c)
    if l>9 and v[1]>=27: FW[v]=H('1c5054' if l<120 else '226064' if l<175 else '2a7274')      # its bend stays behind her hair
def wing(S,k,lag,reach=3.0,dx=0,dy=0):
    r=RISE[int(round(k-lag))%8]
    def f(x,y): low=max(0,(y-46)/42); up=max(0,(34-y)/20); return -(reach*low**1.2*swing(k,lag))+1.2*up*swing(k,lag+.4)
    return move(flowx(S,f),OFF[0]+dx,OFF[1]+r+dy)
def cape(k): return move(flowx(stretch(P['cape'],RISE[k],60,112),lambda x,y:-3.4*max(0,(y-58)/54)**1.3*swing(k,.5+.5*max(0,(56-x)/40))),OFF[0],OFF[1])
def hair(k):
    def f(x,y):
        u=max(0,min(1.0,((58-x)*.8+(y-26)*.45)/36)); late=(-1+math.cos(math.pi*(k-1.5*u)/2))*(1-.1*u)-RISE[k]; return 1.4*u**1.4*math.cos(2*math.pi*k/8-2.6*u),late+2.4*u**1.2*math.sin(2*math.pi*k/8-3.2*u+.4)
    return whole(tidy(flow(P['hair'],f)))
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
    if cloak: lay(cape(k),'cape')
    lay(far_leg(k),'far-leg')
    lay(lean(move(stretch(P['farhip'],RISE[k],69,88),ox,oy),lambda y:round(-1.6*max(0,(y-70)/18)**1.1*back)),'far-hip-plate')
    lay(near_leg(k),'near-leg')
    if cloak: lay(wing(P['wing'],k,.3),'wing')
    lay(move(P['trunk'],ox,dy),'trunk')
    lay(lean(move(stretch(P['hip'],RISE[k],69,90),ox,oy),lambda y:round(1.9*max(0,(y-70)/20)**1.1*back)),'hip-plate')
    H_=move(hair(k),ox,dy); lay(H_,'hair')
    lay(lined(A.turn(k,SH),set(C)),'near-arm')
    lay(move(P['head'],ox,dy),'head')
    lay(lined(move(P['shoulder'],ox-round(1.4*COS(k)),dy),set(C)),'near-shoulder')
    pinholes(C,T); TAG[k]=T; bare={v for v in C if T[v]=='wing' and swparts.light(C[v])}
    return finish(C,bare)
if __name__=='__main__':
    from row import row
    F=[frame(k) for k in range(8)]
    for k,f in enumerate(F): f.save(f'w-sw-{k+1}.png')
    print(row(F,(8,8,100,126),'a.png',4,5),[f.getbbox() for f in F])
