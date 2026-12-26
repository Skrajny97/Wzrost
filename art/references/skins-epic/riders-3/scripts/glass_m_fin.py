# glass_m_fin.py <body.png> [face.png]: the glass king's rider finished: body by /resize, crown and shards in the walk's own sharp pixels, mask and chin by PixelLab; edges, crumbs, reins
from headlib import *
import glass_m_head as GH
def finish(face=None):
    im,M=GH.head(); p=im.load()
    if face:
        h=hard(face).load()
        for v in M: p[v]=h[v]
    return im
def polish(im):
    p=im.load(); skin=lambda x,y:35<=y<=43 and 40<=x<=49 or 52<=y<=62 and 50<=x<=60
    for y in range(44,96):                          # beige and grey points of the resize between the panes: bronze or lead
        for x in range(28,66):
            c=p[x,y]
            if not c[3] or skin(x,y): continue
            if abs(c[0]-c[2])<46 and c[0]>c[2] and 60<lum(c)<215 and c[2]>c[1]*.62: p[x,y]=H('b98a4e' if lum(c)>120 else '7a5230')
    face_line(p,range(27,42),x0=41,top=60); specks(p); reins(p,60,56); return im
if __name__=='__main__':
    im=polish(finish(sys.argv[2] if len(sys.argv)>2 else None)); im.save('z-gm.png'); sizes(im,(46,32)); print(grid(['z-gm.png',GH.BODY],(0,6,70,98),13,'v1.png',2))
