# glass_m_head.py: head, crown and shard shoulder of the glass king: the walk's own pixels at the rider's size; mask, chin and eye are drawn once more by PixelLab
from headlib import *
import glass_m as GM
BODY=sys.argv[1] if len(sys.argv)>1 and sys.argv[1].endswith('.png') else 'p-gm.png'
A_,B_,SC=(68,43+GM.U),(44.6,42.4),.82
def head(own=False):
    """own: the shards of the shoulder from the walk's pixels too; without it they stay as /resize drew them, slimmer and with clear dark gaps"""
    im=hard(BODY); p=im.load(); full,tag=GM.compose(); q=full.load(); L={}
    for v,t in tag.items(): L.setdefault(t,{})[v]=q[v]
    ox,oy=GM.ox,GM.oy; crown=GM.mv(GM.P['crown'],ox+GM.hx,oy+GM.hy+GM.U); face={**GM.mv(GM.P['neck'],ox+GM.hx,oy+GM.U),**GM.mv(GM.P['head'],ox+GM.hx,oy+GM.hy+GM.U)}; paul=GM.mv(GM.P['paul'],ox+1,oy+GM.U)
    like=lambda c:1.35 if lum(c)>185 else 1.0
    Cn=scaled(crown,SC,A_,B_,like=like); Fc=scaled(face,SC,A_,B_,like=like,need=.5); Fc={v:c for v,c in Fc.items() if v[1]<42}
    Pl=scaled(paul,SCALE,(0,0),(OFF[0],OFF[1]),like=like)                                # the shards exactly where the body has them, but in the walk's own sharp pixels
    old=poly96([(30,6),(56,6),(56,26),(51,33),(50,41),(44,42),(41,38),(38,33),(30,26)]); collar={v for v in poly96([(42,38),(52,38),(54,44),(54,52),(44,52)]) if v[1]>=43}
    if not own:                                   # only head and crown are laid anew
        crown_old=poly96([(36.4,6),(56,6),(56,26),(51,33),(50.6,41),(44,42),(41,38.6),(40.4,30),(36.4,24)])
        for v in crown_old:
            if v not in collar: p[v]=CL
        Pl={}
    for v in (old|set(Pl)|grow(set(Pl),1)) if own else ():
        if v in old and v not in collar: p[v]=CL
    region=grow(set(Pl),1)
    for v in poly96([(20,26),(44,26),(46,40),(46,52),(36,56),(20,52)]) if own else ():                   # the softened shards go, cloak and sleeve behind them stay
        if v not in Pl and p[v][3] and p[v][0]>p[v][2]+30 and v[0]<40 and v[1]<54: p[v]=CL if v[0]<27 or v[1]<46 else H('0a0a24')
    def put(S_,line=None):
        for v,c in S_.items():
            if 0<=v[0]<96 and 0<=v[1]<104: p[v]=c
        for v in list(S_) if line else ():
            if lum(S_[v])<=24: continue
            for a,b in N4:
                u=(v[0]+a,v[1]+b)
                if 0<=u[0]<96 and 0<=u[1]<104 and not p[u][3]: p[u]=line
    put(Pl); put(Cn); put(Fc,K)
    M=poly96([(39,22),(53,22),(54,34),(51,41),(43,41),(40,34)])&grow(set(Fc),1); return im,M
if __name__=='__main__':
    im,M=head(); store(im,M,'epic-gm2-head','mk-head.png'); print(grid(['epic-gm2-head.png','mk-head.png',BODY],(0,4,70,98),10,'v1.png',3))
