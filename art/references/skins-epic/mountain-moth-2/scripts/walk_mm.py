# walk_mm.py: the walk of Zmierzchnica, him. Back to front: far arm, lower wing, far leg, upper wing with ring and skull, near leg, trunk with hip plates, near arm, far fur, head, near fur, antennae
import sys,subprocess
from lib import *
from walker import *
import layers_mm as l
OX,OY=-3,0                                        # the drawing's hip (63) onto the skeleton's (60)
LEGS={
 0:dict(near=([(56,69),(72,69),(74,80),(79.6,89),(81.6,99),(81.6,108),(80.6,114),(91,118),(91,124),(72,124),(71,112),(66,106),(66,98),(64,92),(61,87),(58,80)],4),far=([(50,69),(56,69),(58,80),(61,87),(60.6,94),(58,101.6),(53,103),(50,107),(44,111),(40,115),(40,123),(33,123),(28,112),(28,105),(38,94),(48,92),(50,82)],-1)),
 1:dict(near=([(55,69),(72,69),(74.6,84),(77,90),(77,100),(76,108),(75,114),(84,118),(84,124),(64,124),(64,110),(62,104),(61,98),(58,92),(56,84)],-1),far=([(55,84),(56,84),(58,92),(61,98),(61,102.6),(57,108),(52,111),(49,114),(49.6,122.6),(43,122.6),(37,113),(37,105),(46,95),(54,92)],0)),
 2:dict(near=([(50,66),(80,66),(82,84),(82,100),(74,108),(67,111),(76,118),(76,124.6),(55,124.6),(50,114)],-3)),
 3:dict(near=([(54,68),(66,68),(66,86),(65.6,97),(63.6,101.6),(61,108),(56,112.6),(55,116),(62,119),(62,124),(43,124),(43,116),(46,107),(47,99),(53,94)],-3),far=([(66,68),(77,72),(83,84),(84.6,90),(82.6,98),(82,106),(79.6,112),(86,118),(86,122.6),(66,122.6),(66,111),(68,102),(67,94),(71,92),(69,86),(66,86)],1)),
 4:dict(near=([(50,69),(64,69),(64,84),(61.6,92),(59.6,100.6),(53,104),(48,108.6),(42,111),(39.6,114),(39,123.6),(32,123.6),(27,112),(27,104),(40,93),(49,91),(50,82)],-1),far=([(64,69),(71,69),(74.6,78),(80,88),(82,99),(82,108),(81,114),(92,118),(92,124),(72,124),(71,112),(67,106),(67,98),(66,92),(63.6,86)],3)),
 5:dict(near=([(53,69),(72,69),(74.6,84),(77,90),(77,99),(66,99),(62.6,102.6),(57,108.6),(51,111.6),(50,122.6),(44,123),(38,112),(38,105),(50,95),(56,92),(55,82)],0),far=([(62.6,99),(77.4,99),(77,106),(74.6,112),(82.6,118),(82.6,124),(64,124),(64,110),(62,104)],-1)),
 6:dict(near=([(50,66),(80,66),(82,84),(82,100),(74,108),(67,111),(76,118),(76,124.6),(55,124.6),(50,114)],-3)),
 7:dict(near=([(57,68),(74,68),(78.6,80),(82.4,88),(82.4,96),(80.6,104),(77,110),(83,118),(83,123.6),(64,121.6),(63.6,112),(67,104),(65.6,96),(69,93),(66,88),(62,84)],1),far=([(55,84),(62,84),(66,88),(66.6,92),(65,99),(62,106),(58,112),(63,117),(63,124),(44,124),(44,116),(47,108),(47,98),(55,94)],-5))}
SRC='lm2-%d.png'
green=lambda c:c[1]>c[0]+12 and c[1]>c[2]+8
def legs(k):
    """{'near': …, 'far': …}: cut from PixelLab's frame, the soles brought onto the road's pace; its grey rims are the dark outline"""
    p=load(SRC%(k+1)).load(); out={}
    for n in ('near','far'):
        if n not in LEGS[k]: continue
        P,d=LEGS[k][n]; S={}
        for x,y in poly(P):
            c=p[x,y]
            if not c[3]: continue
            if green(c) or c[0]>c[2]+14: c=H('0d0a1e') if y<98 else H('0e0e15')
            rim=any(not p[x+a,y+b][3] for a,b in N4)
            if rim and lum(c)>12 and (abs(c[0]-c[2])<18 or lum(c)<44): c=K
            t=max(0,min(1,(y-80)/38)); S[x+round(d*t),y]=c
        for _ in range(2):
            for v in [v for v in S if sum((v[0]+a,v[1]+b) in S for a,b in N8)<=2]: S.pop(v)
        out[n]=S
    return out
def layers():
    U=l.upper(); R=l.ringp(U); body,near,mid,far=l.trunk(); A,F=l.armp(); fn,ff=l.fur()
    return dict(upper={v:(c if v not in R else H('3d335e')) for v,c in U.items()},ring=R,lower=l.lower(),body=body,nh=near,mh=mid,fh=far,arm=Arm(A,F,(60.6,45.4),(58.6,63.6),(62.8,77.4),back=(-24,-8),mid=(-3,13),front=(22,44)),fn=fn,ff=ff,head=l.head())
UP=lambda k:-(2.4*AWAY[k%8])-2.1*COS(k,.35)       # how far the lower end of the upper wing swings back; the lower wing does the same two frames later
def swing(k,top,length,power=1.2,gain=1.0): return lambda y:round(UP(k)*gain*max(0,min(1.15,(y-top)/length))**power)
def curve(P,k,amp,lag,n=60):
    """an antenna: it bends from its root, the tip follows a little later"""
    Q=[]; L=[0]
    for a,b in zip(P,P[1:]): L.append(L[-1]+math.hypot(b[0]-a[0],b[1]-a[1]))
    T=L[-1]
    for i in range(n+1):
        s=T*i/n; j=next(j for j in range(len(L)-1) if s<=L[j+1]+1e-9); u=(s-L[j])/(L[j+1]-L[j]); x,y=P[j][0]+(P[j+1][0]-P[j][0])*u,P[j][1]+(P[j+1][1]-P[j][1])*u
        r=1-s/T; b=amp*r**1.7*math.sin(2*math.pi*k/8-lag-r*.9); Q.append((x+b,y-abs(b)*.10+.55*amp*.35*r**1.7*math.cos(2*math.pi*k/8-lag-r*.9)))
    return Q
def draw(Q,cols):
    """a thin unbroken line: every pixel touches the next one, no corners"""
    V=[]
    for (x0,y0),(x1,y1) in zip(Q,Q[1:]):
        for u in seg([(round(x0),round(y0)),(round(x1),round(y1))]):
            if not V or V[-1]!=u: V.append(u)
    i=1
    while i<len(V)-1:
        a,b,c=V[i-1],V[i],V[i+1]
        if max(abs(a[0]-c[0]),abs(a[1]-c[1]))<=1: V.pop(i)
        else: i+=1
    for i in range(1,len(V)-1):                   # no single step up and down again
        a,b,c=V[i-1],V[i],V[i+1]
        if a[1]==c[1]!=b[1] and abs(a[0]-c[0])==2: V[i]=(b[0],a[1])
        if a[0]==c[0]!=b[0] and abs(a[1]-c[1])==2: V[i]=(a[0],b[1])
    for i in range(2,len(V)-2):
        if V[i-2][1]==V[i-1][1]==V[i+1][1]==V[i+2][1]!=V[i][1]: V[i]=(V[i][0],V[i-1][1])
    n=max(1,len(V)-1); return {v:H(cols[min(len(cols)-1,int(i/n*len(cols)))]) for i,v in enumerate(V)}
FEEL={}                                           # {picture: {(x, y): (1 the near feeler or 2 the far one, pixels from its foot)}}, for the same maps
TAG={}                                            # {picture: {(x, y): the layer its pixel is of}}, for the maps of the light (skins-epic/effects/epic_layers.py)
def frame(k,Q,out=None):
    """out: a dictionary that receives every layer of this frame whole, as it lies before the others hide it"""
    dy=OY+RISE[k]; C={}; L=legs(k); S=(60.6+OX,45.4+OY)
    OWN={}
    def lay(D,name=None):
        C.update(D); OWN.update(dict.fromkeys(D,name))
        if out is not None and name: out.setdefault(name,{}).update(D)
    kf=(k+4)%8; fa=dim(move(Q['arm'].pose(kf,S),3,0),.66)
    if kf in (3,4,5): lay(fa)
    if out is not None: out['far-arm']=fa
    c=-round(1.6*COS(k)); f=round(.9*COS(k))
    LOW=lean(move(Q['lower'],OX,dy),swing(k-2,60+dy,58,1.15,1.05)); lay(LOW,'lower-wing')
    if 'far' in L: lay(L['far'],'far-leg')
    w=swing(k,50+dy,70); lay(lean(move(Q['upper'],OX,dy),w),'upper-wing'); lay(move(Q['ring'],OX+w(100+dy),dy),'ring-and-skull')
    lay(L['near'],'near-leg')
    t=COS(k,.25)
    lay(lean(move(Q['fh'],OX,dy),lambda y:round(-1.6*t*max(0,(y-dy-70)/14))),'far-hip-plate'); lay(move(Q['mh'],OX,dy),'trunk'); lay(lean(move(Q['nh'],OX,dy),lambda y:round(2.2*t*max(0,(y-dy-70)/14))),'near-hip-plate'); lay(move(Q['body'],OX,dy),'trunk')
    lay(Q['arm'].pose(k,S),'near-arm')
    under={v:H('241729') for v in poly([(52,40),(58,33),(66,40),(74,47),(73,51),(54,51)])}; lay(move(under,OX,dy))
    lay(move(Q['ff'],OX+f,dy),'far-fur'); lay(move(Q['head'],OX,dy),'head'); lay(move(Q['fn'],OX+c,dy),'near-fur')
    AN={}
    FEEL[k]={}
    for n,P,a,lag in ((2,l.FAR,2.6,.9),(1,l.NEAR,3.0,.2)):
        one={(x+OX,y+dy):q for (x,y),q in draw(curve(P,k,a,lag),('6a553e','6a553e','8b7352','ab9875','c4a982','d4ba94','e9d8ad','f0e2bd')).items()}; AN.update(one); FEEL[k].update({v:(n,len(one)-1-i) for i,v in enumerate(one)})
    lay(AN,'antennae')
    see=[v for v in LOW if OWN[v]=='lower-wing']     # a sliver of the lower wing between two other layers is only noise
    for g in comps(see,N4):
        if sum(lum(C[v])>50 for v in g)<9:
            for v in g: C[v]=K
    for g in comps([v for v in see if lum(C[v])>20 and v[1]<104],N4):
        if len(g)<9:
            for v in g: C[v]=K
    TAG[k]=dict(OWN); C=finish(C,bare=set(AN)|{v for v in move(Q['fn'],OX+c,dy)}|set(move(Q['ff'],OX+f,dy)))
    return pic(C)
if __name__=='__main__':
    from give import give
    Q=layers(); O=[{} for _ in range(8)]
    F=[frame(k,Q,O[k]) for k in range(8)]
    for k,f in enumerate(F): f.save(f'w-mm-{k+1}.png')
    sheet(F,'out/mm-walk.png'); subprocess.run(['python3','view.py','out/v2.png','6']+[f'w-mm-{k}.png:0,0,100,126' for k in (1,2,3,4)]); subprocess.run(['python3','view.py','out/v3.png','6']+[f'w-mm-{k}.png:0,0,100,126' for k in (5,6,7,8)])
    A=Q['arm']; give('zmierzchnica-on',F,O,dict(near_arm={**A.f,**A.u},upper_wing={**Q['upper'],**Q['ring']},upper_wing_without_ring=Q['upper'],ring_and_skull=Q['ring'],lower_wing=Q['lower'],trunk={**Q['mh'],**Q['body']},near_hip_plate=Q['nh'],far_hip_plate=Q['fh'],near_fur=Q['fn'],far_fur=Q['ff'],head=Q['head'],antennae={**draw(curve(l.FAR,0,0,0),('6a553e','6a553e','8b7352','ab9875','c4a982','d4ba94','e9d8ad','f0e2bd')),**draw(curve(l.NEAR,0,0,0),('6a553e','6a553e','8b7352','ab9875','c4a982','d4ba94','e9d8ad','f0e2bd'))}))
