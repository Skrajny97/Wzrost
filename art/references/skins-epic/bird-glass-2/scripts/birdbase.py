# birdbase.py: the bird man so far: body and shoulders of a1, cloak and head of b3, plume of a0 (all PixelLab), one picture bm-1.png
from lib import *
PL=poly([(26,6),(62,6),(80,14),(80,26),(66.6,24.6),(65,22),(64,27),(66,36),(60,35),(58,30),(50,36),(44,48),(26,48)])
def base():
    b=load('bm-b3.png'); p=load('bm-a0.png').load(); r=b.load()
    for v in PL: r[v]=p[v]
    specks(b,6); return b
if __name__=='__main__':
    b=base(); b.save('bm-1.png'); print(b.getbbox())
