# prep.py: patterns for the layers: A's new cloud, the legs in trousers (jacket dyed green, to be cut out of the frames), both robes without the near arm
import math
from PIL import Image
from mend_lib import poly,load,save
from hint import H,CL,seg
from hint2 import lum
from paint import billows,K,N4
from dye import ROBE,CLOAK,NAVY
from tint import ramp
def folds(p,P,f,R=ROBE,lo=.06,hi=.6,sel=None):
    for x,y in (sel if sel is not None else poly(P)): t=f(x,y)%1; p[x,y]=ramp(R,lo+(hi-lo)*(1-abs(2*t-1))**1.4)+(255,)
def cloud():
    im=load('fin-A.png'); p=im.load(); src=im.copy().load()
    left=lambda y:46.4-(y-60)*.37; right=lambda y:51-(max(0,y-100)*.32)
    for v in poly([(4,98),(30,98),(31,104),(36,107),(41,109.4),(48,110),(51,112),(50,122),(4,122)]): p[v]=CL
    for y in range(103,115):
        for x in range(int(left(y)),int(right(y))+1):
            u=(x-left(y))/(right(y)-left(y)); y0=97+(y-103)%5; X=int(left(y0)+u*(right(y0)-left(y0))); c=src[X,y0]
            if c[3] and lum(c)<96 and (not p[x,y][3] or y>105): p[x,y]=c
    billows(p,[(33.4,102.8,2.8),(45.6,103.6,3.0),(38.8,106,2.4),(11.8,117.6,1.9),(15.6,116.2,2.9),(20.8,114.4,4.0),(49.4,114.4,3.0),(28,111,6.4),(23.6,116,2.8),(41.4,111,7.2),(34.6,116.4,3.0)])
    M=poly([(6,98),(30,96),(34,97),(40,99.6),(43,98),(51,98),(53,108),(54,121),(6,121)]); keep=poly([(52.6,98),(60,98),(60,122),(51,122),(51,112)])
    save(im,M-keep,'a-cloud3'); return im
GREEN=[(0,'020a04'),(.3,'0c3a18'),(.6,'1f7a34'),(1,'54c868')]
def legs():
    im=load('fin-A.png'); p=im.load(); src=im.copy().load()
    for v in poly([(0,49),(47,49),(52.6,52),(52.6,70),(51.6,86),(52,100),(53.4,101),(50,112),(50,126),(0,126)]): p[v]=CL      # no cloak
    for v in poly([(0,0),(56,0),(56,26),(60,26.4),(62,36),(50,37),(44,42),(40,52),(0,52)]): p[v]=CL                    # no long hair
    skin=lambda c:c[0]>c[2]+22 and c[0]>c[1]+12
    for v in poly([(50,68),(80,68),(80,101),(50,101)]):
        c=p[v]
        if c[3] and not (54<=v[0]<=69 and v[1]<=88 and (v[0]<=66 or skin(c))): p[v]=CL
    for v in poly([(50,99),(60,99),(57,104),(54,109),(50,110)]):
        if src[v][3] and src[v][2]>src[v][0]+3: p[v]=CL
    far=[(66,69),(75.6,69),(78.6,80),(79.4,90),(76,101),(66,101)]; near=[(55,69),(71.6,69),(73.4,82),(74.4,101.4),(63,101.4),(58.6,86)]
    arm={v:src[v] for v in poly([(53.4,60),(65.4,60),(66.4,74),(66,76.4),(60,78),(54,84),(53,80)]) if src[v][3]}; hands=[v for v in poly([(57,74),(70,74),(70,88),(57,88)]) if src[v][3] and skin(src[v])]; arm.update({v:src[v] for v in hands}); arm.update({(x+a,y+b):K for x,y in hands for a,b in N4 if (x+a,y+b) not in arm and y+b>=78})
    for P,lo,hi in ((far,.02,.34),(near,.12,.92)):
        S=poly(P); folds(p,None,lambda x,y:(x-57-(y-69)*.10)/9.4,NAVY,lo,hi,S)
        for x,y in S:
            if any((x+a,y+b) not in S for a,b in N4): p[x,y]=K
    for v,c in arm.items(): p[v]=c
    for y in range(48,96):                        # jacket and sleeves green, whatever is indigo or gold on them
        for x in range(50,82):
            c=p[x,y]
            if not c[3] or skin(c) or (x,y) in poly(near)|poly(far) and (x,y) not in arm: continue
            if y<53 and c[2]>c[0]+4 and lum(c)>52: continue          # the collar's cloud
            p[x,y]=ramp(GREEN,min(1,lum(c)/120))+(255,)
    hand={v for v in arm if skin(arm[v])}
    M=(poly([(52,67.6),(81,67.6),(81,101.6),(52,101.6)])-set(arm)); save(im,M,'legs'); return im
def bare(d):
    im=load(f'fin-{d}.png'); p=im.load()
    if d=='A':
        S=poly([(53,51),(66.4,51),(67.6,73),(69.4,88),(56,88),(52.6,83)]); top=[(x,y) for x,y in S if y<63]; belt=[(x,y) for x,y in S if 63<=y<69]; low=[(x,y) for x,y in S if y>=69]; x0=54; f=lambda x,y:(x-52+(y-69)*.44)/7.6; g=lambda x,y:(x-50-(y-52)*.08)/7.4
    else:
        S=poly([(60,54),(70.6,54),(72,66),(73.4,78),(73.2,88),(62,97),(56.6,95),(57,84),(59,66)]); top=[(x,y) for x,y in S if y<65]; belt=[(x,y) for x,y in S if 65<=y<70]; low=[(x,y) for x,y in S if y>=70]; x0=60; f=lambda x,y:(x-56+(y-70)*.62)/7.4; g=lambda x,y:(x-57-(y-54)*.05)/7.4
    folds(p,None,g,sel=top,hi=.5); folds(p,None,f,sel=low,hi=.62)
    for x,y in belt: k=y-(63 if d=='A' else 65); p[x,y]=K if k in (0,4) else H(('0f0f25','232145','3a3866')[min(2,k)] if k<4 else '15142e')
    for x,y in S:                                 # the back keeps its dark line
        if d=='B' and y<98 and not p[x-1,y][3]: p[x,y]=K
        if d=='A' and x<=54: p[x,y]=K if x<=53 else p[x,y]
    save(im,S|{(x+a,y) for x,y in S for a in (-1,1) if (x+a,y) in poly([(53,51),(74,51),(74,97),(53,97)])},f'{d.lower()}-bare'); return im
if __name__=='__main__':
    cloud(); legs(); bare('A'); bare('B')
    from row import row
    print(row(['epic-wrath-a-cloud3.png','epic-wrath-legs.png','epic-wrath-a-bare.png','epic-wrath-b-bare.png'],(4,30,106,126),'v1.png',4,8))
