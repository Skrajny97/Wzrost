# riders_a.py: the three riders in the colours of the first frame as PixelLab drew it (before tint.py)
from fist import *
def r1():
    b=rider1(); p=b.load()
    for y in range(62,70):                    # the one short rope end drawn here makes room for the pair
        for x in range(40,45):
            c=p[x,y]
            if c[3] and lum(c)>58 and redness(c)<24 and x>=41-(y-62)//4+(1 if y<65 else 0): p[x,y]=HX('0e0705')
    tassels(b,at=(45.5,62.5)); p[47,59]=HX('030304'); p[58,59]=CL; p[22,91]=CL; return b
def r2():
    a=rider2(); fist2(a); tassels(a); p=a.load()
    for v in ((61,58),(62,58),(62,59),(63,59),(63,60)): p[v]=CL      # what was left of the long reins
    p[61,57]=HX('050402'); return a
def r3(folds=True):
    from folds import cloth
    a=rider3(); p=a.load()
    if folds: cloth(a,r1(),1,-2)
    for y in range(56,62):                    # what was left of the long reins under the far fist
        for x in range(58,65):
            if p[x,y][3] and H6(p[x,y]) not in ('6b4430','4a2d1f') and (y>=58 or x>=62): p[x,y]=CL
    for y in range(57,62):                    # the rope: no skin colour in it
        for x in range(46,51):
            if p[x,y][3] and redness(p[x,y])>24: p[x,y]=near(p[x,y],BONE)
    for v,h in {(60,56):'a87062',(61,56):'764e47',(62,56):'050402',(61,57):'050402'}.items(): p[v]=HX(h)      # the fist closed where the rein was
    return a
CLOTH={'2c2927':'212123','32302f':'2c2927','3d3d3e':'32302f','0e0705':'090909'}
def cloth_black(im,eye):
    """the black cloth in the blue black of the first frame, not the brown one the smaller drawings took"""
    p=im.load()
    for y in range(eye[1]+10,104):
        for x in range(36,70):
            if y<62 and x<eye[0]-1: continue
            c=p[x,y]
            if c[3] and H6(c) in CLOTH: p[x,y]=HX(CLOTH[H6(c)])
    return im
def rider_a(n): return cloth_black({1:r1,2:r2,3:r3}[n](),(44,32) if n==1 else (48,32))
