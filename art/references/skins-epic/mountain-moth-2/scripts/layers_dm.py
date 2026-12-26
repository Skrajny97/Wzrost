# layers_dm.py: Duch Gór, him, taken apart: one drawing per layer. Coordinates of the drawing (dm-c1full.png)
from lib import *
from ridge import ring
from join_dm import full
import shade
P=dic(full(3,1)); G1=dic(load('dm-g1.png')); T3=dic(load('dm-t3.png')); H3=dic(load('dm-h3.png')); R1=dic(load('dm-r1.png'))
cut=lambda D,pts:{v:D[v] for v in poly(pts) if v in D}
mv=lambda D,dx,dy=0:{(x+dx,y+dy):c for (x,y),c in D.items()}
blue=lambda c:c[2]-c[0]>62; grey=lambda c:max(c[:3])-min(c[:3])<40; green=lambda c:c[1]>c[0]+8 and c[1]>c[2]
brighter=lambda c,f:(min(255,int(c[0]*f)),min(255,int(c[1]*f)),min(255,int(c[2]*f)),255)
# ---- the ledge: peaks, rock, shelf of snow, icicles, the mossy boulder of the shoulder; it goes on under head and hair
FIR=[(26,48),(26,30),(31,26),(34,20),(39.6,18.4),(44,24),(48,30),(52,40),(52,48)]
def ledge():
    L=cut(G1,[(24,2),(66,2),(66,20),(68,26),(69,40),(70,46),(71,52),(68,56),(60,55),(52,52),(47,54),(44,61),(28,61),(24,50)])
    L={v:c for v,c in L.items() if not (v[1]>=54 and v[0]>=45) and not (v[0]>=64 and v[1]<44 and (c[0]>c[2]+8 or lum(c)>150)) and not (v[1]>52 and v[0]>=44 and blue(c))}
    L={v:c for v,c in L.items() if not (v[0]>=65 and v[1]<42)}
    for y in range(18,46):                        # behind head and hair the slope goes on
        xs=[x for x,yy in L if yy==y]
        if not xs: continue
        m=max(xs)
        top=int(62+(y-18)*.95)
        for x in range(m,min(m+8 if y<42 else m+1,top)): L[x,y]=H('3c4f62') if (x*2+y)%11<2 else H('1f2e39') if (x*2-y)%9<2 else H('2a3d52')
    return L
def firs(L):
    """the three trees: (upper halves, the ledge without them)"""
    F={v:c for v,c in L.items() if v in poly(FIR) and v[1]<=47 and (green(c) or lum(c)<34 and c[2]<=c[1]+14 and any((v[0]+a,v[1]+b) in L and green(L[v[0]+a,v[1]+b]) for a,b in N8) or c[0]>c[2]+14)}
    return F
def background(L,F):
    """rock and sky behind the trees"""
    out=dict(L); sil=lambda x,y: x>=38-(y-15)*.62-1
    for (x,y) in F:
        l=next(((x-i,y) for i in range(1,14) if (x-i,y) in L and (x-i,y) not in F),None); r=next(((x+i,y) for i in range(1,16) if (x+i,y) in L and (x+i,y) not in F),None)
        if y>=45: out[x,y]=H('d4ddde'); continue
        if not sil(x,y): out.pop((x,y),None); continue
        c=L[r] if r else H('2a3d52')
        out[x,y]=c if lum(c)<150 and not green(c) else H('445b6f') if (x*2+y)%5<2 else H('2a3d52')
    for (x,y) in list(out):
        if (x,y) in F and (x-1,y) not in out: out[x,y]=K
    return out
# ---- hair and beard
HAIRP=[(42,24),(52,21),(60,20.6),(66,18.6),(70,18.6),(69,26),(68.4,33),(68,37),(66,41),(58,38.6),(52,41.6),(45,37.6),(41,31)]
def hair():
    S={v:c for v,c in cut(H3,HAIRP).items() if G1.get(v)!=c and grey(c) and lum(c)>92}
    S={v:c for v,c in S.items() if sum((v[0]+a,v[1]+b) in S for a,b in N8)>=2}
    hd=head()
    for x in range(58,69):                        # no hole where the hair leaves the head
        for y in range(20,40):
            v=(x,y)
            if v not in S and v not in hd and sum((x+a,y+b) in S or (x+a,y+b) in hd for a,b in N4)>=3: S[v]=H('bfcacd')
    for v in ((65,26),(65,28),(65,27),(64,26),(64,28)):
        if v not in hd and lum(S.get(v,(0,0,0,255)))<120: S[v]=H('bfcacd')
    return S
def head():
    """skull, face, ear, moustache"""
    D=cut(H3,[(66,18),(82,18),(82,40),(80,43),(72,44),(67,42),(66.4,34),(66,26)]); return {v:c for v,c in D.items() if v not in cut(G1,[(60,18),(66.6,18),(66.6,42),(60,42)]) or lum(c)>92}
def beard():
    D=cut(H3,[(67.4,37),(80,40),(85,46),(85.6,55),(83,62),(70,63),(68,56),(69.6,50),(68.4,44)]); T=T3
    S={v:c for v,c in D.items() if grey(c) and lum(c)>104 and (v[1]<50 or T.get(v)!=c or lum(c)>165) and v[1]<63}
    S={v:c for v,c in S.items() if sum((v[0]+a,v[1]+b) in S for a,b in N8)>=3}; return S
# ---- trunk: breast behind the beard, belly, belt; hip plate; front plate
def trunk():
    B=cut(T3,[(58,51),(70,49),(86,48),(89,56),(87,64),(85,69),(85,76.6),(61,76.6),(57,66)]); bd=beard()
    B={v:c for v,c in B.items() if not blue(c)}
    for v in poly([(66,44),(77,45),(82.6,49),(86.4,54),(87,60),(80,65),(66,65)]):      # the breastplate goes on behind the beard, with a little moss
        if v in bd or v not in B or v[1]<50 or lum(B[v])>150 and v[0]<84 and v[1]<62:
            x,y=v; s=(x-66)/20; B[v]=H('7896a8') if .58<s<.72 and y<58 else H('556b7c') if .4<s<.85 else H('3c4f62') if s>.2 else H('2a3d52')
            if (x*5+y*3)%17<3 and y>56 and s<.5: B[v]=H('416239')
    for x,y in ((71,61),(72,61),(73,62),(72,62),(74,61),(78,63),(79,63),(65,60),(66,60),(66,61)): 
        if (x,y) in B: B[x,y]=H('416239') if (x+y)%2 else H('5d694b')
    for v in [v for v in B if v[1]<54 and v[0]>=79 and v not in poly([(66,44),(77,45),(82.6,49),(86.4,54),(87,60),(80,65),(66,65)])]: B.pop(v)
    # his back under the arm: the round side of the breastplate and a strap instead of black
    for x,y in poly([(59,52),(71,50),(71,65),(60,65),(57.6,60)]):
        if (x,y) in bd: continue
        c=B.get((x,y))
        if c is None or lum(c)<26: t=(x-58)/12; B[x,y]=H('1f2e39') if t<.25 else H('2a3d52') if t<.55 else H('34495e') if t<.8 else H('2a3d52')
    for y in range(52,65): B[58 if y>54 else 59,y]=K
    for x in range(59,70):
        if (x,58) in B: B[x,58]=H('0d1921'); B[x,59]=H('445b6f')
    hip=cut(T3,[(58,76),(75.4,76),(76,82),(74.4,88),(70,93.6),(65,94.6),(60.6,90),(58.4,82)]); hip={v:c for v,c in hip.items() if not blue(c) and not (green(c) and v[1]>86) and not (v[0]>73 and green(c))}
    fr=cut(T3,[(75.4,76),(86,76),(86,90),(82,90),(77,84)]); fr={v:c for v,c in fr.items() if not blue(c)}
    return B,hip,fr
# ---- the heavy arm: the lower half of the gauntlet a step lighter
def armp():
    k=Image.open('out/skin2-mountain-male-arm-mask.png').load(); A={v:c for v,c in R1.items() if k[v] and not blue(c)}
    U={v:c for v,c in A.items() if v in poly([(56,50),(71,50),(71,60),(69.6,66),(66,69.6),(58,70),(56,64)])}
    F={v:c for v,c in A.items() if v in poly([(57,69),(66,69.4),(70,66),(72,68),(72,78),(76,84),(77,92),(71,97),(63,96),(60,88),(57.6,76)])}
    F={v:(brighter(c,1.26) if v[1]>=82 and lum(c)>26 else brighter(c,1.10) if lum(c)>40 else c) for v,c in F.items()}
    U={v:(brighter(c,1.08) if lum(c)>40 else c) for v,c in U.items()}
    hx_=lambda v:v in T3 and T3[v]==A.get(v)
    F={v:c for v,c in F.items() if not (v[0]>=72 and v[1]<80) and not (green(c) and v[1]>76) and not c[0]>c[2]+12}; U={v:c for v,c in U.items() if not c[0]>c[2]+14}; return U,F
if __name__=='__main__':
    import subprocess
    L=ledge(); F=firs(L); BG=background(L,F); B,hip,fr=trunk(); U,FO=armp(); S=[('ledge',BG),('firs',F),('hair',hair()),('head',head()),('beard',beard()),('trunk',B),('hip',{**fr,**hip}),('arm',{**FO,**U})]
    for n,d in S: pic(d).save(f'out/d-{n}.png'); print(n,len(d),end='; ')
    subprocess.run(['python3','view.py','out/v1.png','8','out/d-ledge.png:22,0,76,64','out/d-firs.png:22,14,56,52','out/d-hair.png:40,14,74,46','out/d-head.png:62,14,84,46','out/d-beard.png:64,34,88,66','out/d-trunk.png:54,40,90,80','out/d-hip.png:56,72,88,98','out/d-arm.png:54,48,80,100'])
