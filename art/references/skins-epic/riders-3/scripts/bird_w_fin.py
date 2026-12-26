# bird_w_fin.py <body.png> [face.png]: the bird woman's rider finished: body by /resize, plume, hair and locks in the walk's own pixels, mask, cheek and lips by PixelLab; rings of the feathers, metal shades, edges, crumbs, reins
from headlib import *
import bird_w_head as WH
def finish(face=None):
    im,M=WH.head(); p=im.load()
    if face:
        h=hard(face).load()
        for v in M: p[v]=h[v]
    return im
def polish(im):
    p=im.load(); skin=lambda x,y:34<=y<=44 and 41<=x<=50 or 51<=y<=60 and 50<=x<=60; hair=lambda c:c[0]>c[1]*1.5+10 and c[0]>c[2]*1.9 and c[1]<130
    for y in range(40,95):
        for x in range(34,66):                      # reddish and greyish points in the golden rims: one row of golden shades
            c=p[x,y]
            if not c[3] or skin(x,y) or y<58 and hair(c) and x<50 or y<50 and hair(c): continue
            if c[0]>c[2]+26 and c[0]>c[1]: l=lum(c); p[x,y]=H('f7dc8c' if l>196 else 'e5b85c' if l>146 else 'b98638' if l>100 else '7c5422' if l>58 else '3b2a14')
        for x in range(34,66):
            c=p[x,y]
            if c[3] and not skin(x,y) and max(c[:3])-min(c[:3])<26 and lum(c)>96 and y>44: p[x,y]=H('2c6b52')
    for y in range(64,96):                          # the rings of the feathers' eyes: gold or blue, nothing pink between
        for x in range(1,36):
            c=p[x,y]
            if not c[3] or lum(c)<58 or hair(c) and y<72: continue
            if c[0]>c[1]+6 and c[2]>c[1]-4: p[x,y]=H('6a70c8' if c[2]>c[0]-6 else 'c99a48')
            elif c[0]>c[1] and c[0]>c[2]+20: p[x,y]=H('f0cc78' if lum(c)>170 else 'd9a850' if lum(c)>110 else '9c7430')
    face_line(p,range(35,44),x0=41,top=100); specks(p); print('holes',fill_holes(p,'061a1c',box=(28,44,46,70))); reins(p,59,55); return im
if __name__=='__main__':
    im=polish(finish(sys.argv[2] if len(sys.argv)>2 else None)); im.save('z-bw.png'); sizes(im,(44,32)); print(grid(['z-bw.png',WH.BODY],(0,8,70,98),13,'v1.png',2))
