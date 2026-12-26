# final_mm.py: Zmierzchnica, him: the joined figure with its last mends: lighter fur with a thin dark edge, a gauntlet that reads as a hand, boots in the portrait's dark slate, no stray pixels; and its layers
from lib import *
from join_mm import join, part
def ramp(R,t):
    t=max(0,min(1,t)); n=len(R)-1; i=min(n-1,int(t*n)); k=t*n-i; a,b=H(R[i]),H(R[i+1]); return tuple(round(a[j]+(b[j]-a[j])*k) for j in range(3))+(255,)
FUR=['150803','3f2e1b','6a553e','9d8665','baa276','d4ba94','e9d8ad','f3e6c4']
BOOT=['050508','0e0e15','181820','23222b','303138','42434a','565760']
HAND='''
.kmLLmk..
kdLHHLmk.
kmLHhHLmk
kmHhhHLdk
kLHHHLmLk
kLkLkmkLk
kLkLkmkmk
kmkmkdkk.
.kkkkkk..'''.strip().split('\n')
HC=dict(k='010005',d='1b1239',m='3e2c69',L='6b5ea2',H='8f84c7',h='b7aee2')
furry=lambda c:c[0]>c[2]+16 and c[0]>=c[1] and lum(c)>34 and not (c[0]>200 and c[2]<100)
FURP=[(36,30),(48,29),(56,30),(59,36),(66,42),(72,47),(73,40),(79,37),(85,42),(85,53),(74,51.4),(66,52.4),(58,53),(36,53)]
def fig():
    im=join(2,3,1); p=im.load(); part(p,'mm-r1.png','out/skin2-moth-male-arm-mask.png'); return im
def mend(im):
    p=im.load()
    # fur: the same drawing on the portrait's lighter scale
    S=[v for v in poly(FURP) if p[v][3] and furry(p[v])]; L=sorted(lum(p[v]) for v in S); n=len(L)
    import bisect
    keep=set(S)
    for v in S:
        r=(bisect.bisect_left(L,lum(p[v]))+bisect.bisect_right(L,lum(p[v])))/2/n          # rank: a tenth dark, a third middle, the rest light, as on the portrait
        T=[(0,.14),(.07,.30),(.10,.40),(.24,.46),(.28,.52),(.50,.60),(.54,.70),(.66,.74),(.70,.84),(1,.95)]; t=next(u0+(u1-u0)*(r-r0)/(r1-r0) for (r0,u0),(r1,u1) in zip(T,T[1:]) if r<=r1)
        p[v]=ramp(FUR,t)
    for x,y in S:                                 # a thin dark line round it
        if any(not p[x+a,y+b][3] for a,b in N4): p[x,y]=H('2a1a0e') if y>40 or x<44 else H('3f2e1b')
    # boots
    for v in poly([(46,96),(62,96),(61,99),(80,98.6),(80,110),(90,118),(90,126),(46,126)]):
        c=p[v]
        if c[3] and abs(c[0]-c[2])<26 and c[0]>=c[2]-7 and lum(c)<110 and v[1]>=(99 if v[0]>=60 else 96): p[v]=ramp(BOOT,(lum(c)-3)/80)
    # near antenna: one light point at its end
    for v in ((50,10),(48,10),(49,10)): 
        if p[v][3]: p[v]=H('6a553e')
    return im
def hand(p,x0=60,y0=78):
    for j,row in enumerate(HAND):
        for i,ch in enumerate(row):
            if ch!='.': p[x0+i,y0+j]=H(HC[ch])
def final():
    im=mend(fig()); p=im.load()
    q=load('mm-c1.png').load()                    # the trunk without arm under the old hand
    for v in poly([(59,78),(71,78),(71,88),(59,88)]):
        if v[0]>=60: p[v]=q[v]
    hand(p); specks(im,6); return im
if __name__=='__main__':
    im=final(); im.save('mm-fin.png'); import subprocess
    subprocess.run(['python3','grid.py','out/v1.png','14','mm-fin.png:36,28,90,92']); subprocess.run(['python3','view.py','out/v2.png','8','mm-fin.png','mm-c2.png'])
