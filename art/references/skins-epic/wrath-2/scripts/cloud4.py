# cloud4.py: A's cloud once more: B's natural cloud is the pattern, a little larger, thinning out backwards; two small pieces of it climb up the folds
from PIL import Image
from mend_lib import poly,load,save
from hint import CL
from hint2 import lum
from parts import piece,put
from dye import CLOAK
from tint import ramp
im=load('fin-A.png'); p=im.load(); src=im.copy().load(); q=load('fin-B.png').load(); B=piece(q,{v for v in poly([(4,104),(40,104),(41,117),(30,121),(4,121)]) if q[v][3] and not (q[v][2]>q[v][0]+22 and lum(q[v])<100)})
left=lambda y:46.4-(y-60)*.37; right=lambda y:51-(max(0,y-100)*.32)
for v in poly([(4,98),(30,98),(31,104),(36,107),(41,109.4),(48,110),(51,112),(50,122),(4,122)]): p[v]=CL
for y in range(103,114):
    for x in range(int(left(y)),int(right(y))+1):
        u=(x-left(y))/(right(y)-left(y)); y0=97+(y-103)%5; X=int(left(y0)+u*(right(y0)-left(y0))); c=src[X,y0]
        if c[3] and lum(c)<96 and (not p[x,y][3] or y>105): p[x,y]=c
put(p,B,(33,112),(45.4,104.2),.42,.46); put(p,B,(33,112),(34,103.6),.36,.40,flip=True)
put(p,B,(38,120),(50.4,119.4),1.16,1.12)
for _ in range(3):                                # no holes and no hard lines inside
    for y in range(99,119):
        for x in range(12,52):
            c=p[x,y]; dark=c[3] and lum(c)<22
            if c[3] and not dark: continue
            up=next((p[x,y-i] for i in range(1,5) if p[x,y-i][3] and lum(p[x,y-i])>60 and p[x,y-i][2]<p[x,y-i][0]+40),None); dn=next((p[x,y+i] for i in range(1,5) if p[x,y+i][3] and lum(p[x,y+i])>60),None)
            if up and dn: p[x,y]=(int(up[0]*.5+dn[0]*.42),int(up[1]*.5+dn[1]*.42),int(up[2]*.5+dn[2]*.44),255)
M=poly([(4,98),(30,96),(34,97),(40,99.6),(43,97),(51,97),(53,108),(54,122),(4,122)])-poly([(52.6,98),(60,98),(60,122),(51,122),(51,113)]); save(im,M,'a-cloud4')
from row import row
print(row(['epic-wrath-a-cloud4.png'],(2,70,74,126),'v1.png',1,14))
