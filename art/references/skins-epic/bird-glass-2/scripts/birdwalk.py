# birdwalk.py: the walk of Ptak z Wyraju, him: legs from PixelLab's walk, everything above one drawing for each part that only moves, leans or swings
import math,sys
from walklib import *
import birdlayers,birdlegs,plume2
OFF=(-2,1)                                        # from the start drawing to the skeleton
P=birdlayers.parts(); LEG=birdlegs.legs(); FE=plume2.fan(); ORDER=[n for n,*_ in plume2.FAN]
D=(3,1,-2,-5,-2,0,1,2)                            # how far the sole leans so that the standing foot goes with the road: 76, 64, 53, 41
AMP=dict(f1=4.2,f6=1.4,f2=3.7,f5=2.2,f3=3.2,f4=2.8); LAG=dict(f4=.15,f5=.0,f6=.1,f3=.45,f2=.75,f1=1.05); TIP=dict(f1=96,f6=107,f2=108,f5=118,f3=116.6,f4=121)
swing=lambda k,l=0:.5+.5*math.cos(math.pi*(k-l)/2)
CLOTH=poly([(51,43),(58,42),(58.4,70),(58,90),(54,101),(49,108),(40,105),(29,98),(23,93),(38,74),(45,60),(47.6,51.6),(50,49)])
def cloth():
    out={}
    for x,y in CLOTH: q=(x+(y-50)*.34)%5.4; out[x,y]=H('0b342a' if q<1.2 and y>60 else '061a1c' if q>3.9 else '072a33')
    return out
CLOTHS=cloth()
def near_leg(k): t=lambda y:max(0,min(1,(y-80)/38)); return lean(LEG[k%8],lambda y:round(D[k%8]*t(y)))
def far(c): return c if lum(c)<9 else (int(c[0]*.55+1),int(c[1]*.55+7),int(c[2]*.57+8),255)
def far_leg(k): return move({v:far(c) for v,c in near_leg(k+4).items()},1,0)
def feather(n,k):
    A,E,_=FE[n]; S={**E,**A}; top,tip=50,TIP[n]; dy=RISE[int(k-round(LAG[n]*.9))%8]; f=lambda y:-round(AMP[n]*max(0,(y-top)/(tip-top))**1.25*swing(k,LAG[n])); return move(lean(S,f),OFF[0],OFF[1]+dy)
def plume(k):
    """the bounce of the step runs through the plume from the brow to the tips, a slow wave lies under it"""
    def f(x,y):
        u=max(0,min(1.0,(65-x)/31+max(0,y-20)/70)); r=-2.0*u**1.2*math.cos(math.pi*(k-1.0*u)/2)+1.2*u**1.3*math.sin(2*math.pi*k/8-2.4*u); h=max(0,min(1,(y-21)/24)); return -2.2*h**1.1*swing(k,.5+.7*h),r*(1-.35*h)
    return tidy(flow(P['plume'],f))
ARM=None
def arm_part():
    global ARM
    if ARM is None:
        import arms_done
        ARM=arms_done.bird()
    return ARM
SH=(58.6,44.4)                                    # the near shoulder in the walk's coordinates
TAG={}
def frame(k,arm=True,cloak=True):
    C={}; T={}; dy=OFF[1]+RISE[k]; ox=OFF[0]; kf=(k+4)%8
    def lay(S,name):
        for v,c in S.items(): C[v]=c; T[v]=name
    A=arm_part()
    if kf in (3,4,5): lay(dim(A.turn(kf,(SH[0]+4,SH[1])),.56,1.05),'far-arm')
    lay(far_leg(k),'far-leg')
    if cloak: lay(move(lean(CLOTHS,lambda y:-round(1.2*max(0,(y-50)/58)*swing(k,.1))),ox,dy),'cloak-lining')
    for n in ORDER if cloak else (): lay(feather(n,k),'cloak-feather-'+n[1])
    lay(lean(move(stretch(P['farhip'],RISE[k],69,88),ox,OFF[1]),lambda y:round(-1.8*max(0,(y-70)/18)**1.1*COS(k,.35))),'far-hip-plate')
    lay(near_leg(k),'near-leg')
    lay(move(P['torso'],ox,dy),'trunk'); lay(move(P['farm'],ox+round(.9*COS(k)),dy),'far-shoulder')
    lay(lean(move(stretch(P['hip'],RISE[k],69,90),ox,OFF[1]),lambda y:round(2.2*max(0,(y-70)/20)**1.1*COS(k,.35))),'hip-plate')
    hx,hy=birdlayers.HEAD_AT
    lay(move(P['neck'],ox,dy),'neck'); lay(move(P['collar'],ox,dy),'collar')
    lay(A.turn(k,SH),'near-arm')
    lay(move(plume(k),ox+hx,dy+hy),'plume')
    lay(move(P['mantle'],ox-round(1.6*COS(k)),dy),'near-shoulder'); lay(move(P['mask'],ox+hx,dy+hy),'head')
    TAG[k]=T; im=finish(C); islands(im,T); return im
def islands(im,T,name='cloak-',size=3):
    """the tip of a feather or blade that peeps out alone under a boot is a loose dot: away with it and with its line"""
    p=im.load(); lit={(x,y) for y in range(1,127) for x in range(1,127) if p[x,y][3] and lum(p[x,y])>30}; seen=set(); n=0
    for v in sorted(lit):
        if v in seen: continue
        G=[v]; seen.add(v)
        for x,y in G:
            for a,b in N4:
                u=(x+a,y+b)
                if u in lit and u not in seen: seen.add(u); G.append(u)
        if len(G)>size or not all(T.get(u,'').startswith(name) for u in G): continue
        if any((u[0]+a,u[1]+b) in lit and (u[0]+a,u[1]+b) not in G for u in G for a,b in N8): continue
        if not any(not p[u[0]+a,u[1]+b][3] for u in G for a in (-2,-1,0,1,2) for b in (-2,-1,0,1,2)): continue
        for u in G: p[u]=CL; lit.discard(u)
        for u in {(x+a,y+b) for x,y in G for a in range(-3,4) for b in range(-3,4)}:
            near=max(abs(u[0]-x)+abs(u[1]-y)<=2 for x,y in G)
            if p[u][3] and (near and u not in T or T.get(u,'').startswith(name)) and lum(p[u])<=30 and not any((u[0]+a,u[1]+b) in lit for a,b in N8): p[u]=CL
        n+=1
    return n
def finish(C,bare=(),line='020c06'):
    im=draw(C); p=im.load()
    free={(x,y) for y in range(128) for x in range(128) if not p[x,y][3]}; Q=[(0,0)]; seen={(0,0)}
    while Q:
        x,y=Q.pop()
        for a,b in N4:
            v=(x+a,y+b)
            if v in free and v not in seen: seen.add(v); Q.append(v)
    for v in free-seen:                           # pinholes between the parts
        n=[p[v[0]+a,v[1]+b] for a,b in N4 if p[v[0]+a,v[1]+b][3]]
        if len(n)>=3: p[v]=min(n,key=lum)
    for v in [(x,y) for y in range(1,127) for x in range(1,127) if p[x,y][3] and lum(p[x,y])>30 and (x,y) not in bare]:
        for a,b in N4:
            u=(v[0]+a,v[1]+b)
            if not p[u][3]: p[u]=H(line)
    for y in range(1,127):                        # a dark pixel that hangs on by one corner or one side only
        for x in range(1,127):
            if p[x,y][3] and lum(p[x,y])<14 and sum(1 for a,b in N8 if p[x+a,y+b][3])<=1: p[x,y]=CL
    specks(im,8); return im
if __name__=='__main__':
    from row import row
    F=[frame(k) for k in range(8)]
    for k,f in enumerate(F): f.save(f'w-bm-{k+1}.png')
    print(row(F,(0,0,108,126),'v1.png',4,6),[f.getbbox() for f in F])
WHOLE={**{f'cloak-feather-{n[1]}':{**FE[n][1],**FE[n][0]} for n in ORDER},'cloak-lining':CLOTHS,'near-arm':arm_part().src}
