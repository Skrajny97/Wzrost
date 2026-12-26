# moth_m_fin.py <body.png> [face.png]: the moth prince's rider finished: body by /resize, hood and the ring with the skull in the walk's own pixels, mask and chin by PixelLab; feelers as unbroken lines, edges, crumbs, reins
from headlib import *
import moth_m_head as MH
MM=MH.MM
def ring(p):
    """the ring with the small skull straight from the walk's drawing to the rider's size, so that the skull keeps its two eyes"""
    sx,sy=MM.FX*SCALE,MM.FY*SCALE; b=(MM.AT[0]*SCALE+OFF[0],MM.AT[1]*SCALE+OFF[1]); R=scaled(MM.mv(MM.P['ring-and-skull'],MM.ox-0+(53-52),MM.oy),sx,MM.ROOT,b,sy=sy,like=lambda c:1.6 if MM.gold(c) and lum(c)>90 else 1.25 if lum(c)>190 else 1.15 if lum(c)<34 else 1.0,need=.4)
    out={(x-round(max(0,y-b[1])*MM.LEAN),y):c for (x,y),c in R.items()}
    cx,cy=30.2+MM.ox+(53-52),100+MM.oy; X=round(b[0]+(cx-MM.ROOT[0])*sx-round(max(0,b[1]+(cy-MM.ROOT[1])*sy-b[1])*MM.LEAN)); Y=round(b[1]+(cy-MM.ROOT[1])*sy)      # the skull itself is only five pixels wide here: its rows, taken from the walk
    for j,r in enumerate(('.LLLN.','LLLLLM','LOLOLM','LRLRNM','.LLLM.','.LUN..')):
        for i,k in enumerate(r):
            if k!='.': out[X-2+i,Y-3+j]=H({'L':'fff2bc','N':'e8c574','M':'c7954c','O':'5a3010','R':'804f1e','U':'f8e1a9'}[k])
    for v,c in out.items():
        if p[v][3]: p[v]=c
    return out
def finish(face=None):
    im,M,_=MH.head(); p=im.load()
    if face:
        h=hard(face).load()
        for v in M: p[v]=h[v]
    ring(p); return im
def polish(im):
    p=im.load()
    for y in range(50,95):                          # reddish and pinkish points of the resize: gold in the veins, cream in the dots of the hem
        for x in range(1,66):
            c=p[x,y]
            if not c[3]: continue
            L_=lum(c); warm=c[0]>c[2]+18 and c[0]>c[1]+8
            if x<40 and warm and L_>58: p[x,y]=H('fff2bc' if L_>205 else 'e5b956' if L_>168 else 'd19e45' if L_>132 else 'ae7126' if L_>92 else '6f4a22')
            elif x<40 and y>80 and L_>120 and c[0]>=c[1]: p[x,y]=H('f0dcae')
            elif c[0]>c[1]+14 and c[2]>c[1]+4 and L_>95: p[x,y]=H('a59be0' if L_>150 else '8f84cf')
    for y in range(74,95):                          # the boots: black leather without red points
        for x in range(48,67):
            c=p[x,y]
            if c[3] and c[2]<c[0]+14 and lum(c)>12: l=lum(c); p[x,y]=H('3b3b46' if l>52 else '2e2e38' if l>40 else '1f1f27' if l>26 else '12121a')
    for v in [(x,y) for y in range(62,66) for x in range(48,56) if p[x,y][3] and lum(p[x,y])<14 and not p[x,y-1][3]]: p[v]=CL
    face_line(p,range(25,44),x0=41,top=60); specks(p); V=MH.antennae(p); reins(p,60,57); return im
if __name__=='__main__':
    im=polish(finish(sys.argv[2] if len(sys.argv)>2 else None)); im.save('z-mm.png'); sizes(im,(44,32)); print(grid(['z-mm.png',MH.BODY],(0,8,70,98),13,'v1.png',2))
