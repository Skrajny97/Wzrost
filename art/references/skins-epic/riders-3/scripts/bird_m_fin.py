# bird_m_fin.py <head.png>: the bird rider finished: body by /resize, plume in the walk's own pixels, mask and chin by PixelLab; edges, crumbs, metal shades, reins
from headlib import *
import bird_m_head as BH
GOLD=lambda c:c[0]>c[2]+34 and c[0]>=c[1]-2 and c[2]<c[0]*.62
def finish(face=None):
    im,M=BH.head(); p=im.load()
    if face:
        h=hard(face).load()
        for v in M: p[v]=h[v]
    return im
def polish(im):
    p=im.load(); skin=lambda x,y:36<=y<=44 and 41<=x<=48 or 55<=y<=63 and 53<=x<=61
    for y in range(36,95):                        # the resize left reddish and greyish points in the golden rims: all gold in one row of shades
        for x in range(30,66):
            c=p[x,y]
            if not c[3] or skin(x,y) or not (c[0]>c[2]+26 and c[0]>c[1]): continue
            l=lum(c); p[x,y]=H('f7dc8c' if l>200 else 'e5b85c' if l>150 else 'b98638' if l>105 else '7c5422' if l>62 else '3b2a14')
        for x in range(30,66):                    # and pale grey points in the green
            c=p[x,y]
            if c[3] and not skin(x,y) and max(c[:3])-min(c[:3])<26 and lum(c)>96 and y>44: p[x,y]=H('2c6b52')
    for y in range(66,96):                        # the rings of the feathers' eyes: gold or blue, nothing pink between
        for x in range(2,36):
            c=p[x,y]
            if not c[3] or lum(c)<58: continue
            if c[0]>c[1]+6 and c[2]>c[1]-4: p[x,y]=H('6a70c8' if c[2]>c[0]-6 else 'c99a48')
            elif c[0]>c[1] and c[0]>c[2]+20: p[x,y]=H('f0cc78' if lum(c)>170 else 'd9a850' if lum(c)>110 else '9c7430')
    face_line(p,range(35,43),x0=41,top=100); specks(p); reins(p,60,57); return im
if __name__=='__main__':
    im=polish(finish(sys.argv[2] if len(sys.argv)>2 else None)); im.save('z-bm.png'); sizes(im,(44,32)); print(grid(['z-bm.png',BH.BODY],(0,12,70,98),13,'v1.png',2))
