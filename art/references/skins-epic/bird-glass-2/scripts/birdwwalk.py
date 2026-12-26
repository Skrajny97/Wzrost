# birdwwalk.py: the walk of Ptak z Wyraju, her: legs from PixelLab's walk, everything above one drawing for each part that only moves, leans or waves
import math,sys
from walklib import *
import birdwlayers,birdwlegs,plumew
from birdwalk import finish,islands,swing,far
OFF=(0,2)                                         # her drawing stands where the men's third frame stands
P=birdwlayers.parts(); LEG=birdwlegs.legsw(); FE=plumew.fan(); ORDER=[n for n,*_ in plumew.FANW]
D=(4,2,-1,-2,-1,0,0,2)
AMP=dict(w1=3.8,w5=1.3,w2=3.3,w3=2.8,w4=2.3); LAG=dict(w4=.15,w5=.0,w3=.45,w2=.75,w1=1.05); TIP=plumew.TIPW
CLOTH=poly([(51,45),(57,45),(57.6,72),(56,92),(51,101),(45,104),(36,101),(27,94),(21,87),(36,70),(44,58),(48,50)])
def cloth():
    out={}
    for x,y in CLOTH: q=(x+(y-50)*.34)%5.4; out[x,y]=H('0b342a' if q<1.2 and y>60 else '061a1c' if q>3.9 else '072a33')
    return out
CLOTHS=cloth()
def near_leg(k): t=lambda y:max(0,min(1,(y-80)/38)); return lean({v:c for v,c in LEG[k%8].items() if v[1]>=70+RISE[k%8]},lambda y:round(D[k%8]*t(y)))
def far_leg(k): return move({v:far(c) for v,c in near_leg(k+4).items()},1,0)
rise=lambda t:-1+math.cos(math.pi*t/2)            # the same rise as RISE, for any moment
def feather(n,k):
    A,E=FE[n]; S={**E,**A}; top,tip=50,TIP[n][1]; dy=RISE[int(k-round(LAG[n]*.9))%8]; f=lambda y:-round(AMP[n]*max(0,(y-top)/(tip-top))**1.25*swing(k,LAG[n])); return move(lean(S,f),OFF[0],OFF[1]+dy)
def plume(k):
    def f(x,y):
        u=max(0,min(1.0,(68-x)/36+max(0,y-20)/70)); r=-1.8*u**1.2*math.cos(math.pi*(k-1.0*u)/2)+1.2*u**1.3*math.sin(2*math.pi*k/8-2.4*u); return -.8*u*math.cos(math.pi*(k-1.2*u)/2),r
    return tidy(flow(P['plume'],f))
def hair(k):
    """the hair hangs on the head; every place further back follows a little later, and one long wave runs from the roots to the tips"""
    def f(x,y):
        u=max(0,min(1.0,((60-x)*.86+(y-30)*.42)/47)); late=rise(k-1.7*u)*(1-.15*u)-RISE[k]; w=3.1*u**1.15*math.sin(2*math.pi*k/8-3.9*u+.6); return 1.3*u**1.4*math.cos(2*math.pi*k/8-3.0*u),late+w
    return tidy(flow(P['hair'],f))
ARM=Arm(P['arm'],birdwlayers.S,birdwlayers.E,birdwlayers.W,back=(-20,-6),mid=(-3,10),front=(17,34)); ARM.UP=16.2; ARM.FO=16.7
FARARM=Arm(P['arm'],birdwlayers.S,birdwlayers.E,birdwlayers.W,back=(-20,-6),mid=(-2,14),front=(20,43)); FARARM.UP=16.2; FARARM.FO=16.7
SH=(birdwlayers.S[0]+OFF[0],birdwlayers.S[1]+OFF[1]); HEAD=(0,0)
TAG={}
def frame(k,cloak=True):
    C={}; T={}; dy=OFF[1]+RISE[k]; ox=OFF[0]; kf=(k+4)%8
    def lay(S,name):
        for v,c in S.items(): C[v]=c; T[v]=name
    if kf in (3,4,5): lay(dim(FARARM.turn(kf,(SH[0]+6,SH[1])),.56,1.05),'far-arm')
    lay(far_leg(k),'far-leg')
    if cloak: lay(move(lean(CLOTHS,lambda y:-round(1.1*max(0,(y-50)/50)*swing(k,.1))),ox,dy),'cloak-lining')
    for n in ORDER if cloak else (): lay(feather(n,k),'cloak-feather-'+n[1])
    lay(lean(move(stretch(P['farhip'],RISE[k],67,84),ox,OFF[1]),lambda y:round(-1.6*max(0,(y-68)/16)**1.1*COS(k,.35))),'far-hip-plate')
    lay(near_leg(k),'near-leg')
    lay(move(P['torso'],ox,dy),'trunk'); lay(move(P['farm'],ox+round(.9*COS(k)),dy),'far-shoulder')
    lay(lean(move(stretch(P['hip'],RISE[k],67,85),ox,OFF[1]),lambda y:round(1.9*max(0,(y-68)/17)**1.1*COS(k,.35))),'hip-plate')
    hx,hy=HEAD
    lay(move(P['neck'],ox,dy),'neck'); lay(lean(move(P['lock2'],ox,dy),lambda y:round(1.0*max(0,(y-40)/10)*swing(k,.6))),'front-lock-2')
    PL_=move(plume(k),ox+hx,dy+hy+1); low={}
    for x,y in PL_: low[x]=max(low.get(x,0),y)
    H_={v:c for v,c in move(hair(k),ox+hx,dy+hy).items() if v[1]>low.get(v[0],0)}      # no strand looks out between the feathers of the plume
    lay(H_,'hair')
    lay(ARM.turn(k,SH),'near-arm')
    lay(move(P['mantle'],ox-round(1.2*COS(k)),dy),'near-shoulder')
    lay(lean(move(P['lock'],ox,dy),lambda y:-round(1.3*max(0,(y-40)/14)*swing(k,.8))),'front-lock')
    lay(PL_,'plume'); lay(move(P['mask'],ox+hx,dy+hy),'head')
    TAG[k]=T; im=finish(C,{v for v in H_ if T.get(v)=='hair'}); islands(im,T); return im
if __name__=='__main__':
    from row import row
    F=[frame(k) for k in range(8)]
    for k,f in enumerate(F): f.save(f'w-bf-{k+1}.png')
    print(row(F,(0,0,100,126),'v1.png',4,6),[f.getbbox() for f in F])
WHOLE={**{f'cloak-feather-{n[1]}':{**FE[n][1],**FE[n][0]} for n in ORDER},'cloak-lining':CLOTHS,'near-arm':ARM.src}
