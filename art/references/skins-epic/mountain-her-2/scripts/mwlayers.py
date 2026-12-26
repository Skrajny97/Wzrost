# mwlayers.py: the mountain woman taken apart, every part one drawing for all eight frames, in the coordinates of her drawing (wf-b2)
import os
from lib import *
from mwwater import dic,comps
from mwhint import FACE,ROCK
def masked(n):
    p=Image.open(f'in/skin2-mountain-female-{n}-mask.png').convert('RGB').load(); return {(x,y) for y in range(128) for x in range(128) if p[x,y][0]>128}
B2=dic('wf-b2.png'); T1=dic('wf-t1.png'); T3=dic('wf-t3.png'); H1=dic('wf-h1.png'); H4=dic('wf-h4.png'); L3=dic('wf-l3.png'); MH,MT,ML=masked('head'),masked('trunk'),masked('ledge')
grey=lambda c:max(c[:3])-min(c[:3])<46
green=lambda c:c[1]>c[0]+5 and c[1]>=c[2]
skin=lambda c:c[0]>c[2]+30 and c[0]>c[1]+18 and lum(c)>60
def take(D,P,no=()): return {v:D[v] for v in (poly(P) if not isinstance(P,set) else P) if v in D and v not in no}
def main(S,least=12):
    out={}
    for g in comps(S):
        if len(g)>=least:
            for v in g: out[v]=S[v]
    return out
def edge(S,dark=24):
    lit={v for v,c in S.items() if lum(c)>=dark}; return {v:c for v,c in S.items() if v in lit or any((v[0]+a,v[1]+b) in lit for a,b in N8)}
FIRS=poly([(23,47.4),(24,40),(26,31),(29,28),(32,32),(34,30),(35,25),(37,23),(39,25),(41,33),(44,40),(44,45),(40,46.6),(32,47.6),(27,47.6)])
def slab():
    '''the shoulder plate: a sloping slab of rock, snow on it, moss below'''
    if os.path.exists('mw-slab.png'): return dic('mw-slab.png')
    import mkwf4; return mkwf4.slab()
def mountain():
    if os.path.exists('mw-peak.png'):
        p=dic('mw-peak.png'); low=max(y for x,y in p)
        for x,c in [(x,c) for (x,y),c in p.items() if y==low-1]: p[x,low]=c; p[x-(x<30),low+1]=c; p[x-(x<30),low+2]=c      # it stands two rows higher than it was drawn: its foot, behind the ledge, goes down as far
        return {v:c for v,c in p.items() if not (v[1]>=26 and v[0]<29)}      # nothing of the slate left of the first fir: under the hair it would hang in the air
    import mkwf4; return mkwf4.peak()
def parts():
    rock=slab()
    # head: the softer face of PixelLab's fourth drawing with its ear and the hair on the skull; its whole streaming hair in one piece; the braid of the first with ring and tuft
    U1={v:H1[v] for v in MH if v in H1}; U1.update(take(H1,FACE)); U={v:H4[v] for v in MH if v in H4}; U.update(take(H4,FACE))
    BP=poly([(57.6,28),(61,27),(63,31),(66,35.6),(69,41),(70.6,49),(71.6,57),(71.4,61),(71,64.6),(69.4,67.6),(67.4,66.4),(65.4,61),(63,54),(60.6,46),(59,38)])
    HEAD=poly([(59,14),(74,14),(76,22),(75.6,31),(74,36.6),(66,36.8),(63.6,33.4),(61,30.6),(59.6,28)])
    face={v:c for v,c in U.items() if v in HEAD}; face1={v for v in U1 if v in HEAD}
    braid={v:c for v,c in U1.items() if v in BP and v not in face1 and not (v[1]>62 and not (grey(c) and lum(c)>120))}; braid=main(braid)
    for v in ((70,61),(70,62),(70,63),(70,64),(69,65),(69,66)): braid[v]=H('34495e')      # a line between the white tuft and the buckle
    hair={v:c for v,c in U.items() if v not in face and v not in braid and v not in ROCK and v[0]<61 and v[1]<46 and grey(c)}; hair=main(hair); hair[16,37]=H('33475a')
    for x in range(58,67): face[x,15]=face.get((x,16),H('dfe7ea')) if x>=59 else None; face[x,14]=H('3a4b60')      # one more row on the crown: round, not cut
    face={v:c for v,c in face.items() if c}
    # trunk, belt and buckle; hip plate; the pointed plate in front
    W={v:T1[v] for v in MT if v in T1}
    trunk={v:c for v,c in W.items() if 57<=v[0]<=80 and v[1]<=68 and not (v[0]<61 and v[1]<59) and not (v[1]>=66 and not v[0]>=68) and not (lum(c)>170 and v[0]<66 and v[1]<43) and v not in rock and not (skin(c) and v[1]<42)}
    trunk.update({v:c for v,c in take(T1,[(57,60),(60,60),(60,66),(57,66)]).items()})
    for x,y in poly([(59,36),(66,36),(66,42),(63,50),(60,58),(58,54),(58.6,46)]):      # her side under rock and arm: dark steel
        if (x,y) not in trunk: trunk[x,y]=H('1f2e39') if x>60 else H('16222b')
    for x,y in poly([(49,29),(58,29),(62.6,35),(63,44),(52,44),(47,37)]):          # the shade of the hair on neck and shoulder
        if (x,y) not in trunk and (x,y) not in hair: trunk[x,y]=H('445b6f' if y<=32 else '2a3d52' if y<=35 else '1f2e39')
    for v,c in list(trunk.items()):               # the plates under the breast one step darker, so that arm, buckle and plate part
        if 52<=v[1]<=61 and v[0]>=60 and grey(c) and lum(c)>=24: trunk[v]=(int(c[0]*.66),int(c[1]*.70),int(c[2]*.76),255)
    for v in [v for v in trunk if v[0]>=79 and v[1]>=66]: trunk.pop(v)
    hip=take(T1,[(53,65),(71.6,65),(71.4,75),(66,83.8),(54.6,84),(53,78)]); hip={v:c for v,c in hip.items() if not (v[1]>=76 and green(c)) and not (v[1]>=82 and lum(c)<20 and v[0]>63)}
    front=take(T1,[(70,68),(80,68),(80,80),(76,82),(73,78),(71,74)]); front={v:c for v,c in front.items() if v not in hip and not (green(c) and v[1]>74)}
    for v in ((79,68),(79,69)): front.pop(v,None)
    arm=take(T1,[(49.4,46.6),(58.6,46.6),(58.6,52),(56.6,58),(53,64),(52,72),(53.6,79),(51,85.6),(42,85.6),(42,74),(45,70),(44.6,56),(48,51.6)]); arm={v:c for v,c in arm.items() if v not in rock}
    for x,y in poly([(52,38),(61,38),(59,47),(51,48)]): arm.setdefault((x,y),H('2a3d52' if x<56 else '1f2e39'))
    arm=main(arm,40)
    import birdwlayers                             # the hand: PixelLab's slender hand of the bird woman in steel, closed, in few clear shapes that stay whole when it turns
    arm={v:c for v,c in arm.items() if v[1]<=72}
    ST=[(0,'0d1921'),(.20,'22333f'),(.40,'3c5064'),(.56,'5b7386'),(.72,'7f9db0'),(.86,'b4c8d2'),(1,'f2fbfc')]
    for (x,y),c in birdwlayers.parts()['arm'].items():
        v=(x-2,y)
        if y>=73 and v not in arm: l=lum(c); arm[v]=H('05080c') if l<16 else ramp(ST,max(.10,min(.90,.22+(l-70)/125*.56+(.12 if y<=75 else 0))))
    # the ledge: peak, shelf of snow, icicles, firs
    G={v:L3[v] for v in ML if v in L3}
    firs={v:c for v,c in G.items() if v in FIRS and v[1]<=47 and (green(c) or lum(c)<34 or c[0]>c[2]+14)}; firs=main(firs,20)
    ice={v:c for v,c in G.items() if v[1]>=51 and v[0]<44}
    shelf={v:c for v,c in G.items() if v[1]>=43 and v not in ice and v not in firs and v[0]<56 and not (v[1]<46 and lum(c)<120) and not (v[0]>45 and lum(c)<90) and not (v[0]>47 and v[1]>49)}
    for v in [v for v in shelf if v[0]<26 and lum(shelf[v])<60]: shelf.pop(v)      # nor a thread of it
    pk=mountain()
    for x in range(44,54):                        # its end lies under the rock of the shoulder
        for y in range(44,50):
            if y<=49.4-max(0,x-47)*.8: shelf.setdefault((x,y),H('f2fbfc' if y<47 else 'b6edfb' if y<48 else '80bed8'))
    return dict(rock=rock,head=face,braid=braid,hair=hair,trunk=trunk,hip=hip,front=front,arm=arm,peak=pk,shelf=shelf,icicles=ice,firs=firs)
S,E,W=(56.0,43.5),(52.0,57.6),(47.8,72.0)
if __name__=='__main__':
    from row import row
    from walklib import draw
    P=parts(); print({n:len(q) for n,q in P.items()}); print(row([draw(q) for q in P.values()],(8,4,92,90),'v1.png',6,4))
    im=Image.new('RGBA',(128,128),CL); q=im.load()
    for n in ('peak','hair','shelf','icicles','firs','trunk','front','hip','arm','head','rock','braid'):
        for v,c in P[n].items():
            if 0<=v[0]<128 and 0<=v[1]<128: q[v]=c
    print(row([im],(4,4,92,90),'v2.png',1,14))
