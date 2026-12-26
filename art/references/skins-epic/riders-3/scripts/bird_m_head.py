# bird_m_head.py: head of the bird man at 0.84 of the walk: plume and mask are the walk's own pixels; PixelLab draws mask, eye and chin once more
from headlib import *
import bird_m as BM
BODY=sys.argv[1] if len(sys.argv)>1 and sys.argv[1].endswith('.png') else 'p-bm.png'
A_,B_,SC=(68,43+BM.U),(44.5,44.6),.81
def layers():
    im,tag=BM.compose(); p=im.load(); L={}
    for v,t in tag.items(): L.setdefault(t,{})[v]=p[v]
    # everything of the plume, also what lies behind mantle and mask
    ox,oy=BM.ox,BM.oy; full=BM.mv(BM.PL,ox+BM.hx,oy+BM.hy+BM.U); full={v:c for v,c in full.items()}
    return im,L,full
def head(debug=False):
    im=hard(BODY); p=im.load(); _,L,full=layers(); like=lambda c:1.3 if lum(c)>190 or c[0]>c[2]+80 and lum(c)>120 else 1.15 if lum(c)<10 else 1
    plume=scaled(full,SC,A_,B_,like=like); face=scaled({**L['neck'],**L['mask']},SC,A_,B_,like=like,need=.5); face={v:c for v,c in face.items() if v[1]<42}
    body=im.copy().load(); mantle=poly96([(25,38),(31,36),(36,33.4),(40,33.4),(43,36),(46,40),(47,44),(47,50),(25,50)])|poly96([(47.6,37),(55,37),(55,50),(48.6,50)])
    old=poly96([(8,10),(52,10),(54,22),(54,36),(48,41),(44,40),(42,35),(39,33),(35,33),(30,36.6),(26,38),(8,40)])
    for v in old:
        if v not in mantle: p[v]=CL
    for v,c in plume.items():
        if 0<=v[0]<96 and 0<=v[1]<104 and v not in mantle: p[v]=c
    for v in list(plume):                         # its dark line
        if v in mantle: continue
        for a,b in N4:
            u=(v[0]+a,v[1]+b)
            if 0<=u[0]<96 and 0<=u[1]<104 and not p[u][3] and lum(plume[v])>24: p[u]=H('020c06')
    for v,c in face.items(): p[v]=c
    for v in list(face):
        for a,b in N4:
            u=(v[0]+a,v[1]+b)
            if not p[u][3]: p[u]=K
    M=poly96([(39,20),(45,20),(55,22),(56,34),(52,41.6),(44,41.6),(41,36),(38.6,33),(38.6,24)])&(grow(set(face),1))
    return im,M
if __name__=='__main__':
    im,M=head(); store(im,M,'epic-bm-head','mk-head.png'); print(grid(['epic-bm-head.png','mk-head.png',BODY],(0,8,70,98),10,'v1.png',3))
