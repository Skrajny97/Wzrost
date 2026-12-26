# moth_w_head.py: hair, skull mask, feelers and fur of the moth woman: the walk's own pixels at the rider's size; mask, cheek and lips are drawn once more by PixelLab
from headlib import *
import moth_w as MW
BODY=sys.argv[1] if len(sys.argv)>1 and sys.argv[1].endswith('.png') else 'p-mw.png'
A_,B_,SC=(68,47+MW.U),(44.4,46.7),.82
HX_,HY_=.74,.80
def head(wing=None):
    """wing: a function that lays the finished wing after the resized hair has gone and before hers comes"""
    im=hard(BODY); p=im.load(); ox,oy,U=MW.ox,MW.oy,MW.U; mv=MW.mv
    like=lambda c:1.25 if lum(c)>150 else 1.15 if lum(c)<10 else 1.0
    HD=mv({v:c for v,c in MW.P['head'].items() if v[1]<46},ox,oy+U); Hd=scaled(HD,SC,A_,B_,like=like)
    H0=mv({v:c for v,c in MW.P['hair'].items() if v[1]<61},ox,oy+U); root=(62,34+U); rr=(B_[0]+(root[0]-A_[0])*SC,B_[1]+(root[1]-A_[1])*SC); Hr=scaled(H0,HX_,root,rr,sy=HY_,like=lambda c:1.25 if lum(c)>88 else 1.1 if lum(c)<12 else 1.0)
    Fu=scaled(mv(MW.P['near-fur'],ox+1,oy+U),SCALE,(0,0),OFF,like=like); Ff=scaled(mv(MW.P['far-fur'],ox,oy+U),SCALE,(0,0),OFF,like=like)
    body=poly96([(43,45),(48,44.6),(56,47),(56,60),(43,60)]); old=poly96([(38,14),(58,14),(58,47),(50,46),(44,46),(42,43),(38,38)])
    for v in old-body: p[v]=CL
    for v in poly96([(0,8),(58,8),(58,26),(0,26)]): p[v]=CL
    violet=lambda c:c[2]>c[0]+8 and c[2]>c[1]+14 or lum(c)<30
    for y in range(20,62):                           # the resized locks go; what of the wing lies behind them comes back with the wing
        for x in range(0,34):
            if p[x,y][3] and violet(p[x,y]): p[x,y]=CL
    def put(S_,line=None):
        for v,c in S_.items():
            if 0<=v[0]<96 and 0<=v[1]<104: p[v]=c
        for v in list(S_) if line else ():
            if lum(S_[v])<=24: continue
            for a,b in N4:
                u=(v[0]+a,v[1]+b)
                if 0<=u[0]<96 and 0<=u[1]<104 and not p[u][3]: p[u]=line
    if wing: wing(p)
    put(Hr); put(Ff,H('3a2412')); put(Hd,K); put(Fu,H('3a2412'))
    face=poly96([(38.8,25.6),(56,25.6),(56,42),(50,45),(43,44),(39,40)]); M={v for v in face&grow(set(Hd),1) if v not in Fu}
    return im,M,Hr
def antennae(p):
    ox,oy,U=MW.ox,MW.oy,MW.U; S_=MW.mv(MW.P['antennae'],ox,oy+U); T=lambda v:(B_[0]+(v[0]+.5-A_[0])*SC,B_[1]+(v[1]+.5-A_[1])*SC); Q={}
    for v,c in S_.items():
        x,y=T(v); u=(math.floor(x),math.floor(y)); Q.setdefault(u,[]).append((abs(x-u[0]-.5)+abs(y-u[1]-.5),c))
    V={u:min(L)[1] for u,L in Q.items()}
    for v in sorted(V,key=lambda v:len(Q[v])):
        n=[(v[0]+a,v[1]+b) for a,b in N8 if (v[0]+a,v[1]+b) in V]
        if len(n)==2 and max(abs(n[0][0]-n[1][0]),abs(n[0][1]-n[1][1]))<=1: V.pop(v)
    for v,c in V.items():
        if 0<=v[0]<96 and 0<=v[1]<104: p[v]=c
    return V
if __name__=='__main__':
    im,M,_=head(); antennae(im.load()); store(im,M,'epic-mw-head','mk-head.png'); print(grid(['epic-mw-head.png','mk-head.png',BODY],(0,4,70,98),10,'v2.png',3))
