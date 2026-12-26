# layers_mf.py: Zmierzchnica, her, in layers: the wings of version 2 in the brighter gold of her portrait, trunk 2 of his round with a narrower waist, his arm slimmer, her own head, hair and furs
import sys
from lib import *
from ridge import ring
import layers_mm as l
from join_mm import part
HEAD=int(sys.argv[2]) if len(sys.argv)>2 and sys.argv[2].isdigit() else 3
P3=dic(load('mf-h3.png')); P2=dic(load('mf-h2.png')); T2=load('mm-a3.png'); part(T2.load(),'mm-t2.png','out/skin2-moth-male-bare-mask.png'); T2=dic(T2)
cut=lambda D,pts:{v:D[v] for v in poly(pts) if v in D}
mv=lambda D,dx,dy=0:{(x+dx,y+dy):c for (x,y),c in D.items()}
amber=lambda c:c[0]>c[2]+30 and c[0]>60; furry=lambda c:c[0]>c[2]+14 and lum(c)>52 and c[0]-c[1]<70
def gold(c):
    """his gold a step brighter and warmer, as on her portrait; the skull whiter"""
    if not (c[0]>120 and c[0]>c[2]+44): return c
    L=lum(c)
    if c[2]>150 and L>200: return H('fffaea')
    R=[(90,'8f5a1c'),(120,'d9922a'),(150,'f2b23a'),(180,'ffc84a'),(205,'ffe08a'),(235,'fff3cf')]
    for (a,ca),(b,cb) in zip(R,R[1:]):
        if L<=b: t=max(0,(L-a)/(b-a)); A,B=H(ca),H(cb); return tuple(round(A[i]+(B[i]-A[i])*t) for i in range(3))+(255,)
    return H(R[-1][1])
def wings():
    keep=l.W3; L=l.lower(); l.W3=dic(load('mm-w2.png')); U=l.upper(); l.W3=keep
    U={v:gold(c) for v,c in U.items()}; L={v:(gold(c) if lum(c)>150 else c) for v,c in L.items()}; return U,L
def trunk():
    keep=l.T1; l.T1=T2; body,near,mid,far=l.trunk(); l.T1=keep
    out={}                                        # a narrower waist: the rows between breast and belt give two pixels at the front, one at the back
    for (x,y),c in body.items():
        t=0 if y<57 or y>69 else math.sin(math.pi*(y-57)/12); d=round(1.6*t); X=x-d if x>=71 else x+round(.9*t) if x<=60 else x; out[X,y]=c
    for y in range(57,70):
        xs=[x for x,yy in out if yy==y]
        if xs: out[max(xs)+0,y]=K if y not in (67,68,69) else out[max(xs),y]
    near={v:gold(c) for v,c in near.items()}; mid={v:gold(c) for v,c in mid.items()}; far={v:gold(c) for v,c in far.items()}
    return {v:gold(c) for v,c in out.items()},near,mid,far
def armp():
    A,F=l.armp(); s=lambda D,cx:place(D,(cx,60),(cx,60),.88,1.0,soft=False); A=s(A,60.4); F=s(F,62.6); return {v:gold(c) for v,c in A.items()},{v:gold(c) for v,c in F.items()}
def head():
    """(face, mask, circlet, throat, front lock; hair behind; near fur; far fur)"""
    fn={v:c for v,c in cut(P3,[(43,37),(66,37),(66,54),(43,54)]).items() if furry(c) and not (57<=v[0]<=64 and v[1]>=51)}; ff={v:c for v,c in cut(P3,[(73,37),(85,37),(85,53),(73,53)]).items() if (furry(c) or c[0]>c[2]+4 and lum(c)<60) and not (v[0]<75 and c[2]>120)}
    face=cut(P3,[(62.6,17),(77,17),(77,37),(74.6,40),(78,50),(64,50),(66,58),(63.6,58),(62,44),(62.6,30)]); face={v:c for v,c in face.items() if v not in fn and v not in ff}
    # hair: the fuller locks of version 2; round the ear and at the circlet's band version 3, so that it joins her face
    fur2={v for v,c in cut(P2,[(43,36),(66,36),(66,54),(43,54)]).items() if furry(c) or c[0]>c[2]+8 and v[1]>37}
    ok=lambda v:v[0]<=66 and 14<v[1]<61 and not (v[0]>=55 and v[1]>=50) and not (v[0]>=54 and v[1]>47)
    hair={v:c for v,c in P2.items() if ok(v) and v not in fur2 and v not in face}; near={v for v in poly([(56,17),(67,17),(67,38),(58,38)])}
    hair.update({v:c for v,c in P3.items() if v in near and ok(v) and v not in face and v not in fn})
    for x,y in poly([(48,36),(66,36),(66,50),(46,50)]):                # under the fur the hair goes on, dark
        if (x,y) not in hair: hair[x,y]=H('191228')
    for D in (face,hair):
        for v in [v for v in D if v[1]<21 and D[v][0]>150]: D[v]=H('2d2343')
    # a high dark collar with a thin golden edge, as on her portrait, instead of the bare neckline
    skin=lambda c:c[0]>c[2]+30 and c[0]>c[1]+20 and c[0]>90
    S=[v for v,c in face.items() if skin(c) and v[1]>=43 and v[0]>=64]
    for x,y in S: face[x,y]=H('3e2c69') if x-y*.0>=72 else H('2d205a') if x>=70 else H('1b1239')
    top={}
    for x,y in S: top[x]=min(top.get(x,99),y)
    for x,y in top.items(): face[x,y]=H('d9922a') if x<70 else H('ffc84a')
    return {v:gold(c) if v[1]<26 else c for v,c in face.items()},{v:(gold(c) if v[1]<26 else c) for v,c in hair.items()},fn,ff
NEAR=[(47,6),(53,6),(59,9),(64,14),(67,20)]; FAR=[(83,5),(78,8),(75,13),(74,20)]
def figure():
    from walk_mm import draw,curve
    from legs_mf import boots,slim
    U,L=wings(); body,near,mid,far=trunk(); A,F=armp(); face,hair,fn,ff=head(); C={}
    lay=C.update; lay(L); lay(U); B=slim(boots(dic(load('mm-fin.png')))); lay(B)
    th=cut(T2,[(59,80),(79,80),(79,101),(61,101)]); lay({v:c for v,c in th.items() if v not in B and not amber(c)})
    lay(far); lay(mid); lay(near); lay(body); lay(F); lay(A); lay(ring(hair) if False else hair); lay(ff); lay(face); lay(fn)
    AN=('6a553e','8b7352','ab9875','c4a982','d4ba94','e9d8ad','f0e2bd')
    for P in (FAR,NEAR): lay(draw(curve(P,0,0,0),AN))
    return C
if __name__=='__main__':
    im=pic(figure()); specks(im,10); im.save(f'mf-c{HEAD}.png'); print('saved',HEAD)
