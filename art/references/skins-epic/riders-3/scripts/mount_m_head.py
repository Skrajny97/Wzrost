# mount_m_head.py: head, hair and beard of the mountain man: the walk's own pixels at the rider's size; the face is drawn once more by PixelLab
from headlib import *
import mount_m as DM
BODY=sys.argv[1] if len(sys.argv)>1 and sys.argv[1].endswith('.png') else 'p-dm.png'
A_,B_,SC=(66+DM.GX-1,44+DM.U),(44.2,41.8),.82
def head():
    im=hard(BODY); p=im.load(); ox,oy,U=DM.ox+DM.GX,DM.oy,DM.U; mv=DM.mv
    like=lambda c:2.4 if c[2]>c[0]+50 and c[2]>150 and c[1]<c[2]-40 else 1.5 if lum(c)<90 and c[0]>c[2] else 1.2 if lum(c)>215 or c[0]>c[2]+50 else 1.15 if lum(c)<10 else 1.0
    at=lambda n,sc=SC: scaled(mv(DM.P[n],ox,oy+U),sc,A_,B_,like=like)
    Hr,Hd,Be=at('hair'),at('head'),at('beard'); Bo=scaled(mv(DM.P['boulder'],ox,oy+U),SCALE,(0,0),OFF,like=like)
    def put(S_,line=None):
        for v,c in S_.items():
            if 0<=v[0]<96 and 0<=v[1]<104: p[v]=c
        for v in list(S_) if line else ():
            if lum(S_[v])<=24: continue
            for a,b in N4:
                u=(v[0]+a,v[1]+b)
                if 0<=u[0]<96 and 0<=u[1]<104 and not p[u][3]: p[u]=line
    old=poly96([(38,18),(56,18),(56,42),(46,42),(40,36)])                            # the smaller head goes; ridge and trunk stay
    for v in old:
        if v[0]>=44 or v[1]<24 and v[0]>=40: p[v]=CL
    put(Hr); put(Hd,K); put(Be,K); put(Bo)
    face=poly96([(38,25),(56,25),(56,37.6),(50,39),(42,39),(38.6,36)]); M=face&(grow(set(Hd),1)|poly96([(46,30),(49.6,30),(49.6,37),(46,37)])); return im,M
if __name__=='__main__':
    im,M=head(); store(im,M,'epic-dm-head','mk-head.png'); print(grid(['epic-dm-head.png','mk-head.png',BODY],(0,6,70,98),10,'v2.png',3))
