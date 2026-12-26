# mwlegs_start.py: the start frame for the mountain woman's legs: the bird woman's straight near leg dressed anew (olive trousers, steel knee plate, cream fur cuff, slim greave, brown boot), all the rest plain pink
from lib import *
from row import row
im=load('in/skin2-bird-female-legs.png'); p=im.load(); src=im.copy().load()
pink=lambda c:c[0]-c[1]>12 and c[2]-c[1]>4
LEG={(x,y) for y in range(68,124) for x in range(52,72) if src[x,y][3] and not pink(src[x,y]) and not (lum(src[x,y])<15 and not any(src[x+a,y+b][3] and not pink(src[x+a,y+b]) and lum(src[x+a,y+b])>=15 for a,b in N8))}
OL=('1c281b','233022','2b3a28','34452e','3d5236','4b5c40','5d694b','697553','5d694b','43543a')
KNEE=poly([(60,95),(63,91),(67.4,90),(67.6,95),(66.6,99),(62,99.4),(60,98)])
CUFF=poly([(55.4,99),(60,98.4),(67.4,98.6),(68,100),(67.4,103.6),(65,104.4),(63,103.6),(61,104.6),(58.6,103.8),(56.6,104.6),(55,103)])
for x,y in LEG:
    c=src[x,y]; l=lum(c)
    if l<15 and (x,y) not in KNEE and (x,y) not in CUFF: continue
    if y<=98: u=(x-56.5)/11.4; p[x,y]=H(OL[max(0,min(9,int(u*10)))])
    elif y>=116: p[x,y]=H('6b4f3b' if x>=63 and y<=119 else '5b4130' if x>=59 and y<=120 else '453228')
    else: p[x,y]=H('453228' if x<=57 else '342520' if x==58 else '8fb0c2' if x==60 else '7896a8' if x<=61 else '556b7c' if x<=62 else '3c4f62')
for x,y in KNEE: p[x,y]=H('f2fbfc' if (y<92 or y<94 and x<63) else '9dbfcb' if x>=64 and y<95 else '7896a8' if y<96 else '556b7c' if y<98 else '3c4f62')
for x,y in CUFF: p[x,y]=H('efe6cf' if y<100 and x>58 else 'e2d8bd' if y<102 and x>57 else 'cdbf9c' if y<103.5 else 'a89c80')
for S in (KNEE,CUFF):
    for x,y in S:
        for a,b in N4:
            v=(x+a,y+b)
            if v not in S and v not in CUFF: p[v]=K if (v not in LEG or v in LEG and S is KNEE) else p[v]
for x,y in LEG:
    if y>104 and lum(p[x,y])<15 and sum(1 for a,b in N4 if p[x+a,y+b][3] and lum(p[x+a,y+b])>=15)>=3: p[x,y]=p[x-1,y] if lum(p[x-1,y])>=15 else p[x+1,y]
im.save('in/skin2-mountain-female-legs.png'); print(row([im,'in/skin2-bird-female-legs.png'],(40,0,92,126),'v1.png',2,10))
