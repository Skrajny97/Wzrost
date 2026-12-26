# mend4.py: patterns and masks of the second mends: hair, collar, breast, sleeve; the cloud at the end of cloak and train
import math
from PIL import Image
from mend_lib import poly,load,save
from hint import H,CL,seg
from hint2 import lum
from paint import billows,hair,K,N4
from dye import ROBE,CLOAK
from tint import ramp
from parts import piece,put
SRC=load('dye-A.png').load(); NEAR=[(44,40),(50,36.4),(56,34.6),(62,34.4),(66,39),(69,44),(71,47.6),(66,48.6),(56,48.6),(44,48.4)]; COLLAR=piece(SRC,poly(NEAR)); FAR=piece(SRC,poly([(74.4,37),(82,38),(83,50),(74.6,50)])); LOCKS=piece(SRC,{v for v in poly([(36,20),(56,20),(60,26),(66,26.4),(64.8,36.6),(50,36.6),(44,38),(36,38)]) if SRC[v][3] and SRC[v][2]>=SRC[v][0]-6})
D=lambda P,dx,dy:[(x+dx,y+dy) for x,y in P]
def fill(p,P,fold,R=ROBE,lo=.12,hi=.8,edge=True,sel=None):
    S=sel if sel is not None else poly(P)
    for x,y in S: t=fold(x,y)%1; t=lo+(hi-lo)*(1-abs(2*t-1))**1.1; p[x,y]=ramp(R,t)+(255,)
    if edge:
        for x,y in S:
            if any((x+a,y+b) not in S for a,b in N4): p[x,y]=K
    return S
def silver(p,L):
    for P in L:
        for x,y in seg(P): p[x,y]=H('c9ccda'); 
FACE=[(64.6,26),(80,26),(80,42),(75,42),(74.4,47),(72,47),(67,41),(64.6,37)]
def top(design):
    A=design=='A'; dx,dy=(0,0) if A else (5,1); im=load(f'dye-{design}.png'); p=im.load(); src=im.copy().load(); face=poly(D(FACE,dx,dy)); crown=poly(D([(56,-2),(84,-2),(84,26),(60,26),(56,20)],dx,dy)); M=set()
    # the old hair and collar go; the neck and the front of the robe stay
    old=poly(D([(14,18),(56,18),(60,26),(66,26.4),(64.8,37),(66,40),(62,51),(44,52),(14,52)],dx,dy)); old-=face|crown
    for v in old: p[v]=CL
    M|=old
    if A:                                         # the sleeve: plain, silver hem, a real opening
        fill(p,[(54,50),(66,50),(66,73),(59,76),(53,80)],lambda x,y:(x-54+(y-50)*.05)/6.2)
        hand={v:src[v] for v in poly([(58,74),(67,74),(67,84),(58,84)]) if src[v][3] and src[v][0]>src[v][2]+20}
        S=poly([(53,79.6),(59,75.6),(66,72.8),(67,75),(64,79.4),(58,82),(53.6,81.6)])
        for v in S: p[v]=H('0c0a1c')
        silver(p,[[(53,79),(58,76),(65,73)],[(53,80),(54,82),(58,82),(63,80),(66,75)]])
        for (x,y),c in hand.items(): p[x+1,y+3]=c
        M|=poly([(52.4,49),(66.6,49),(68,73),(68.4,88),(56,88),(52,83)])
    else:                                         # the arm: shoulder, upper arm, elbow; the bell opens only below it
        fill(p,[(57.6,50),(63,50),(63,72),(59,86),(56,86),(57.6,66)],lambda x,y:(x-56)/9.0,lo=.05,hi=.4)
        hand={v:src[v] for v in poly([(62,78),(71,78),(71,89),(62,89)]) if src[v][3] and src[v][0]>src[v][2]+20}
        for v in poly([(66,72),(72,72),(72,88),(62,96),(60,96)]): p[v]=ramp(ROBE,.22)+(255,)
        fill(p,[(62,49),(70.4,49),(70,58),(69,66),(61.4,67.4),(60.8,58)],lambda x,y:(x-60.4)/9.6+.02,lo=.2,hi=.78)
        fill(p,[(69.4,65),(71.6,76),(66,80.4),(62.6,87),(60.4,96),(57.4,93),(58,80),(60.4,67)],lambda x,y:math.atan2(y-62,x-63)*2.3,lo=.12,hi=.82)
        S=poly([(71.8,76),(72.4,80),(69,88),(61,95.4),(62.8,87),(66.4,80.6)])
        for v in S: p[v]=H('0c0a1c')
        silver(p,[[(71,76),(66,80),(62,87),(60,95)],[(70,76),(65,80),(61,87),(59,94)]]); silver(p,[[(62,57),(65,58),(69,57)]])
        for (x,y),c in hand.items(): p[x+1,y]=c
        M|=poly([(56,49),(72,49),(73.4,75),(73.4,90),(62,97.6),(56,95),(55.6,86)])
    # the breast: bolts from both sides of the clasp
    B=poly(D([(66.4,50),(73.2,50),(73.2,62.6),(65.4,62.6)],dx,dy))
    for x,y in B:
        c=p[x,y]
        if c[3] and (c[0]>c[2]+14 or lum(c)>95): p[x,y]=ramp(ROBE,.5)+(255,)
    for P in ([(72,53),(70,54),(70,56),(67,58),(67,60),(66,62)],[(70,56),(71,58),(70,61)],[(70,54),(67,53)],[(67,58),(65,57)],[(76,54),(77,56),(76,59)]):
        for x,y in seg(D(P,dx,dy)): p[x,y]=H('f2c552')
    for x,y in seg(D([(72,53),(70,54),(70,56)],dx,dy)): p[x,y]=H('fff3b8')
    for (x,y),h in {(73,52):'8d8ab0',(74,52):'c9c6e8',(73,53):'5a5780',(74,53):'8d8ab0',(73,51):'1c1a30',(74,51):'1c1a30',(73,54):'1c1a30',(74,54):'1c1a30'}.items(): p[x+dx,y+dy]=H(h)
    M|=B|poly(D([(72,50),(78,50),(78,62),(72,62)],dx,dy))
    # the collar, the same storm cloud, a fifth wider and lying over the upper arm
    keep=poly(D([(66,30),(80,30),(80,42),(75,42),(74.6,50),(72.6,50),(69,45),(66,41)],dx,dy)); only={(x,y) for x in range(128) for y in range(128)}-keep-crown
    fill(p,D([(47,46),(70,46),(70,53),(47,53)],dx,dy),lambda x,y:0,lo=.05,hi=.06,edge=False)
    put(p,COLLAR,(69,40),(69+dx,40+dy),1.24,1.22,only=only); put(p,FAR,(75,42),(75+dx,42+dy),1.2,1.16,only=only)
    M|=poly(D([(38,34),(66,34),(67,41.6),(73,50),(73,58),(40,58)],dx,dy))|poly(D([(74.6,38),(86,38),(86,54),(74.6,54)],dx,dy))
    # the hair: his own locks, longer and higher, over one solid mass; apart only in the last third
    clip={(x,y) for x in range(128) for y in range(128)}-face-crown; fx,fy=(1.28,1.34) if A else (1.72,1.44)
    mass=D([(66,26),(58,24.4),(48,23.6),(40,25.6),(37,29),(39,33),(45,36.4),(54,38.6),(65,38)] if A else [(66,26),(56,24),(42,22.6),(31,25.4),(27,30),(30,35),(39,39),(52,40.4),(65,38.4)],dx,dy)
    for x,y in poly(mass)&clip: t=(y-dy-23)/17; p[x,y]=H('9a9eb2' if (x*2+y*5)%7<2 else '757a92' if t<.55 else '555a74' if t<.85 else '3a3e56')
    put(p,LOCKS,(65,29.6),(65+dx,30+dy),fx,fy,only=clip)
    M|=poly(D([(26,18),(57,18),(60,26.4),(66,27),(65,38),(56,42),(36,50),(26,46)] if A else [(6,16),(57,18),(60,26.4),(66,27),(65,38),(52,44),(26,54),(6,48)],dx,dy))
    M-=face|crown; save(im,{v for v in M if 0<=v[0]<128 and 0<=v[1]<128},f'{design.lower()}-top'); return im
def end(design):
    im=load(f'dye-{design}.png'); p=im.load(); src=im.copy().load()
    if design=='A':                               # the folds go on straight down, then the cloud of the collar, smaller
        left=lambda y:46.4-(y-60)*.31; right=lambda y:52-(max(0,y-100)*.18)
        for v in poly([(4,88),(36.4,88),(35,95),(52,95),(52.4,101),(48,122),(4,122)]): p[v]=CL
        for y in range(95,112):
            for x in range(int(left(y)),int(right(y))+1):
                u=(x-left(y))/(right(y)-left(y)); y0=86+(y-95)%7; X=int(left(y0)+u*(right(y0)-left(y0)))
                c=src[X,y0]
                if c[3]: p[x,y]=c if not (c[0]>c[2]+20 or lum(c)>120) else ramp(CLOAK,.45)+(255,)
            for x in (int(left(y))-1,int(right(y))+1): p[x,y]=K
        put(p,COLLAR,(57,43),(44.4,111.4),.80,.78,flip=True); put(p,COLLAR,(57,43),(32,112.4),.82,.8)
        M=poly([(10,98),(27,98),(33,93),(52.6,93),(52.6,122),(10,122)])
    else:
        for v in poly([(0,98),(22,98),(33,105),(41,113),(41,124),(0,124)]): p[v]=CL
        put(p,COLLAR,(57,43),(31,113),.84,.72); put(p,COLLAR,(57,43),(18,115.4),.56,.52)
        M=poly([(2,102),(24,102),(34,103),(43,111),(42,123),(2,123)])
    save(im,M,f'{design.lower()}-end'); return im
if __name__=='__main__':
    for d in 'AB': top(d); end(d)
    from row import row
    for n in ('a-top','a-end','b-top','b-end'):
        g=Image.open(f'epic-wrath-{n}.png').convert('RGBA'); m=Image.open(f'epic-wrath-{n}-mask.png').load(); q=g.load()
        for y in range(128):
            for x in range(128):
                if m[x,y] and (x+y)%5==0: q[x,y]=(255,0,200,255)
        g.save(f'show-{n}.png')
    print(row(['epic-wrath-a-top.png','epic-wrath-a-end.png','epic-wrath-b-top.png','epic-wrath-b-end.png'],(4,0,106,126),'v1.png',4,8)); print(row(['show-a-top.png','show-a-end.png','show-b-top.png','show-b-end.png'],(4,0,106,126),'v2.png',4,5))
