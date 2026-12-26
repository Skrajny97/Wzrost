# mount_w_head.py: head, hair and braid of the mountain woman: the walk's own pixels at the rider's size; the face is drawn once more by PixelLab
from headlib import *
import mount_w as DW
BODY=sys.argv[1] if len(sys.argv)>1 and sys.argv[1].endswith('.png') else 'p-dw.png'
dy=DW.OY+DW.U; A_,B_,SC=(68,34+dy),(44.6,37.6),.82
HX_,HY_=.645,.78
def plait(S_,P_=5.0,low=56):
    """the braid as a braid: at this size its strands would only be speckles, so they are laid anew in the walk's own shades, left and right in turn"""
    out={}; rows={}
    for x,y in S_: rows.setdefault(y,[]).append(x)
    y0=min(rows)
    for y,X in rows.items():
        if y>=low: continue
        a,b=min(X),max(X); m=(a+b)/2; t=y-y0
        if y-y0<5 or b-a<3:
            for x in X: out[x,y]=S_[x,y]
            continue
        for x in range(a,b+1):
            s=x-m; f=(t+s*1.15)%P_ if s<=0 else (t-s*1.15+P_/2)%P_
            out[x,y]=H('738292' if f<1.05 else 'c3ced4' if f<2.0 else 'f7fbfc' if f<4.0 else 'dfe7ea')
        out[b,y]=H('566879')
    return out
def head(water=None):
    """water: a function that lays the finished water before ledge and hair come"""
    im=hard(BODY); p=im.load(); mv=DW.mv; P=DW.P
    like=lambda c:2.4 if c[2]>c[0]+50 and c[2]>150 and c[1]<c[2]-40 else 1.5 if lum(c)<90 and c[0]>c[2] else 1.2 if lum(c)>215 or c[0]>c[2]+50 else 1.15 if lum(c)<10 else 1.0
    at=lambda S_: scaled(S_,SCALE,(0,0),OFF,like=like)
    Hd=scaled(mv(P['head'],0,dy),SC,A_,B_,like=like); root=(DW.HR[0],DW.HR[1]+dy); rr=(B_[0]+(root[0]-A_[0])*SC,B_[1]+(root[1]-A_[1])*SC); Hr=scaled(DW.HAIR,HX_,DW.HR,rr,sy=HY_,like=lambda c:1.2 if lum(c)>215 else 1.0)
    Pk,Sh,Ic,Fi,Bo,Br=at(mv(P['peak'],0,dy)),at(mv(P['shelf'],0,dy)),at(mv(P['icicles'],0,dy)),at(mv(P['firs'],0,dy)),at(mv(P['rock'],0,dy)),at(mv(DW.BR,0,dy))
    body=poly96([(43,43),(45,40.4),(47.6,38.6),(56,38),(56,64),(34,64),(34,52),(38,46)]); old=poly96([(0,6),(60,6),(60,42),(50,42.4),(46,43),(40,44),(36,50),(30,52),(0,56)])
    for v in old-body: p[v]=CL
    if water: water(p)
    def put(S_,line=None):
        for v,c in S_.items():
            if 0<=v[0]<96 and 0<=v[1]<104: p[v]=c
        for v in list(S_) if line else ():
            if lum(S_[v])<=24: continue
            for a,b in N4:
                u=(v[0]+a,v[1]+b)
                if 0<=u[0]<96 and 0<=u[1]<104 and not p[u][3]: p[u]=line
    put({v:c for v,c in Pk.items() if v[1]<44}); put(Hr); put(Sh); put(Ic); put(Fi); put(Hd); put(Bo); put(plait(Br))
    face=poly96([(40,27),(56,27),(56,41),(50,42.6),(45,42.6),(40.6,38)]); M={v for v in face&grow({v for v in Hd if Hd[v][0]>Hd[v][2]+18 or lum(Hd[v])<40},1) if v not in Br}; return im,M
if __name__=='__main__':
    im,M=head(); store(im,M,'epic-dw-head','mk-head.png'); print(grid(['epic-dw-head.png','mk-head.png',BODY],(0,8,70,98),10,'v2.png',3))
