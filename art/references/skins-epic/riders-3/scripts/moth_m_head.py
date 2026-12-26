# moth_m_head.py: hood, skull mask, antennae and fur of the moth prince: the walk's own pixels at the rider's size; mask and chin are drawn once more by PixelLab
from headlib import *
import moth_m as MM
BODY=sys.argv[1] if len(sys.argv)>1 and sys.argv[1].endswith('.png') else 'p-mm.png'
A_,B_,SC=(68,47+MM.U),(44.4,46.9),.82
def head():
    im=hard(BODY); p=im.load(); ox,oy,U=MM.ox,MM.oy,MM.U
    like=lambda c:1.25 if lum(c)>150 else 1.15 if lum(c)<10 else 1.0
    Hd=scaled(MM.mv(MM.P['head'],ox,oy+U),SC,A_,B_,like=like); Fu=scaled(MM.mv(MM.P['near-fur'],ox+1,oy+U),SCALE,(0,0),OFF,like=like); Ff=scaled(MM.mv(MM.P['far-fur'],ox,oy+U),SCALE,(0,0),OFF,like=like)
    old=poly96([(33,14),(56,14),(56,46),(48,47),(42,43),(33,38),(31,30)])
    for v in old|poly96([(20,4),(56,4),(56,20),(20,20)]): p[v]=CL
    def put(S_,line=None):
        for v,c in S_.items():
            if 0<=v[0]<96 and 0<=v[1]<104: p[v]=c
        for v in list(S_) if line else ():
            if lum(S_[v])<=24: continue
            for a,b in N4:
                u=(v[0]+a,v[1]+b)
                if 0<=u[0]<96 and 0<=u[1]<104 and not p[u][3]: p[u]=line
    put(Ff,H('3a2412')); put(Hd,K); put(Fu,H('3a2412'))
    face=poly96([(42,26),(55,26),(56,34),(54,42),(45,42),(41,40),(40,36),(40,29)]); M={v for v in face&grow(set(Hd),1) if v not in Fu}
    return im,M,Hd
def antennae(p):
    """two thin unbroken lines from the hood, the walk's own curves at the rider's size"""
    ox,oy,U=MM.ox,MM.oy,MM.U; S_=MM.mv(MM.P['antennae'],ox,oy+U); T=lambda v:(B_[0]+(v[0]+.5-A_[0])*SC,B_[1]+(v[1]+.5-A_[1])*SC); Q={}
    for v,c in S_.items():
        x,y=T(v); u=(math.floor(x),math.floor(y)); Q.setdefault(u,[]).append((abs(x-u[0]-.5)+abs(y-u[1]-.5),c))
    V={u:min(L)[1] for u,L in Q.items()}
    for v in sorted(V,key=lambda v:len(Q[v])):      # no corners: a pixel whose neighbours touch each other goes
        n=[(v[0]+a,v[1]+b) for a,b in N8 if (v[0]+a,v[1]+b) in V]
        if len(n)==2 and max(abs(n[0][0]-n[1][0]),abs(n[0][1]-n[1][1]))<=1: V.pop(v)
    for v,c in V.items():
        if 0<=v[0]<96 and 0<=v[1]<104: p[v]=c
    return V
if __name__=='__main__':
    im,M,_=head(); antennae(im.load()); store(im,M,'epic-mm-head','mk-head.png'); print(grid(['epic-mm-head.png','mk-head.png',BODY],(0,4,70,98),10,'v2.png',3))
