# wfin.py: her start frame put together from PixelLab's own parts: gown and sleeve of version 1 (in clear colours), face of head 3, crown of head 4, bodice 1, his cloak and cloud untouched
import wdye,wprep
from PIL import Image
from mend_lib import poly,load
from hint2 import lum
from grid import grid
K=(0,1,6,255); CL=(0,0,0,0); H=lambda h:tuple(int(h[i:i+2],16) for i in (0,2,4))+(255,); N4=((1,0),(-1,0),(0,1),(0,-1)); N8=[(a,b) for a in (-1,0,1) for b in (-1,0,1) if a or b]
CROWN=[(56,0),(84,0),(84,25.9),(61,25.9),(61,23),(56,22)]
def make(face=3,crown=4,body=1,out='fin-W.png'):
    im=wprep.head()[0]; p=im.load(); h=load(f'wh-{face}.png').load(); c=load(f'wh-{crown}.png').load(); b=load(f'wb-{body}.png').load(); M=wprep.head()[1]
    for v in M: p[v]=h[v]
    for v in poly(CROWN): p[v]=c[v]
    for x in range(57,62):                        # the hair under the band's back end as the face's version has it
        for y in range(22,27):
            if h[x,y][3] and not h[x,y][0]>h[x,y][2]+30: p[x,y]=h[x,y]
    near={v for v in poly([(62,26),(67.6,26),(67.6,40),(70.4,44),(70.4,60),(64,60),(62.6,48)]) if h[v][3] and lum(h[v])>96 and abs(h[v][0]-h[v][2])<34}
    far={v for v in poly([(73.6,39),(81,42),(81,49.6),(76,49.6),(74,45)]) if h[v][3] and lum(h[v])>96 and abs(h[v][0]-h[v][2])<34}
    for v in poly([(63,49.6),(66,47),(82,47),(82,74),(63,74)]):
        if v in near or v in far: continue
        p[v]=b[v]
    for v in near|far: p[v]=h[v]
    for v in poly([(79.6,46),(84,46),(84,60),(79.6,60)]):
        if v not in far and not b[v][3]: p[v]=CL
    return im
def border(p,x,y): return any(not(0<=x+a<128 and 0<=y+b<128) or not p[x+a,y+b][3] for a,b in N4)
def clean(im):
    """Only edges, crumbs and his own cloak: no feature is drawn here."""
    p=im.load(); a=load('fin-A2.png').load()
    C=poly([(36,51),(52,51),(52,66),(50.4,84),(48,100),(46,107),(50,113),(51.6,122),(0,122),(0,92),(30,84),(40,66)])     # cloak and cloud as he wears them
    for v in C:
        if v[0]<=50 or not p[v][3]: p[v]=a[v] if a[v][3] else (CL if v[0]<50 else p[v])
    for v in ((60,24),(60,25)): p[v]=CL
    for x in range(52,63):                        # a stray silver point under the collar
        if p[x,51][3] and lum(p[x,51])>120: p[x,51]=(20,19,38,255)
    for v in poly([(33,38),(44,38),(44,48),(33,48)]):          # his collar's old outline in her hair
        if p[v][3] and lum(p[v])<46 and not any(lum(p[v[0]+i,v[1]+j])>=46 and p[v[0]+i,v[1]+j][2]>p[v[0]+i,v[1]+j][0]+16 for i,j in N8): p[v]=CL
    F=poly([(74,25.9),(80,25.9),(80,38),(76,38),(75,41),(72,41)])          # black line before the face, as on his
    for y in range(26,38):
        X=[x for x in range(66,80) if p[x,y][3]]; x=max(X)
        if lum(p[x,y])<150: p[x,y]=K
        elif x<79: p[x+1,y]=K
    for v in [v for v in poly([(40,33),(62,33),(66,40),(66,52),(40,52)])|poly([(76,36),(84,36),(84,52),(76,52)]) if p[v][3]]:
        if border(p,*v) and lum(p[v])<112 and not p[v][0]>p[v][2]+30: p[v]=K
    # hip: the golden leaf that belonged to the old belt, and the black crumbs over the hand
    for v in poly([(63,69),(71,69),(71,75),(66.4,75),(63,72.6)]):
        c=p[v]
        if c[0]>c[2]+16 or lum(c)<14 or lum(c)>120 and v[0]<69: p[v]=(38,37,66,255) if (v[0]+v[1]//2)%3 else (60,61,94,255)
    left={(x,y) for y in range(128) for x in range(128) if p[x,y][3]}              # specks
    while left:
        q=left.pop(); G={q}; Q=[q]
        while Q:
            x,y=Q.pop()
            for i,j in N8:
                u=(x+i,y+j)
                if u in left: left.remove(u); G.add(u); Q.append(u)
        if len(G)<6:
            for v in G: p[v]=CL
    return im
if __name__=='__main__':
    clean(make(3,4,1)).save('fin-W0.png')
    print(grid(['fin-W0.png','fin-A2.png'],(0,2,100,126),10,'v1.png',2)); print(grid(['fin-W0.png'],(34,20,86,92),15,'v2.png',1))
