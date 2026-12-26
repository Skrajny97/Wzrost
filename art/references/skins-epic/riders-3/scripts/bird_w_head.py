# bird_w_head.py: head of the bird woman: plume, mask, hair and locks are the walk's own pixels at the rider's size; mask, eye, cheek and lips are drawn once more by PixelLab
from headlib import *
import bird_w as BW
BODY=sys.argv[1] if len(sys.argv)>1 and sys.argv[1].endswith('.png') else 'p-bw.png'
A_,B_,SC=(69,40+BW.oy+BW.U),(45.2,43.5),.82
def head():
    im=hard(BODY); p=im.load(); ox,oy,U=BW.ox,BW.oy,BW.U; mv=BW.mv
    like=lambda c:1.3 if lum(c)>190 or c[0]>c[2]+80 and lum(c)>120 else 1.15 if lum(c)<10 else 1
    Pm=scaled(mv(BW.PL,ox,oy+U+1),SC,A_,B_,like=like); Fc=scaled({**mv(BW.P['neck'],ox,oy+U),**mv(BW.P['mask'],ox,oy+U)},SC,A_,B_,like=like,need=.5)
    root=(BW.HR[0]+ox,BW.HR[1]+oy+U); rr=(B_[0]+(root[0]-A_[0])*SC,B_[1]+(root[1]-A_[1])*SC)        # the hair's root goes with the head, its length stays inside the picture
    Hr=scaled(BW.HAIR,HX_,BW.HR,rr,sy=HY_,like=lambda c:1.15 if lum(c)>120 or lum(c)<40 else 1.0); low={}
    for x,y in Pm: low[x]=max(low.get(x,0),y)
    Hr={v:c for v,c in Hr.items() if v[1]>low.get(v[0],0)}
    L1=scaled(mv(BW.P['lock'],ox,oy+U),SC,A_,B_,like=like); L2=scaled(mv(BW.P['lock2'],ox,oy+U),SC,A_,B_,like=like)
    Mt=scaled(mv(BW.P['mantle'],ox+1,oy+U),SCALE,(0,0),OFF,like=like)
    old=poly96([(8,4),(56,4),(56,30),(51,40),(47,42),(42,42),(36,38),(30,34),(8,34)]); body=poly96([(41.4,43),(54,41.4),(54,56),(41.4,56)])
    for v in old-body: p[v]=CL
    for v in list(old|poly96([(0,20),(36,20),(36,74),(0,74)])):                                       # the softened hair goes; cloak and feathers behind it stay
        c=p[v]
        if c[3] and c[0]>c[1]+24 and c[0]>c[2]+24 and c[1]<c[0]*.72 and v[1]<68: p[v]=CL
    def put(S_,line=None):
        for v,c in S_.items():
            if 0<=v[0]<96 and 0<=v[1]<104: p[v]=c
        for v in list(S_) if line else ():
            if lum(S_[v])<=24: continue
            for a,b in N4:
                u=(v[0]+a,v[1]+b)
                if 0<=u[0]<96 and 0<=u[1]<104 and not p[u][3]: p[u]=line
    put(L2); put(Hr); put(Mt,K); put(L1); put(Pm,H('020c06')); put(Fc,K)
    M=poly96([(39,20),(46,20),(56,22),(56,34),(51,42.4),(44.6,42.4),(41,37),(38.6,33),(38.6,24)])&grow(set(Fc),1); return im,M
HX_,HY_=.70,.735
if __name__=='__main__':
    im,M=head(); store(im,M,'epic-bw-head','mk-head.png'); print(grid(['epic-bw-head.png','mk-head.png',BODY],(0,4,70,98),10,'v1.png',3))
