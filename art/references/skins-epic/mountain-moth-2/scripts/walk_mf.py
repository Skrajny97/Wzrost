# walk_mf.py: the walk of Zmierzchnica, her. As his (walk_mm.py), back to front: far arm, lower wing, far leg, upper wing with ring and skull, near leg, trunk with hip plates, near arm, the long hair in one slow wave, far fur, face, near fur, the lock on the breast, antennae
import sys,subprocess
from lib import *
from walker import *
import layers_mm as l, layers_mf as m, walk_mm as him, legs4, hair_mf
from walk_mm import swing,curve,draw
OX,OY=-3,0
D4={0:dict(near=4,far=-1),1:dict(near=-2,far=0),2:dict(near=-3),3:dict(near=-4,far=0),4:dict(near=0,far=4),5:dict(near=0,far=0),6:dict(near=-1),7:dict(near=0,far=-4)}
green=legs4.green
def legs(k):
    """her legs of row 4: the soles brought onto the road's pace, the grey rims are the dark outline, every standing sole on one line"""
    p,G,_=legs4.raw(k,4); out={}
    for n,g in G.items():
        S={}; d=D4[k][n]
        for (x,y),c in g.items():
            if green(c) or c[0]>c[2]+14: c=H('0d0a1e') if y<98 else H('0e0e15')
            rim=any((x+a,y+b) not in p for a,b in N4)
            if rim and lum(c)>12 and (abs(c[0]-c[2])<18 or lum(c)<44): c=K
            t=max(0,min(1,(y-80)/38)); S[x+round(d*t),y]=c
        for _ in range(2):
            for v in [v for v in S if sum((v[0]+a,v[1]+b) in S for a,b in N8)<=2]: S.pop(v)
        rows={}
        for _,y in S: rows[y]=rows.get(y,0)+1
        if (n=='near' and k in (0,1,2,3,6)) or (n=='far' and k in (4,5,7)):
            lo=max(y for y,q in rows.items() if q>=9); S={(x,y+122-lo):c for (x,y),c in S.items() if y<=lo}
        elif max(rows)>122: q=max(rows)-122; S={(x,y-q):c for (x,y),c in S.items()}
        out[n]=S
    return out
def rise(x,y,k): u=max(0,min(1.05,(60-x)/42)); return 2.5*u**1.25*math.sin(2*math.pi*k/8-u*3.2+.6-(y-32)*.07)
def tidy(out):
    """where the wave steps by a pixel the edge of a lock grows no spike, no notch, no loose point (after Gniew's wave.py)"""
    for _ in range(3):
        cut=[]
        for (x,y) in out:
            for s in (1,-1):
                if (x,y+s) in out and (x-1,y) not in out and (x+1,y) not in out and (x,y-s) not in out and (x-1,y+s) in out and (x+1,y+s) in out: cut.append((x,y)); break
        for v in cut: out.pop(v)
        add={}
        for (x,y) in {(x+a,y+b) for x,y in out for a,b in N4}-set(out):
            if (x-1,y) in out and (x+1,y) in out and ((x,y+1) in out)!=((x,y-1) in out) or sum((x+a,y+b) in out for a,b in N4)>=3:
                c=[out[v] for v in ((x-1,y),(x+1,y),(x,y+1),(x,y-1)) if v in out]; add[x,y]=sorted(c,key=lum)[(len(c)-1)//2]
        out.update(add)
        if not cut and not add: break
    G=sorted(comps(out),key=len); main=G[-1]
    for g in G[:-1]:
        d,(x,y),(u,w)=min(((a-u)**2+(b-w)**2,(a,b),(u,w)) for a,b in g for u,w in main)
        if d<=9 and len(g)>1:
            n=max(abs(x-u),abs(y-w))
            for i in range(1,n): out[round(x+(u-x)*i/n),round(y+(w-y)*i/n)]=out[x,y]
        else:
            for v in g: out.pop(v,None)
    return out
def wave(S,k):
    out={}; X=[x for x,_ in S]; Y=[y for _,y in S]
    for x in range(min(X),max(X)+1):
        for y in range(min(Y)-4,max(Y)+5):
            v=(x,y-round(rise(x+.5,y,k)))
            if v in S: out[x,y]=S[v]
    return tidy(out)
def layers():
    U,L=m.wings(); R=l.ringp(U); body,near,mid,far=m.trunk(); A,F=m.armp(); face,hair,fn,ff=hair_mf.head()
    for v in ((59,83),(59,84)): near.pop(v,None)                                # loose gold points: under the hip plate,
    for v in ((62,50),(63,50),(64,50),(62,51),(61,52),(60,53)): body[v]=H('2d205a')   # the trim of the armhole that only ever showed as a spot at the fur's edge,
    A.pop((57,60),None); F[65,69]=H('3e2c69')                                   # the tip of the bracelet's spike and one point on the forearm
    return dict(upper={v:(c if v not in R else H('3d335e')) for v,c in U.items()},ring=R,lower=L,body=body,nh=near,mh=mid,fh=far,arm=Arm(A,F,(60.6,45.4),(58.8,63.6),(62.6,77.4),back=(-17,-4),mid=(-3,11),front=(15,30),sway=1.2),fn=fn,ff=ff,face=face,hair=hair)
AN=('6a553e','8b7352','ab9875','c4a982','d4ba94','e9d8ad','f0e2bd')
FEEL={}                                           # {picture: {(x, y): (1 the near feeler or 2 the far one, pixels from its foot)}}, for the same maps
TAG={}                                            # {picture: {(x, y): the layer its pixel is of}}, for the maps of the light (skins-epic/effects/epic_layers.py)
def frame(k,Q,out=None):
    dy=OY+RISE[k]; C={}; L=legs(k); S=(60.6+OX,45.4+OY); OWN={}
    def lay(D,name=None):
        C.update(D); OWN.update(dict.fromkeys(D,name))
        if out is not None and name: out.setdefault(name,{}).update(D)
    kf=(k+4)%8; fa=dim(move(Q['arm'].pose(kf,S),3,0),.66)
    if kf in (3,4,5): lay(fa)
    if out is not None: out['far-arm']=fa
    c=-round(1.3*COS(k)); f=round(.8*COS(k))
    LOW=lean(move(Q['lower'],OX,dy),swing(k-2,60+dy,58,1.15,1.05)); lay(LOW,'lower-wing')
    if 'far' in L: lay(L['far'],'far-leg')
    w=swing(k,50+dy,70); lay(lean(move(Q['upper'],OX,dy),w),'upper-wing'); lay(move(Q['ring'],OX+w(100+dy),dy),'ring-and-skull')
    lay(L['near'],'near-leg')
    t=COS(k,.25)
    lay(lean(move(Q['fh'],OX,dy),lambda y:round(-1.6*t*max(0,(y-dy-70)/14))),'far-hip-plate'); lay(move(Q['mh'],OX,dy),'trunk'); lay(lean(move(Q['nh'],OX,dy),lambda y:round(2.2*t*max(0,(y-dy-70)/14))),'near-hip-plate'); lay(move(Q['body'],OX,dy),'trunk')
    lay(Q['arm'].pose(k,S),'near-arm')
    hw=move(wave(Q['hair'],k),OX,dy); lay(hw,'hair')
    lay(move(Q['ff'],OX+f,dy),'far-fur'); lay(move(Q['face'],OX,dy),'head'); lay(move(Q['fn'],OX+c,dy),'near-fur')
    A={}
    FEEL[k]={}
    for n,P,a,lag in ((2,m.FAR,2.4,.9),(1,m.NEAR,2.8,.2)):
        one={(x+OX,y+dy):q for (x,y),q in draw(curve(P,k,a,lag),AN).items()}; A.update(one); FEEL[k].update({v:(n,len(one)-1-i) for i,v in enumerate(one)})
    lay(A,'antennae')
    see=[v for v in LOW if OWN[v]=='lower-wing']     # a sliver of the lower wing between two other layers is only noise
    for g in comps(see,N4):
        if sum(lum(C[v])>50 for v in g)<9:
            for v in g: C[v]=K
    for g in comps([v for v in see if lum(C[v])>20 and v[1]<104],N4):
        if len(g)<9:
            for v in g: C[v]=K
    for g in comps([v for v in see if lum(C[v])>9],N4):                         # high up between wing and back only a thin bar of it would show
        if max(y for _,y in g)<74+dy:
            for v in g: C[v]=K
    TAG[k]=dict(OWN); return pic(finish(C,bare=set(A)|set(hw)))
if __name__=='__main__':
    from give import give
    Q=layers(); O=[{} for _ in range(8)]
    F=[frame(k,Q,O[k]) for k in range(8)]
    for k,g in enumerate(F): g.save(f'w-mf-{k+1}.png')
    sheet(F,'out/mf-walk.png'); subprocess.run(['python3','view.py','out/v2.png','6']+[f'w-mf-{k}.png:0,0,100,126' for k in (1,2,3,4)]); subprocess.run(['python3','view.py','out/v3.png','6']+[f'w-mf-{k}.png:0,0,100,126' for k in (5,6,7,8)])
    A=Q['arm']; give('zmierzchnica-ona',F,O,dict(near_arm={**A.f,**A.u},upper_wing={**Q['upper'],**Q['ring']},upper_wing_without_ring=Q['upper'],ring_and_skull=Q['ring'],lower_wing=Q['lower'],trunk={**Q['mh'],**Q['body']},near_hip_plate=Q['nh'],far_hip_plate=Q['fh'],near_fur=Q['fn'],far_fur=Q['ff'],head=Q['face'],hair=Q['hair'],antennae={**draw(curve(m.FAR,0,0,0),AN),**draw(curve(m.NEAR,0,0,0),AN)}))
