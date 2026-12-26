# birdwlayers.py: the bird woman taken apart, every part one drawing for all eight frames, in the coordinates of her drawing (the men's frame k=2)
import os,sys
from lib import *
A3=load('bf-a3.png'); A2=load('bf-a2.png'); a=A3.load(); b=A2.load()
h=load('bf-h1.png').load(); hh=load('bf-h3.png').load()            # crest: PixelLab's first drawing, hair: its third
red=lambda c:c[0]>c[1]*1.7 and c[0]>c[2]*1.5 and lum(c)>8
def take(p,P,no=()): return {v:p[v] for v in (poly(P) if not isinstance(P,set) else P) if p[v][3] and v not in no}
LIPS={(70,33):'9c3344',(71,33):'9c3344',(72,33):'86283c',(70,34):'c4495c',(71,34):'c4495c'}
from dye_bird import near as _n,table as _t,TE,TF,TG,TS,hue
MG=_t(('2b1804','4e422c','6a4b23','815c2e','936934','b58a45','c9a462','d6a253','e5be6f','edce79','f5e48b','fdf5b4'))
def tone(S,mask=False,mantle=False):
    """the portrait's own steps, the same as his: gold, emerald, skin; shapes and light stay"""
    out={}
    for v,c in S.items():
        h,s_,b=hue(c); l=lum(c); out[v]=c
        if b<.13 or v in LIPS and mask: continue
        if mask and v[1]>=30 and v[0]<=74 and h<34 and l>60: out[v]=_n(TS,l*.97)
        elif h<30 and s_>.2 and l>34 and not mask: out[v]=_n(TS,l*.97)
        elif 30<=h<75 and s_>.22: out[v]=_n(MG if mask else TG,l*(.93 if mantle else 1.0))
        elif 100<=h<=205 and s_>.3 and not (mask and l>95): out[v]=_n(TF if l>96 else TE,l*1.04)
    return out
def parts():
    mask=take(a,[(61.4,19.6),(72,19.6),(77,24),(79,33),(75,33),(73.6,37),(66.4,37),(65,35),(65,30),(61.4,30)])
    mask={v:c for v,c in mask.items() if not (red(c) and v[0]<67 and v[1]>=30) and not (v[1]<=21 and c[1]>c[0]+8)}
    for v,c in LIPS.items(): mask[v]=H(c)
    neck=take(a,[(66,34.6),(71.6,34.6),(71.6,41),(68.4,41),(66,38)]); neck={v:c for v,c in neck.items() if not (red(c) and lum(c)>50)}
    for v in poly([(66,36),(71.4,36),(71.4,41),(67,41)]): neck.setdefault(v,H('6d4939'))
    lock=take(a,[(61,29),(65.6,29),(65.6,34),(68.4,38.6),(70,40),(70,44.4),(67.4,46),(66.4,49),(67,53.6),(64,53),(62.6,49),(63.4,45),(64.6,43),(64.6,40),(62,37.6),(60.6,35)]); lock={v:c for v,c in lock.items() if red(c) or lum(c)<40 and v[0]>63}
    lock2=take(a,[(70.8,36),(74.6,36),(75,40),(79,43),(80,47.6),(77.6,47.6),(74.4,43.6),(72.4,40.6),(70.8,39.6)]); lock2={v:c for v,c in lock2.items() if red(c) or v[0]>76 and lum(c)<40}
    mantle=take(a,[(49,42),(50,39.6),(53,36.6),(56,35.6),(61.6,35.6),(63.6,39),(65,41.4),(65,45),(62.6,48.4),(57,49),(50.6,48.6)]); mantle={v:c for v,c in mantle.items() if not red(c)}
    farm=take(a,[(74.6,36.6),(80,39),(80,45.6),(76.6,43),(74.6,40)]); farm={v:c for v,c in farm.items() if not red(c)}
    torso={}
    for x,y in poly([(59,48),(66,43),(70,41),(75,43),(79,46),(79.4,51.6),(77,53),(77,56),(76,57),(76,69),(59,69),(59,62),(61,61),(60,54)]):
        c=a[x,y]
        if c[3] and not red(c) and not (x>(74 if 57<=y<=63 else 75) and y>=56): torso[x,y]=c
    for x,y in poly([(56.6,41),(70,41),(70,45),(66,47),(66,53),(60,56),(58,53),(57,49)]):                 # her back and side under arm, mantle and lock: dark leather
        if (x,y) not in torso or red(a[x,y]): torso[x,y]=H('16181b' if x<60 else '1f2225' if y<52 else '282f30' if (x+y)%7==0 else '1f2225')
    back={41:56,42:56,43:56,44:56,45:56,46:56,47:57,48:57,49:57,50:58,51:58,52:58,53:58,54:59,55:59,56:59,57:60,58:60,59:60,60:60,61:60}
    for y,x in back.items():
        for q in [q for q in range(40,x) if (q,y) in torso]: torso.pop((q,y))
        for q in range(x,64): torso.setdefault((q,y),H('1f2225'))
        torso[x,y]=K
    for y in range(57,64): torso[74,y]=K
    hip=take(a,[(55,66),(70.4,66),(71,75),(66,81.4),(63,83.4),(57,83.4),(55,79)])
    farhip={(x+7,y):(int(c[0]*.62),int(c[1]*.62+2),int(c[2]*.66+4),255) if lum(c)>9 else c for (x,y),c in hip.items() if x+7>=68}      # the far plate: the near one once more, seven pixels on and in the shade
    arm=take(a,[(51,48),(61,47),(60,52),(59.4,57),(56,63),(55.6,72),(55,75),(54.4,81),(52,85),(47,85),(45,80),(45,74),(46.6,71),(47,66),(48,57),(50.4,52)]); arm={v:c for v,c in arm.items() if not (red(c) and v[1]<72) and not (v[1]<72 and c[0]>c[1]+16 and lum(c)<34)}
    for x,y in poly([(53,38),(61.6,38),(60.6,48.6),(52.6,49)]): arm.setdefault((x,y),H('0f302a' if x<56 else '11463e' if x<59 else '0b1a16'))
    plume={v:h[v] for v in ((x,y) for x in range(26,78) for y in range(0,32)) if h[v][3] and not red(h[v]) and not (v[0]>=62 and v[1]>=20 and not (h[v][1]>h[v][0]+8 and v[1]<=22 and (v[0]<72 and v[1]<=21 or v[0]>=74))) and v!=(55,3) and not (v[0]>=61 and v[1]>=24)}
    hair={v:hh[v] for v in ((x,y) for x in range(6,62) for y in range(25,77)) if hh[v][3] and hh[v][0]>hh[v][1]*1.6 and hh[v][0]>hh[v][2]*1.4 and hh[v][0]>30 and not (v[0]>=48 and v[1]>=52) and not (v[0]>=52 and v[1]>=38) and v[0]+v[1]<118}
    for x,y in poly([(44,38),(50,36.6),(61.6,33.6),(61.6,37.6),(56,40),(53,45),(51.6,54),(49,63),(46,66.4)]): hair.setdefault((x,y),H('4a1008'))
    R={}
    for x,y in hair: R[y]=max(R.get(y,0),x)
    for y,x in R.items():                         # towards arm and trunk one dark edge
        if y>=39: hair[x,y]=H('240804')
    mask=tone(mask,True); neck=tone(neck); mantle=tone(mantle,mantle=True); farm=tone(farm); torso=tone(torso); hip=tone(hip); farhip=tone(farhip); arm=tone(arm)
    return dict(plume=plume,hair=hair,mask=mask,neck=neck,lock=lock,lock2=lock2,mantle=mantle,farm=farm,torso=torso,hip=hip,farhip=farhip,arm=arm)
PL=[(24,0),(72,0),(80,8),(78,20.6),(72,21.6),(66,20.6),(61.6,20),(61.6,25),(56,26),(28,24)]; HR=[(0,24),(61.4,24),(61.4,30),(60.6,37),(54,38),(50,42),(48,50),(48,72),(0,72)]
S,E,W=(57.0,40.5),(54.4,56.5),(49.8,72.6)
if __name__=='__main__':
    from row import row
    L=parts(); I=[]
    for n,Q in L.items():
        im=Image.new('RGBA',(128,128),CL); p=im.load()
        for v,c in Q.items():
            if 0<=v[0]<128 and 0<=v[1]<128: p[v]=c
        I.append(im); print(n,len(Q),end='; ')
    print(row(I,(4,0,92,90),'v1.png',5,5))
