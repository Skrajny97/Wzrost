# best.py: the two designs for the sheet: one head for both (PixelLab's B-2), black outline on face and collar as on the other walks, no loose specks
from PIL import Image
from join import join,load,CL
from mend_lib import poly
from hint2 import lum
K=(0,1,6,255); N4=((1,0),(-1,0),(0,1),(0,-1))
def specks(im,least=5):
    p=im.load(); left={(x,y) for y in range(128) for x in range(128) if p[x,y][3]}
    while left:
        s=left.pop(); C={s}; Q=[s]
        while Q:
            x,y=Q.pop()
            for a in (-1,0,1):
                for b in (-1,0,1):
                    v=(x+a,y+b)
                    if v in left: left.remove(v); C.add(v); Q.append(v)
        if len(C)<least:
            for v in C: p[v]=CL
def gold(c): return c[0]>150 and c[0]-c[2]>60 and c[1]>.62*c[0] and c[2]<235
def outline(im,P,top=150):
    """Border pixels of the face and the collar black, as on the accepted walks."""
    p=im.load(); S=poly(P); E=[v for v in S if p[v][3] and any(not(0<=v[0]+a<128 and 0<=v[1]+b<128) or not p[v[0]+a,v[1]+b][3] for a,b in N4) and lum(p[v])<top and not gold(p[v])]
    for v in E: p[v]=K
def head(im,src,dx,dy):
    """The head of B-2 on another design: the same mask, moved."""
    p=im.load(); q=load(src).load(); k=Image.open('epic-wrath-b-head-mask.png').load()
    for y in range(128):
        for x in range(128):
            if k[x,y]:
                v=(x+dx,y+dy)
                if 0<=v[0]<128 and 0<=v[1]<128: p[v]=q[x,y]
    return im
COL=lambda dx,dy:[[(44+dx,38+dy),(50+dx,36.4+dy),(56+dx,35+dy),(62+dx,34+dy),(66+dx,40+dy),(72+dx,50+dy),(44+dx,51+dy)],[(74+dx,34+dy),(84+dx,40+dy),(84+dx,52+dy),(74+dx,50+dy)],[(74+dx,25+dy),(82+dx,25+dy),(82+dx,41+dy),(73+dx,41+dy)]]
def A(cloak=3): 
    im=join('a-3.png',[(f'm-a-cloak-{cloak}.png','a-cloak')]); head(im,'m-b-head-2.png',-5,-1)
    for P in COL(0,0): outline(im,P)
    p=im.load()                                   # no gap between the collar and the cloak
    for y in range(46,52):
        for x in range(47,58):
            if not p[x,y][3] and any(p[x,k][3] for k in range(y-3,y)) and any(p[x,k][3] for k in range(y+1,y+4)): p[x,y]=K
    specks(im); return im
def B(train=3):
    im=join('b-1.png',[('m-b-head-2.png','b-head'),(f'm-b-train-{train}.png','b-train')])
    for P in COL(5,1): outline(im,P)
    p=im.load()                                   # white crumbs in the hair take the strand's own light
    for y in range(20,46):
        for x in range(26,64):
            if p[x,y][3] and min(p[x,y][:3])>240: p[x,y]=(201,204,218,255)
    specks(im); return im
if __name__=='__main__':
    A(3).save('best-A.png'); A(1).save('best-A1.png'); B(3).save('best-B.png'); B(1).save('best-B1.png')
