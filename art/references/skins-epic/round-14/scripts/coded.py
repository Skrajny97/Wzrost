# coded.py: the walking body in working colours, so that its parts can be told apart in every frame PixelLab draws: the trunk's skin green (the near arm keeps its own),
# the pleats of the trousers grey, two times lighter, so that they stay clear; the way back is the same table read the other way
from body import *
green=lambda c:(round(lum(c)*.30),min(255,round(lum(c)*.95)),round(lum(c)*.40),255)
GREY={'3d3d3e':'7c7c84','32302f':'68686f','2c2927':'5e5e66','212123':'4c4c54','1b1a1c':'3e3e46','121215':'2c2c32','0e0705':'1c1c20','090909':'18181c'}
BOOT=poly([(36,111),(46.5,111),(46.5,113.6),(49,115),(52,118),(53,124),(36,124)])|poly([(78.6,116),(83,114),(88.2,114),(97,118),(97,124),(78.6,124)])
TR=lambda x,y:y>=68 and (x,y) not in BOOT and (x,y) not in ARM and (x,y) not in HAND
def coded(trunk=True,pleats=True):
    o=body2(); q=o.load()
    for y in range(128):
        for x in range(128):
            c=q[x,y]
            if not c[3]: continue
            if trunk and 29<=y<=62 and 57<=x<=77 and (x,y) not in ARM and red(c)>14 and c[1]>=c[2] and not (y<=36 and x>=74) and lum(c)>24: q[x,y]=green(c)
            elif pleats and TR(x,y) and H6(c) in GREY: q[x,y]=HX(GREY[H6(c)])
    return o
