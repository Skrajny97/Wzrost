# glass_w_head.py: crown, mask, face, hair and shard shoulder of the glass queen: the walk's own pixels at the rider's size; mask, eye, cheek and lips are drawn once more by PixelLab
from headlib import *
import glass_w as GW
BODY=sys.argv[1] if len(sys.argv)>1 and sys.argv[1].endswith('.png') else 'p-gw.png'
A_,B_,SC=(69,42+GW.U),(45.4,43.2),.82
HX_,HY_=.655,.75
def head(low=None):
    """low: the body with blades and gown already in place"""
    im=low or hard(BODY); p=im.load(); U=GW.U; mv=GW.mv
    like=lambda c:1.35 if lum(c)>185 else 1.15 if lum(c)<10 else 1.0
    Cr=scaled(mv(GW.P['crown'],0,U+1),SC,A_,B_,like=like); Fc=scaled({**mv(GW.P['neck'],0,U),**mv(GW.P['head'],0,U)},SC,A_,B_,like=like,need=.5); Fc={v:c for v,c in Fc.items() if v[1]<43}
    root=(GW.HR[0],GW.HR[1]+U); rr=(B_[0]+(root[0]-A_[0])*SC,B_[1]+(root[1]-A_[1])*SC); Hr=scaled({v:c for v,c in GW.HAIR.items() if v[1]<74},HX_,GW.HR,rr,sy=HY_,like=lambda c:1.15 if lum(c)>70 or lum(c)<16 else 1.0)
    Pl=scaled(mv(GW.P['paul'],1,U),SCALE,(0,0),OFF,like=like)
    old=poly96([(30,6),(58,6),(58,30),(52,40),(49,42),(44,42),(41,37),(36,34),(30,32)]); hairy=lambda c:c[2]>=c[0]-2 and c[2]-c[0]<74 and lum(c)<140 and c[1]>c[2]*.50
    body=poly96([(43,41.6),(56,40),(56,60),(43,60)])
    for v in old-body: p[v]=CL
    for y in range(26,60):                           # the softened hair goes, the cloak behind it stays
        for x in range(0,42):
            c=p[x,y]
            if c[3] and hairy(c) and not (y>50 and c[2]>c[1]*1.7): p[x,y]=CL
    def put(S_,line=None):
        for v,c in S_.items():
            if 0<=v[0]<96 and 0<=v[1]<104: p[v]=c
        for v in list(S_) if line else ():
            if lum(S_[v])<=24: continue
            for a,b in N4:
                u=(v[0]+a,v[1]+b)
                if 0<=u[0]<96 and 0<=u[1]<104 and not p[u][3]: p[u]=line
    put(Hr); put(Pl); put(Cr); put(Fc,K)
    M=poly96([(40,22),(55,22),(55,34),(51,41.4),(44,41.4),(41,36)])&grow(set(Fc),1); return im,M
if __name__=='__main__':
    im,M=head(); store(im,M,'epic-gw-head','mk-head.png'); print(grid(['epic-gw-head.png','mk-head.png',BODY],(0,4,70,98),10,'v3.png',3))
