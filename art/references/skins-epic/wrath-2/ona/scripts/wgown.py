# wgown.py: her figure without the near arm (fin-Wg.png) and with the slim arm (fin-Wa.png), from PixelLab's parts: gown 1 (folds with the light ridge, silver hem), the brocade of gown 3 laid on the very front edge,
# the golden corner of the first drawing in its own size with quiet cloth around it, arm 1
from PIL import Image
from mend_lib import poly,load
from hint2 import lum
from grid import grid
from wlayers import at,FRONT
K=(0,1,6,255); CL=(0,0,0,0); H=lambda h:tuple(int(h[i:i+2],16) for i in (0,2,4))+(255,); N4=((1,0),(-1,0),(0,1),(0,-1))
def make():
    im=load('wg-1.png'); p=im.load(); g3=load('wg-3.png').load(); w0=load('fin-W0.png').load(); src=load('wg-1.png').load()
    dark=lambda x,y: src[71 if y<84 else 70 if y<92 else 72,y] if False else H('14142a') if (x+y//9)%4 else H('26254a')
    for y in range(71,108):                       # the old place of the panel becomes pleats, the panel goes to the front edge
        F=round(at(FRONT,y)-.4)
        for x in range(73,83):
            if x>F+1: p[x,y]=CL
            elif x==F+1: p[x,y]=K
            elif src[x,y][3] and (lum(src[x,y])>96 or src[x,y][0]>src[x,y][2]+14) and x>=73: p[x,y]=dark(x,y)
            elif not src[x,y][3]: p[x,y]=dark(x,y)
    def brocade(i,y):                             # five columns: silver, check, gold, check, silver, all taken from version 3
        return g3[(74,75,76,75,77)[i],y+(1 if i==3 else 0)]
    for y in range(71,107):
        F=round(at(FRONT,y)-.4); near=F-4 if y<100 else F-4+round((y-99)*.55)
        for x in range(near,F+1):
            i=x-(F-4)
            if y>=100: c=H('d9dbe4') if x==near else H('e0a93f') if (x-near)==1 and y<105 or (x==F-1 and y%2) else H('b4b7c4')
            else: c=brocade(i,y if y>=73 else 73+(y%2))
            if not c[3] or lum(c)<20: c=H('3a3b5e')
            p[x,y]=c
        if near-1>=70 and y>72: p[near-1,y]=K if y%7 else H('0d0d20')
        if y>=100 and near<=F: p[near-1,y]=K
    for y in range(105,122):                      # no crumbs of the old panel under the point
        for x in range(74,82):
            if p[x,y][3] and (lum(p[x,y])>120 or p[x,y][0]>p[x,y][2]+14) and y>106 and y<119: p[x,y]=H('383662')
    b1=load('wb-1.png').load()
    for v in poly([(74,46.6),(84,46.6),(84,53),(74,53)]):      # the breast's upper edge without the far lock, as version 1 of the bodice has it
        p[v]=b1[v]
    p[75,47]=H('b4b7c4')
    for y in range(106,122):                      # the front line under the point runs down without a step
        F=round(79.6+(y-105)*.2)
        for x in range(76,85):
            if x>F+1: p[x,y]=CL
            elif x==F+1: p[x,y]=K
            elif y<119 and (not p[x,y][3] or lum(p[x,y])<8): p[x,y]=H('26254a') if (x+y//7)%3 else H('383662')
    # the golden corner: the leaf as it was drawn first, three pixels further forward, on quiet cloth
    leaf={v:w0[v] for v in poly([(51,99),(62.6,99),(62,106),(60.6,112),(59,120.6),(51,120.6)]) if w0[v][3] and w0[v][0]>w0[v][2]+14 or w0[v][3] and lum(w0[v])>150 and v[1]<104 and v[0]<62}
    for v in poly([(53,113),(63,113),(63,120),(53,120)]):
        if p[v][3] and p[v][0]>p[v][2]+14: p[v]=H('383662')
    for (x,y),c in leaf.items():
        v=(x+3,y-2)
        if p[v][3] and not lum(p[v])>150: p[v]=c
    return im
def slim(im):
    out=im.copy(); p=out.load(); r=load('wr-1.png').load(); g=load('epic-wrath-w-gown.png').load()
    from wlayers import ARMZONE
    P=poly([(53,50),(62.8,50),(63.2,62),(64.6,70),(66,76),(66,85),(57,85),(53,83.6)])
    for v in P:
        if r[v][3] and (r[v]!=g[v] or v[0]<62): p[v]=r[v]
    return out
if __name__=='__main__':
    a=make(); a.save('fin-Wg.png'); b=slim(a); b.save('fin-Wa.png')
    print(grid(['fin-Wg.png','fin-Wa.png'],(38,44,88,124),14,'v1.png',2))
