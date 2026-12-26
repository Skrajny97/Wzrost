# birdfin.py: the bird man's start frame: base, the portrait's colours, a small clean-up of outlines and loose pixels
from lib import *
import birdbase
from dye_bird import dye
from hand import put_hand
CLOAK=poly([(0,50),(50,49.6),(52.4,52),(52.4,63),(51,67),(52.4,72),(55,76),(56.4,80),(56.4,88),(60,90),(61,92),(60,96),(56,100),(51.6,105),(50.4,108),(50.4,124),(0,124)])
PLUME=poly([(26,6),(62,6),(80,14),(80,27),(76,24.4),(72,23.4),(66,21),(64.4,23),(63.6,27),(66,35.4),(60,34),(58,30),(50,36),(44,48),(26,48)])
MANTLE=poly([(46,36),(60,34),(70,42),(70,50),(62,53),(46,51)])|poly([(75,36),(83,40),(83,52),(76,51)])
FACE=poly([(64,20),(76,22),(81,26),(81,37),(75.6,34.6),(67,34.6),(64.4,33)])
SKIN=poly([(66,33.4),(77,33.4),(78,42),(74,46),(67,46),(65.6,38)])|poly([(57,75),(68,75),(68,87),(57,87)])|poly([(78,72),(82,72),(82,82),(78,82)])
GOLDS=('c9a462','936934','a08250','e5be6f','edce79','715327','563f1c','f5e48b')
def fin():
    im=dye(birdbase.base(),CLOAK,PLUME,MANTLE,FACE,SKIN); p=im.load()
    old=[v for v in poly([(57,75.4),(67.6,75.4),(67.6,87),(57,87)]) if p[v][3] and p[v][0]>p[v][2]+14 and p[v][0]>p[v][1]+10 and HX(p[v]) not in GOLDS]
    put_hand(im,0,0,old)
    # the neck: a narrow shade under the jaw, then the dark teal collar whose golden edge runs on to the throat, as on the portrait
    for v in ((69,39),(70,39)): p[v]=H('97653f')
    for v in ((69,40),(70,40),(71,40),(72,40),(73,40),(74,40)): p[v]=H('3a1f16')
    for v in ((68,41),(68,40)): p[v]=H('0b342a')
    for x in range(69,75):
        for y in range(41,45):
            if HX(p[x,y]) in ('6d4939','97653f','c9a462','3a1f16','181710','150803') or p[x,y][0]>p[x,y][2]+20: p[x,y]=H('072a33' if (x+y)%5 else '0b433c')
    for v,h in {(69,40):'edce79',(70,41):'e5be6f',(71,42):'edce79',(72,43):'e5be6f',(73,44):'c9a462',(74,42):'c9a462',(74,43):'a08250',(70,42):'020801',(71,43):'020801',(69,41):'020801',(72,44):'020801'}.items(): p[v]=H(h)
    return im
if __name__=='__main__':
    from row import row
    f=fin(); f.save('bm-fin.png'); print(row(['p-bird-flip.png','bm-1.png','bm-fin.png'],(6,4,100,126),'v1.png',3,8))
