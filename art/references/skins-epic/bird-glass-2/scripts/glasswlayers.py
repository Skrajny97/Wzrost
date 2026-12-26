# glasswlayers.py: the glass woman taken apart, every part one drawing for all eight frames, in the coordinates of the walk's first frame
import os
from lib import *
from glasswbase import upper,gown,shift,edge,navy,UP,GO
from dye_bird import near as _n,table as _t,TS,hue
def glow(S):
    """skin on the game's steps; all the rest as PixelLab drew it"""
    out={}
    for v,c in S.items():
        h,s,b=hue(c); l=lum(c); out[v]=_n(TS,l*1.0) if 10<h<34 and .18<s<.62 and l>70 and c[2]>60 else c
    return out
def crown_hair():
    """crown and hair: PixelLab's drawing of the order gf2 (before it is there: the pattern)"""
    a=os.environ.get('CROWN','gf-c3.png'); b=os.environ.get('HAIR','gf-c2.png')
    if not os.path.exists(a): a=b='gf-hint.png'
    p,q=load(a).load(),load(b).load(); U=upper(); body=set()
    for S in U.values(): body|=set(shift(S,UP))
    G={}; H_={}
    for y in range(0,82):
        for x in range(0,82):
            v=(x,y); c,d=p[v],q[v]
            if y<=34 and x>=48 and c[3] and v not in body and not (navy(c) or lum(c)<20 and navyish(p,x,y)): G[v]=c
            if x<67 and d[3] and v not in body and (navy(d) or lum(d)<26) and not (d[0]>d[2]+10): H_[v]=d
    return G,H_
def navyish(p,x,y): return any(0<=x+a<128 and 0<=y+b<128 and p[x+a,y+b][3] and navy(p[x+a,y+b]) and lum(p[x+a,y+b])>=14 for a,b in N8) and not any(0<=x+a<128 and 0<=y+b<128 and p[x+a,y+b][3] and p[x+a,y+b][0]>p[x+a,y+b][2]+20 for a,b in N8)
DARK=float(os.environ.get('DARK','.82'))             # one step towards the nearly black hair of her portrait
def parts():
    U={n:shift(S,UP) for n,S in upper().items()}; G={n:shift(S,GO) for n,S in gown().items()}
    head=glow(U['head']); neck=glow(U['neck']); arm=glow(U['arm']); trunk=dict(U['trunk'])
    for v,c in list(head.items()):                 # lips: the portrait's red
        if v[0]>=70 and v[1]>=32 and c[0]>c[1]*1.9 and c[0]>90: head[v]=H('b2304a' if v[1]<=33 else '8e1f33')
    for x,y in poly([(57,43),(66,42.4),(66,50),(62,58),(60.4,58),(59,50)]): trunk.setdefault((x,y),H('2d0411' if x<60 else '520810'))
    trunk={v:c for v,c in trunk.items() if v[1]<=68}
    for x,y in poly([(54,41),(63.6,41),(62,49),(54.6,50)]): arm.setdefault((x,y),H('520810' if x<58 else '3a1040'))
    import birdwlayers                             # the hand: PixelLab's hand of the bird woman, closed and slender
    arm={v:c for v,c in arm.items() if v[1]<=72}
    for (x,y),c in birdwlayers.parts()['arm'].items():
        if y>=73 and (x-1,y) not in arm: arm[x-1,y]=c
    breast={v:c for v,c in trunk.items() if 43<=v[1]<=63 and v[0]>=61 and (c[0]>c[2]+60 and c[0]>88 or lum(c)>40 and c[0]>c[2]+25)}      # the panes that light may run through later
    crown,hair=crown_hair()
    R={}
    for x,y in hair: R[y]=max(R.get(y,0),x)
    def calm(c): g=lum(c)/255; return tuple(int((.86*c[i]+.14*g*w)*DARK) for i,w in ((0,215),(1,232),(2,255)))+(255,)      # a little greyer than the glass of the cloak, as on the portrait
    hair={v:calm(c) for v,c in hair.items()}
    for x,y in poly([(47,38),(60,32),(63,33),(62.6,41),(57,46.6),(53,52),(48,56)]):          # behind shoulder and arm: the strands run on in the dark
        if (x,y) not in hair: hair[x,y]=H('0b1226' if (x*2+y*3)%11<4 else '070b18')
    for y in range(36,60):
        X=[x for x,b_ in hair if b_==y]
        if X: hair[max(X),y]=H('02030a')
    return dict(crown=crown,hair=hair,head=head,neck=neck,paul=U['paul'],trunk=trunk,breast=breast,arm=arm,over=G['over'],under=G['under'],strip=G['strip'])
S,E,W=(58.6,45.0),(53.2,58.6),(49.0,72.4)
if __name__=='__main__':
    from row import row
    from walklib import draw
    L=parts(); print({n:len(q) for n,q in L.items()}); print(row([draw(q) for q in L.values()],(0,0,96,126),'v1.png',5,4))
