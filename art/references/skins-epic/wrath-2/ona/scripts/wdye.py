# wdye.py: her gown in clear dark, middle and light: a touch greyer than his robe, as on her portrait, but not dusty; the gold of the ornaments rich
from PIL import Image
from mend_lib import poly,load
from hint2 import lum
from tint import ramp
HER=[(0,(4,4,11)),(16,(14,14,33)),(34,(32,31,59)),(62,(59,60,94)),(90,(84,86,118)),(118,(113,116,147)),(150,(148,151,178))]
MAP=[(0,0),(6,4),(16,12),(33,22),(44,34),(55,46),(66,60),(78,76),(87,90),(96,104),(106,116),(135,142)]
def line(T,x):
    for (a,ca),(b,cb) in zip(T,T[1:]):
        if x<=b:
            k=(x-a)/(b-a); return ca+(cb-ca)*k if not isinstance(ca,tuple) else tuple(round(p+(q-p)*k) for p,q in zip(ca,cb))
    return T[-1][1]
GOLD=[(40,(52,34,20)),(72,(96,64,26)),(100,(140,98,36)),(120,(176,128,48)),(140,(206,154,62)),(170,(236,190,92)),(210,(251,224,146)),(240,(255,246,214))]
def isgold(c): return c[0]-c[2]>=16 and c[0]>=c[1]
def dye(im,area,gold_area,skin=()):
    p=im.load(); out=im.copy(); q=out.load()
    for x,y in area:
        c=p[x,y]
        if not c[3] or (x,y) in skin: continue
        L=lum(c); r,g,b=c[:3]
        if isgold(c):
            if (x,y) in gold_area: q[x,y]=line(GOLD,L)+(255,)
        elif L<112 and L>8: q[x,y]=line(HER,line(MAP,L))+(255,)
    return out
ROBE_W=[(53,50),(66,50),(66,47),(82,47),(82,121),(47,121),(46,112),(49,100),(51,84),(52,66)]
HAND=[(57,74),(67,74),(67,86),(57,86)]
def make(f='wa-1.png'):
    im=load(f); p=im.load(); A=poly(ROBE_W); S={v for v in poly(HAND) if p[v][3] and p[v][0]>p[v][2]+14}
    return dye(im,A,A-poly(HAND),S)
if __name__=='__main__':
    make().save('wd-1.png')
    from grid import grid
    print(grid(['wa-1.png','wd-1.png','fin-A2.png'],(38,40,84,124),11,'v1.png',3))
