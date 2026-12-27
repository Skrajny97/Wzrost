# nwwalk.py: the walk of the Narrator, her: his method and his book, her own drawing (nw-a1), the hair in one slow wave from the hood to the tips
import sys
from fin import *
import nwparts,nflegs
from book import book
from arm3 import Arm3
OFF=(0,1); P=nwparts.parts(); LEG=[nflegs.legs(k) for k in range(8)]
HAND={v for v in P['arm'] if v[1]>=74}
A=Arm3(P['arm'],(59.6,43),(59.4,59.6),(61.6,74),HAND,rest=.4,up=16.6,fo=14.6,back=(-22,-8),mid=(-3,11),front=(19,38)); SH=(59.6,44.2)
BOOK=book(58,67)
def hair(k):
    """hangs at the hood's edge; every place further back follows a little later and one long wave runs through it"""
    def f(x,y):
        u=max(0,min(1.0,((61-x)*.8+(y-38)*.5)/33)); late=(-1+math.cos(math.pi*(k-1.5*u)/2))*(1-.1*u)-RISE[k]; return 1.5*u**1.4*math.cos(2*math.pi*k/8-2.6*u),late+2.5*u**1.2*math.sin(2*math.pi*k/8-3.2*u+.4)
    return whole(tidy(flow(P['hairback'],f)))
def lined(S,on,c='050506'):
    out=dict(S)
    for x,y in S:
        for a,b in N4:
            v=(x+a,y+b)
            if v not in S and v in on and lum(S[x,y])>20: out[v]=H(c)
    return out
HAND_=HAND
TAG={}
def frame(k,arm=True,cloak=True):
    C={}; T={}; ox,oy=OFF; dy=oy+RISE[k]; kf=(k+4)%8; back=COS(k,.35); L=LEG[k]
    def lay(S,name):
        for v,c in S.items(): C[v]=c; T[v]=name
    if kf in (3,4,5): lay(dim(A.turn(kf,(SH[0]+5,SH[1])),.66),'far-arm')
    if cloak: lay(lean(move(stretch(P['lining'],RISE[k],52,100),ox,oy),lambda y:-round(3.4*max(0,(y-52)/60)**1.25*swing(k,.35))),'lining')
    if 'far' in L: lay(L['far'],'far-leg')
    lay(lean(move(stretch(P['farfront'],RISE[k],69,96),ox,oy),lambda y:round((3.0*math.sin(min(1,max(0,(y-68)/22))*math.pi/2)) if k in (2,6) else -2.0*max(0,(y-69)/28)**1.1*back)),'far-panel')
    lay(L['near'],'near-leg')
    if k in (2,6): lay({v:c for v,c in lean(move(stretch(P['farfront'],RISE[k],69,96),ox,oy),lambda y:round(3.0*math.sin(min(1,max(0,(y-68)/22))*math.pi/2))).items() if v[1]<93},'far-panel')
    lay(move(P['trunk'],ox,dy),'trunk')
    lay(lean(move(stretch(P['skirt'],RISE[k],69,96),ox,oy),lambda y:round(2.2*max(0,(y-70)/28)**1.15*back)),'near-panel')
    lay(lean(move(BOOK,ox,oy+round(.6*RISE[k])),lambda y:round(1.1*max(0,(y-67)/16)*COS(k,.7))),'book')
    if arm: lay(lined(A.turn(k,SH),set(C)),'near-arm')
    if cloak:
        s=-1.4*COS(k)
        def f(x,y): w=max(0,min(1,(68-x)/12))*max(0,min(1,(74-y)/22)); return s*w-4*max(0,(y-52)/60)**1.25*swing(k)
        lay(flowx(move(stretch(P['outer'],RISE[k],52,100),ox,oy),f),'cloak')
    lay(move(P['throat'],ox,dy),'throat')
    lay(lean(move(P['lock'],ox,dy),lambda y:-round(1.3*max(0,(y-42)/16)**1.1*swing(k,.7))),'lock')
    lay(move(P['head'],ox,dy),'head')
    H_=move(hair(k),ox,dy); face=set(move({v:1 for v in nwparts.FACE},ox,dy)); H_={v:c for v,c in H_.items() if v not in face or v[0]<=66}; lay(H_,'hair')
    pinholes(C,T); TAG[k]=T; im=finish(C,{v for v in C if T[v] in ('hair','lock')}); p=im.load()
    for x in range(128):
        for y in range(123,128): p[x,y]=CL
    return im
if __name__=='__main__':
    from row import row
    F=[frame(k) for k in range(8)]
    for k,f in enumerate(F): f.save(f'w-nw-{k+1}.png')
    print(row(F,(8,14,100,126),'a.png',4,5),[f.getbbox() for f in F])
