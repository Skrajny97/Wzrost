# glasslayers.py: the glass man taken apart, every part one drawing for all eight frames, in the coordinates of the start frame
from lib import *
from walklib import *
from hand import SR
import os
BARE=load('gm-bare.png'); b=BARE.load(); HEADF='gm-head.png' if os.path.exists('gm-head.png') else 'in/skin2-glass-male-head.png'; f=load(HEADF).load()
HEAD_AT=(-1,-1)                                   # upright already: the neck shows, the crown just fits into the picture
def take(p,P,no=()): return {v:p[v] for v in (poly(P) if not isinstance(P,set) else P) if p[v][3] and v not in no}
red=lambda c:c[0]>c[1]+20 and c[0]>c[2]+10
def tone(c): return ramp(SR,(lum(c)-22)/168)
def mend_head(h):
    """the eye a slanting slit of light under a dark lid instead of a closed oval; the firm jaw PixelLab drew for the bird man; the highest point a pixel lower, so that it stays in the picture"""
    ruby=lambda x,y:H('e03138' if x>=74 and y<30 else 'cb1a38' if x>=71 else 'ae1d33' if x>=69 else '9a142d')
    for x in range(68,76):
        for y in range(26,34):
            if (x,y) in h and not (x>=75 and y<33): h[x,y]=ruby(x,y) if y<33 else H('a21b28')
    for v,c in {(68,27):'5b210c',(69,28):'43241c',(70,28):'43241c',(71,29):'43241c',(72,29):'43241c',(73,30):'43241c',(74,30):'43241c',(75,31):'5b210c',(69,29):'f07845',(70,29):'ffe36f',(71,30):'ffffff',(72,30):'ffffff',(73,31):'ffffff',(70,30):'f7a231',(71,31):'fdd046',(72,31):'fff7c5',(74,31):'fdd046',(72,32):'f07845',(73,32):'f7a231',(69,27):'f7a231',(70,27):'fdd046',(71,28):'f7a231',(72,28):'f07845',(68,26):'d65c19',(69,26):'e85f6d',(70,26):'e85f6d'}.items(): h[v]=H(c)
    j=load('bm-fin.png').load(); sk=lambda c:c[3] and c[0]>c[2]+26 and c[1]<c[0]*.82
    for x in range(67,76):
        for y in range(35,41):
            if not (y==35 and x in (70,71)) and (sk(j[x,y]) or x==75 or y==40): h[x,y]=j[x,y] if y<40 and (x<75 or lum(j[x,y])<60) else H('3a1f16')
    for v in ((67,39),(67,40),(68,40)): h.pop(v,None)
    for v in [v for v in h if v[1]<=1]: h.pop(v)
    for v in [v for v in h if v[1]==2]: h[v]=H('5b210c')
    return h
def parts():
    head=take(f,[(48,0),(84,0),(84,30),(79.6,35.2),(76,35.4),(76,40),(68.4,40),(66,37.6),(62,38),(60,33),(50,24)]); head={v:c for v,c in head.items() if not (v[1]>=33 and v[0]<=62)}
    head=mend_head(head)
    sh=load('gm-s4.png').load(); br=load('gm-s1.png').load()
    PP=poly([(40,31),(53,31),(53,26),(56.4,26),(61,33),(62.4,34.6),(66,36),(66.6,46),(63.6,47.6),(62,52),(60,54.8),(55,58.4),(53,61),(50.6,61),(50,55.2),(41,55.4),(39,44)])
    paul={v:sh[v] for v in PP if sh[v][3] and (sh[v][0]>sh[v][1]+14 and sh[v][0]>sh[v][2]+6) and not (v[1]>54 and v[0]>57)}
    for x,y in [v for v in paul if lum(paul[v])>=44]:   # the dark line of the shards is dark red all round
        for i,j in N4:
            v=(x+i,y+j)
            if v not in paul or lum(paul[v])<14: paul[v]=H('2b0508')
    for x,y in list(paul):                        # nothing of the dark trunk under it
        if y>52 and lum(paul[x,y])<26 and not any((x+i,y+j) in paul and lum(paul[x+i,y+j])>50 for i,j in N8): paul.pop((x,y))
    fpaul=take(b,[(74.4,37.4),(82,37.4),(82,50),(78.6,50),(78,43.4)]); fpaul={v:c for v,c in fpaul.items() if v[0]>=75}
    back={53:55,54:55,55:55,56:56,57:56,58:57,59:57,60:57,61:58,62:58,63:58,64:58,65:57}
    torso={}
    for y in range(42,71):
        for x in range(back.get(y,57 if y>=65 else 55),80):
            if b[x,y][3] and (x,y) not in fpaul and not (y<56 and (x,y) in paul and x<66) and not (x>76 and y>=66): torso[x,y]=br[x,y] if 43<=y<=65 and x>=62 and br[x,y][3] else b[x,y]
    for v in poly([(55,40),(66,40),(66,52),(62,56),(56,56),(54.6,48)]): torso.setdefault(v,H('1e0507'))
    for y in range(53,71): torso[back.get(y,56),y]=K
    w=[v for v,c in torso.items() if 44<=v[1]<=60 and min(c[:3])>236]              # two or three white points in the warm heart, no more
    for v in w: torso[v]=H('fff3a6')
    for v in ((71,50),(72,51),(71,52)): torso[v]=H('ffffff')
    neck={}
    for x,y in poly([(66.4,35),(74,35),(74,42),(67,42.4)]): neck[x,y]=H('6d4939' if y<39 or x<69 else 'b47a5c' if x>=71 and y<41 else '97653f')
    collar={v:b[v] for v in poly([(66,41),(76.4,39.4),(76.4,44),(66,44)]) if b[v][3]}
    coat=take(b,[(54.6,70),(69.8,70),(70,90.6),(69,97),(67,105),(66,112),(62,112),(56,108.6),(47.4,102.4),(49.4,97),(51,91),(52.6,86),(53,79)]); coat={v:c for v,c in coat.items() if not (c[2]>c[0]+22 and lum(c)<140 and c[2]>c[1]+20 and c[0]<70)}
    strip=take(b,[(72,71),(76.8,71),(76.8,97),(76,102),(74,102),(71.6,100)])
    farp=take(b,[(77,69),(80,69),(80,112),(76,112),(71.6,107),(71.6,100),(77,101)]); 
    for x,y in poly([(71,71),(78,71),(78.4,108),(73,106)]): farp.setdefault((x,y),H('2b1330' if (x*3+y)%11<3 else '1e0c24'))
    lining={}
    for x,y in poly([(51,49),(61,49),(61,70),(59,96),(53,107),(45,103),(44,80),(48.6,58)]): q=(x+(y-50)*.30)%5.2; lining[x,y]=H('0c1c55' if q<1.1 and y>58 else '030a2c' if q>3.8 else '061034')
    inside={v:H('0a0009' if (v[0]*3-v[1])%17>2 else '1e0c24') for v in poly([(57,69),(77,69),(77,100),(70,107),(60,106),(55,98)])}
    crown={v:c for v,c in head.items() if v[1]<=25 or v[0]<=63 and v[1]<=30}; head={v:c for v,c in head.items() if v not in crown}
    breast={v:c for v,c in torso.items() if 43<=v[1]<=65 and v[0]>=62 and (c[0]>c[2]+60 and c[0]>90 or HX(c) in ('733b15','43241c','2b0b10'))}
    return dict(crown=crown,breast=breast,head=head,paul=paul,fpaul=fpaul,torso=torso,neck=neck,collar=collar,coat=coat,strip=strip,farp=farp,inside=inside,lining=lining)
if __name__=='__main__':
    from row import row
    L=parts(); I=[]
    for n,S in L.items(): I.append(draw(S)); print(n,len(S))
    print(row(I,(44,0,86,114),'v1.png',5,8))
