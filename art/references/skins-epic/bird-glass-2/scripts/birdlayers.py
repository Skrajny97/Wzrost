# birdlayers.py: the bird man taken apart, every part one drawing for all eight frames, in the coordinates of the start frame
from lib import *
from dye_bird import TS
FIN=load('bm-fin.png'); BARE=load('bm-bare.png'); f=FIN.load(); b=BARE.load()
HEAD_AT=(-1,-2)                                   # the head sits a pixel back and two up: the neck shows, he walks upright
def take(p,P,no=()): return {v:p[v] for v in (poly(P) if not isinstance(P,set) else P) if p[v][3] and v not in no}
PLUMEP=poly([(24,4),(62,4),(80,12),(80,24),(76,24),(72,22.6),(66,20.6),(65,22),(65,36),(61.4,35),(59.4,30),(50,36),(44,49),(24,49)])
MASKP=poly([(64.8,20),(68,22),(80,22),(81,36),(76,36),(76,41),(68,41),(66.4,38),(66.4,34.4),(64.8,34)])
gold=lambda c:c[0]>c[2]+50 and c[0]>c[1]+8 and lum(c)>70
def parts():
    plume=take(f,PLUMEP-MASKP); mask=take(f,MASKP)
    for v in list(mask):                          # nothing of the collar comes along
        if v[1]>=35 and v[0]<=67 or v[1]>=39 and v[0]<70: mask.pop(v)
    mantle=take(b,[(47,41.6),(50,39.6),(51,37),(53,35),(58,34.4),(61,36.4),(64,38),(67,41),(69,44),(69,51),(66,51.6),(46,51.4),(45,45)]); mantle={v:c for v,c in mantle.items() if not (v[1]>=50 and v[0]<50) and not (v[1]>=50 and c[1]<c[0]+20 and lum(c)>24)}
    farm=take(b,[(75.6,37),(83,37),(83,52),(77.6,52),(76,48)]); farm={v:c for v,c in farm.items() if not (v[1]>50 and v[0]<78)}
    torso={}
    back={50:54,51:54,52:55,53:55,54:55,55:56,56:56,57:57,58:57,59:57,60:58,61:58,62:58,63:58,64:58,65:58,66:58,67:58,68:58}
    for y in range(44,69):
        for x in range(back.get(y,56),79):
            if b[x,y][3] and (x,y) not in farm and not (y<52 and (x,y) in mantle and x<69): torso[x,y]=b[x,y]
    for v in poly([(52,41),(69,41),(70,46),(69,52),(55,52),(53,48)]): torso.setdefault(v,H('0b1512'))
    for x,y in poly([(74,40),(80,40),(80,50),(76,50)]): torso.setdefault((x,y),H('0b342a'))
    for y in range(50,69): torso[back[y],y]=K
    collar={v:f[v] for v in poly([(59,33),(62,33.6),(66,35.6),(68,38),(71,40),(76,41),(76,46),(72,46),(68,42),(64,38.4),(59,36.4)]) if f[v][3] and v not in mantle and not (f[v][0]>150 and f[v][1]<190 and f[v][2]>90 and v[1]<40) and not (v[0]>68 and v[1]<41 and not gold(f[v]))}
    neck={}
    for x,y in poly([(66,34),(73.6,34),(73.6,42),(72.4,44),(70,42),(66,38)]): neck[x,y]=H('6d4939' if y<39 or x<68 else 'b47a5c' if x>=71 and y<42 else '97653f')
    hip=take(b,[(56.4,69),(72.6,69),(72.6,76),(71,82),(67.4,87.4),(63,89.4),(56,89.4),(54.6,87),(54.6,74)])
    farhip=take(b,[(72.6,69),(78.4,69),(78.4,78),(79.6,82),(79.6,87),(77,87),(76,79),(72.6,77)])
    farhip={v:c for v,c in farhip.items() if not (v[0]>=79 and c[0]>170)}
    return dict(plume=plume,mask=mask,mantle=mantle,farm=farm,torso=torso,collar=collar,neck=neck,hip=hip,farhip=farhip)
if __name__=='__main__':
    from row import row
    L=parts(); I=[]
    for n,S in L.items():
        im=Image.new('RGBA',(128,128),CL); p=im.load()
        for v,c in S.items(): p[v]=c
        I.append(im); print(n,len(S))
    print(row(I,(24,4,84,92),'v1.png',5,7))
