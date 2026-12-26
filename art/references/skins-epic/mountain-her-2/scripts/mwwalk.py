# mwwalk.py: the walk of Duch Gór, her. Back to front: far arm, deep water, far leg, bright fall, foam and drops, near leg, peak, the whole hair, shelf with icicles, firs, trunk with front plate and hip plate, near arm, neck and head, the mossy rock of the shoulder, the braid
import math,sys
from walklib import *
import mwlayers,mwlegs,mwwater as wa
from birdwalk import finish,islands,swing
P=mwlayers.parts(); LEG=mwlegs.legsm(); OY=3       # two pixels lower than PixelLab drew her: beside him she is a head smaller, not taller
D=(4,2,-1,-4,-1,0,0,2)
rise=lambda t:-1+math.cos(math.pi*t/2)
def near_leg(k): t=lambda y:max(0,min(1,(y-80)/38)); return lean({v:c for v,c in LEG[k%8].items() if v[1]>=70+RISE[k%8]},lambda y:round(D[k%8]*t(y)))
def far(c): return c if lum(c)<9 else (int(c[0]*.66),int(c[1]*.64),int(c[2]*.62),255) if c[0]>c[2]+18 and lum(c)>120 else (int(c[0]*.52),int(c[1]*.56),int(c[2]*.64+4),255)
def far_leg(k): return move({v:far(c) for v,c in near_leg(k+4).items()},1,0)
ARM=Arm(P['arm'],mwlayers.S,mwlayers.E,mwlayers.W,back=(-19,-8),mid=(-3,10),front=(17,34)); ARM.UP=14.7; ARM.FO=15.0
FARARM=Arm(P['arm'],mwlayers.S,mwlayers.E,mwlayers.W,back=(-19,-8),mid=(-2,14),front=(20,43)); FARARM.UP=14.7; FARARM.FO=15.0
SH=(mwlayers.S[0],mwlayers.S[1]+OY)
def hair(k,part='hair'):
    """before the mountain, behind the firs: every place further back follows a little later, one long wave from the head to the tips"""
    def f(x,y):
        u=max(0,min(1.0,((60-x)*.84+(y-22)*.40)/54)); late=rise(k-1.7*u)*(1-.15*u)-RISE[k]; w=2.9*u**1.15*math.sin(2*math.pi*k/8-3.7*u+.6); return 1.2*u**1.4*math.cos(2*math.pi*k/8-3.0*u),late+w
    return tidy(flow(P[part],f))
LAG=lambda k:-round(1.2*math.cos(math.pi*(k-1)/4))                         # the ledge goes with the shoulder, one frame after the arm
BOW=lambda k:round(.9*math.cos(math.pi*(k-3)/4))                           # the tips of the firs, two frames after the ledge
def braid(k): return lean(P['braid'],lambda y:round(1.9*max(0,(y-40)/28)**1.3*math.sin(2*math.pi*k/8-.7-max(0,(y-40)/28)*.8)))
TAG={}
STRAND={}                                         # {frame: {(x, y): (the stripe of the water, rows down from the ledge)}}, for the map of what lives in her
def frame(k,water=True):
    C={}; T={}; dy=OY+RISE[k]; kf=(k+4)%8
    def lay(S,name):
        for v,c in S.items(): C[v]=c; T[v]=name
    if kf in (3,4,5): lay(dim(FARARM.turn(kf,(SH[0]+7,SH[1])),.58,1.08),'far-arm')
    sway=lambda y:-1.2*math.cos(math.pi*(k-1)/4-(y-50)/11)*(1-.25*(y-50)/66)-1.0*max(0,(y-60)/56)*COS(k,.6)
    W={}; F,De=wa.fall(k,sway,y0=50,dy=RISE[k],tell=W); STRAND[k]={(x,y):(n,y-50-RISE[k]) for (x,y),n in W.items()}; fo=wa.foam(k) if water else {}
    if water: lay(De,'fall-deep')
    lay(far_leg(k),'far-leg')
    if water:
        lay(F,'fall-front'); lay(fo,'foam'); lay({v:c for v,c in wa.rim(C,fo).items() if v[1]<123},'foam'); lay({v:c for v,c in wa.drops(k).items() if T.get(v)!='far-leg'},'drops')
    lay(near_leg(k),'near-leg')
    ld=LAG(k); b=BOW(k); lay(move(P['peak'],ld,dy),'peak'); lay(move(hair(k),0,dy),'hair'); lay(move(P['shelf'],ld,dy),'shelf'); lay(move(P['icicles'],ld,dy),'icicles'); lay(lean(move(P['firs'],ld,dy),lambda y:(b if y-dy<34 else 0)),'firs')
    t=COS(k,.25)
    lay(lean(move(P['front'],0,dy),lambda y:round(-1.4*t*max(0,(y-dy-68)/13))),'front-plate'); lay(move(P['trunk'],0,dy),'trunk'); lay(lean(move(P['hip'],0,dy),lambda y:round(1.9*t*max(0,(y-dy-67)/16))),'hip-plate')
    A=ARM.turn(k,SH); lay({v:H('05080c') for v in C if v not in A and T[v] in ('trunk','hip-plate','front-plate') and v[1]>=56 and any(lum(A.get((v[0]+a,v[1]+b_),(0,0,0)))>=30 for a,b_ in N4)},'near-arm')      # a dark line round gauntlet and hand where they lie on steel
    lay(A,'near-arm'); lay(move(P['head'],0,dy),'head'); lay(move(P['rock'],-round(1.2*COS(k)),dy),'boulder'); lay(move(braid(k),0,dy),'braid')
    TAG[k]=T; soft={v for v in C if T[v] in ('head','hair','peak','shelf','icicles','firs','foam','drops','fall-front','fall-deep','braid')}; im=finish(C,soft,'05080c'); return im
if __name__=='__main__':
    from row import row
    F=[frame(k) for k in range(8)]
    for k,f in enumerate(F): f.save(f'w-wf-{k+1}.png')
    print(row(F,(0,0,100,126),'v1.png',4,6),[f.getbbox() for f in F])
_at=lambda S:move(S,0,-(OY+RISE[2]))                                          # the water as it falls in the third frame, in the coordinates of her still drawing
_F,_D=wa.fall(2,lambda y:0,y0=50,dy=RISE[2])
PARTS={'boulder':P['rock'],'head':P['head'],'braid':P['braid'],'hair':P['hair'],'trunk':P['trunk'],'hip-plate':P['hip'],'front-plate':P['front'],'near-arm':ARM.src,'peak':P['peak'],'shelf':P['shelf'],'icicles':P['icicles'],'firs':P['firs'],
       'ledge-without-boulder':{**P['peak'],**P['shelf'],**P['icicles']},'fall-front':_at(_F),'fall-deep':_at(_D),'foam':_at(wa.foam(2)),'drops':_at(wa.drops(2))}
