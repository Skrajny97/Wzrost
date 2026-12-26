# swparts.py: the System's woman taken apart (PixelLab, sw-b1): every part one drawing; his wing whole behind her hair, his closed hand a size smaller
import os
from sysdye import *
import smparts
from smparts import light
b=load('sw-b1.png').load(); HEADF='sw-head.png' if os.path.exists('sw-head.png') else 'in/skin2-system-female-head.png'; SM=smparts.parts()
def cut(P,p=b,no=()): return {v:p[v] for v in (poly(P) if not isinstance(P,set) else P) if p[v][3] and v not in no}
def wing(): return {(x-5,y):c for (x,y),c in SM['wing'].items()}
LEGP=poly([(33,110),(41,101.4),(46,95),(50,92.6),(56,90),(65,90),(65,99),(58,101),(52,104),(47,112),(47,124),(32,124)])
HEM={35:106,36:105,37:104,38:103,39:102,40:103,41:104,42:103,43:102,44:103,45:104,46:105,47:104,48:103,49:102,50:103,51:104,52:105,53:106,54:107,55:108,56:108,57:107,58:105,59:104,60:102,61:100,62:98,63:96,64:94}
def cape():
    S=cut([(47,64),(50,60),(54,62),(57,70),(58,92),(58,109),(40,109),(34,108),(28,116),(12,116),(12,98),(24,87),(38,77)]); S={v:c for v,c in S.items() if v not in LEGP and not (light(c) and v[1]<88) and not (v[0]>=50 and v[1]<88)}
    for v in poly([(48,44),(60,44),(64,70),(65,96),(60,104),(50,106),(36,106),(40,96),(46,80),(47,66)]): S.setdefault(v,H('0d1f26'))
    for x,low in HEM.items():
        for y in range(86,112):
            if y>low and (x>38 or (x,y) not in cutset): S.pop((x,y),None)
        for y in range(90,low):
            if (x,y) not in S or lum(S[x,y])<9 and x>40: S[x,y]=H('0d1f26')
        S[x,low]=K
    for y in range(60,100):                       # two soft folds where body and leg hid it
        for x0,sl in ((57,.10),(50,.30)):
            x=round(x0-(y-60)*sl)
            for i,c in enumerate(('11272f','1b323a','11272f')):
                if (x+i,y) in S and y<HEM.get(x+i,0)-1: S[x+i,y]=H(c)
    return S
cutset={v for v in poly([(26,86),(39,86),(39,109),(34,108),(28,116),(26,116)]) if b[v][3] and v not in LEGP}
def hair():
    P=poly([(55,13),(70,13),(66,18),(65,24),(65,37.6),(60,38),(55,39),(52,42),(51.6,50),(51,56),(48.6,57.4),(45,60.4),(35,60.4),(34,55),(40,52),(33,51),(32,45),(40,42.6),(30,38.6),(31,33),(41,32),(48,24),(52,18)])
    S={v:b[v] for v in P if b[v][3] and not (light(b[v]) and v[0]<54)}
    S={v:c for v,c in S.items() if not (c[1]>c[0]+30 and lum(c)>58 and v[0]<52)}
    for v in poly([(52,38),(64,37),(64,46),(58,54),(52,56),(50,52)]): S.setdefault(v,H('08131a'))       # goes on under the shoulder
    return {v:lift(c) for v,c in S.items()}
def lift(c):
    """the lights along the locks a step brighter, so that black hair shows on a dark road"""
    return tuple(min(255,round(v*1.38)) for v in c[:3])+(255,) if 17<lum(c)<95 and c[2]>c[0]+10 else c
def shoulder(): S=cut([(51,46),(52.4,40.4),(54,37),(59,36.4),(62,38),(64.6,41),(64.6,48),(62.6,49.6),(57,50.4),(52,49)]); return {v:c for v,c in S.items() if not (v[0]<=53 and v[1]<=40 and lum(c)<30)}
def trunk():
    T={}; back={y:58 if y<52 else 58.6 if y<57 else 59 if y<63 else 58 for y in range(38,70)}
    for y in range(38,70):
        for x in range(round(back[y]),78):
            c=b[x,y]; vis=c[3] and (x>=65 if y<50 else x>=62 if y<57 else x>=58)
            if vis: T[x,y]=c
            elif x<66: t=(x-57)/8; T[x,y]=H('101e25' if t<.3 else '1b252c' if t<.75 else '202931')
    for x in range(59,65): T[x,55]=H('2e6f70' if x<61 else '338281')       # the plate's edge runs on to the back
    for y in range(40,70): T[round(back[y]),y]=K
    return {v:c for v,c in T.items() if not (v[0]>=71 and v[1]>=57 and lum(c)<9 and v[0]>72)}
def hip():
    S=cut([(57,69),(69,69),(69,76),(67,81),(64,85.4),(60,88.6),(54,88.6)]); P=poly([(57,69),(68.4,69),(68.4,76),(66,81),(63,85.6),(59,88.6),(55,88),(54,82),(55.4,75)])
    out={}
    for x,y in P:
        c=S.get((x,y)); arm=x<=60 and y<=82
        if arm or c is None or lum(c)<9 and 56<x<66 and y<86:
            t=(x-54)/10; c=H('1b252c' if t<.35 else '202931' if t<.62 else '273038')
        out[x,y]=c
    for y in range(69,88): X=[x for x,yy in out if yy==y]; out[min(X),y]=K
    for x,y in ((55,87),(56,87),(57,87)): out[x,y]=H('2ea9a5')
    return out
def farhip(h): return {(x+7,y-1):(c if lum(c)<9 else (int(c[0]*.6),int(c[1]*.6+3),int(c[2]*.6+4),255)) for (x,y),c in h.items() if 67<=x+7<=75}
def arm():
    S=cut([(48.6,57),(50.4,52),(51.4,49),(58.6,49),(59,56),(58,61),(57,66),(57,74.6),(52,74.6),(50.6,68),(50,63),(48.6,61)]); S={v:c for v,c in S.items() if not (v[0]>57 and v[1]>58) and not (v[0]<=50 and v[1]>=62)}
    from fin import scaled
    HD=smparts.steelhand(0,0); x0,y0=min(x for x,_ in HD),min(y for _,y in HD); small=scaled({(x-x0,y-y0):c for (x,y),c in HD.items()},.88)
    for (x,y),c in small.items(): S[x+x0+5,y+y0+2]=c
    S.update({(52,74):H('40c0b7'),(53,74):H('77f8df'),(54,74):H('77f8df'),(55,74):H('2ea9a5')})
    for y in range(38,51):
        for x,c in zip(range(51,59),('050506','1b252c','273038','2f3942','374850','273038','1b252c','050506')): S.setdefault((x,y),H(c))
    return S
def head(f=None):
    q=load(f or HEADF).load(); return {v:(lift(q[v]) if v[0]<64 or v[1]<20 and v[0]<71 else q[v]) for v in poly([(55.6,13),(72,13),(77,20),(77,33),(74,39),(66,39.4),(60,37),(55.6,36)]) if q[v][3]}
def parts(f=None): h=hip(); return dict(wing=wing(),cape=cape(),hair=hair(),trunk=trunk(),hip=h,farhip=farhip(h),arm=arm(),shoulder=shoulder(),head=head(f))
if __name__=='__main__':
    from row import row
    from walklib import draw
    L=parts(); I=[]
    for n,S_ in L.items(): I.append(draw(S_)); print(n,len(S_),end='; ')
    print(row(I,(10,11,82,118),'b.png',5,5))
