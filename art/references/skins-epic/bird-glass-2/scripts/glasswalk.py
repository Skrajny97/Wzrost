# glasswalk.py: the walk of Żywy Witraż, him: legs from PixelLab's walk, everything above one drawing for each part that only moves, leans or swings; glass is stiff, so blades and coat turn as wholes
import math,sys
from walklib import *
import glasslayers,glasslegs,blades,arms_done
from birdwalk import islands,finish,swing
OFF=(-2,1); P=glasslayers.parts(); LEG=glasslegs.legs(); BL=blades.fan(); ORDER=[n for n,*_ in blades.FAN]; A=arms_done.glass(); SH=(58.4,44.0)
D=(4,2,-1,-2,0,0,0,1)
AMP=dict(g8=1.0,g9=3.0,g7=2.2,g1=3.4,g6=1.5,g2=3.0,g5=1.9,g3=2.7,g4=2.3); LAG=dict(g8=0,g9=.8,g7=.4,g1=1.0,g6=.05,g2=.75,g5=.15,g3=.5,g4=.3)
def near_leg(k): t=lambda y:max(0,min(1,(y-80)/38)); return lean(LEG[k%8],lambda y:round(D[k%8]*t(y)))
def far(c): return c if lum(c)<9 else (int(c[0]*.56+3),int(c[1]*.5+1),int(c[2]*.62+8),255)
def far_leg(k): return move({v:far(c) for v,c in near_leg(k+4).items()},1,0)
def blade(n,k):
    a,E=BL[n]; S={**E,**a}; ty=blades.TIP[n][1]; dy=RISE[int(k-round(LAG[n]*.7))%8]; return move(lean(S,lambda y:-round(AMP[n]*max(0,(y-52)/(ty-52))*swing(k,LAG[n]))),OFF[0],OFF[1]+dy)
TAG={}
def frame(k,cloak=True):
    C={}; T={}; dy=OFF[1]+RISE[k]; ox=OFF[0]; kf=(k+4)%8
    def lay(S,name):
        for v,c in S.items(): C[v]=c; T[v]=name
    if kf in (3,4,5): lay({v:far(c) if not(c[0]>c[2]+22 and lum(c)>110) else (int(c[0]*.6),int(c[1]*.56),int(c[2]*.56),255) for v,c in A.turn(kf,(SH[0]+4,SH[1])).items()},'far-arm')
    ins=lean(move(P['inside'],ox,dy),lambda y:round(1.2*max(0,(y-72)/36)*COS(k,.35))); lay({v:c for v,c in ins.items() if v[1]<=100},'coat-inside')
    lay(far_leg(k),'far-leg')
    lay(lean(move(P['farp'],ox,dy),lambda y:round(-3.0*max(0,(y-72)/38)**1.1*COS(k,.35)+1.2*max(0,(y-72)/38)*swing(k,.2))),'coat-far-panel')
    if cloak: lay(move(lean(P['lining'],lambda y:-round(1.4*max(0,(y-52)/56)*swing(k,.1))),ox,dy),'cloak-lining')
    for n in ORDER if cloak else (): lay(blade(n,k),'cloak-blade-'+n[1])
    lay(near_leg(k),'near-leg')
    lay(lean(move(P['strip'],ox,dy),lambda y:round(5.0*max(0,(y-72)/30)**1.15*swing(k,.12))),'coat-front-strip')
    lay(lean(move(P['coat'],ox,dy),lambda y:round(3.0*max(0,(y-72)/38)**1.15*COS(k,.35))),'coat')
    lay({v:c for v,c in move(P['torso'],ox,dy).items() if v not in move(P['breast'],ox,dy)},'trunk'); lay(move(P['breast'],ox,dy),'breast'); lay(move(P['fpaul'],ox+round(.9*COS(k)),dy),'far-pauldron')
    hx,hy=glasslayers.HEAD_AT; lay(move(P['neck'],ox,dy),'neck'); lay(move(P['collar'],ox,dy),'collar')
    lay(A.turn(k,SH),'near-arm'); lay(move(P['paul'],ox-round(1.6*COS(k)),dy),'pauldron')
    lay(move(P['crown'],ox+hx,dy+hy),'crown'); lay(move(P['head'],ox+hx,dy+hy),'head')
    TAG[k]=T; im=finish(C,{v for v in move(P['crown'],ox+hx,dy+hy)}|{v for v,c in move(P['paul'],ox-round(1.6*COS(k)),dy).items() if lum(c)<44},'0a0306'); islands(im,T); return im
if __name__=='__main__':
    from row import row
    F=[frame(k) for k in range(8)]
    for k,f in enumerate(F): f.save(f'w-gm-{k+1}.png')
    print(row(F,(0,0,108,126),'v1.png',4,6),[f.getbbox() for f in F])
    r=[]
    for k in range(8):
        L=near_leg(k); ys=max(y for x,y in L); X=[x for x,y in L if y>=ys-1]; r.append((ys,min(X),max(X)))
    print(r)
WHOLE={**{f'cloak-blade-{n[1]}':{**BL[n][1],**BL[n][0]} for n in ORDER},'near-arm':A.src}
