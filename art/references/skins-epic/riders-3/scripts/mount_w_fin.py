# mount_w_fin.py <body.png> [face.png]: the mountain woman's rider finished: body by /resize, the water of his finished rider, hair, peak, ledge, firs and boulder in the walk's own pixels, face by PixelLab; edges, crumbs, reins
from headlib import *
import mount_w_head as WH
SHIFT=(-1,1)                                         # her ledge hangs a pixel lower and farther back than his
def his_water():
    """every pixel of the water as it stands in his finished picture (his_water.py)"""
    z=hard('dm-water-final.png').load(); return {(x+SHIFT[0],y+SHIFT[1]):z[x,y] for y in range(104) for x in range(96) if z[x,y][3]}
def finish(face=None):
    H2O=his_water(); DEEP={(x-SHIFT[0],y-SHIFT[1]) for x,y in H2O}; BODY=hard(WH.BODY).load(); man=poly96([(33,49),(60,49),(60,97),(47,97),(47,77.4),(37,77.4),(33,74.6),(31.4,72),(31.6,64),(33.4,60.6)])
    def water(p):
        for (x,y),c in H2O.items():
            if y<50 and not 20<=x<=34: continue
            if 0<=x<96 and 0<=y<104 and not (p[x,y][3] and (x,y) in man): p[x,y]=c
    im,M=WH.head(water); p=im.load()
    if face:
        h=hard(face).load()
        for v in M: p[v]=h[v]
    for y in range(49,57):                             # the icicles, too thin for the walk's pixels at this size, as /resize drew them
        for x in range(12,25):
            if BODY[x,y][3] and lum(BODY[x,y])>120: p[x,y]=H('e3fafd' if y<53 else 'a9e5f7')
    wet=lambda c:c[3] and c[2]>c[0]+34
    for y in range(47,75):                             # she is slimmer than he: the deep sheet reaches to her back
        X=[x for x in range(18,36) if wet(p[x,y]) and (x-SHIFT[0],y-SHIFT[1]) in DEEP]
        if not X: continue
        a=max(X); b=next((x for x in range(a+1,a+13) if p[x,y][3]),None)
        if b is None: b=a+3 if y<76 else a+1
        if y>=72: b=min(b,a+3)
        for x in range(a+1,b): p[x,y]=H('2c5d83' if (x-a)==2 and 54<y<72 else '447d9d' if (x-a)==3 and 60<y<76 else '244d70')
        if p[a,y][2]<140 and b>a+1: p[a,y]=H('244d70')
    return im
def arm(p):
    """elbow and forearm in the walk's own pixels at this size: one clean steel tube with its light, a dark line round it"""
    im,tag=WH.DW.compose(); q=im.load(); A=scaled({v:q[v] for v,t in tag.items() if t=='arm'},SCALE,(0,0),OFF,like=lambda c:1.35 if lum(c)>170 else 1.0,need=.4); A={v:c for v,c in A.items() if v[1]>=54 and v[0]<51}
    for (x,y) in list(A):
        for a,b in N4:
            u=(x+a,y+b)
            if u not in A and lum(A[x,y])>30 and u[0]<51 and u[1]>=54: p[u]=H('05080c')
    for v,c in A.items(): p[v]=c
    for x in range(45,52):                          # between forearm and belt only the dark of her buckle, no loose lights
        for y in range(60,64):
            if p[x,y][3] and lum(p[x,y])>96: p[x,y]=H('41566c')
def polish(im):
    p=im.load(); arm(p)
    for y in range(20,95):
        for x in range(3,68):
            c=p[x,y]
            if not c[3]: continue
            skin=24<=y<=42 and 37<=x<=50
            if not skin and x>33 and c[2]>c[0]+70 and c[2]>c[1]+38 and lum(c)>50: p[x,y]=H('4a6076' if lum(c)<110 else '7f97ae')
            if x>=48 and 72<=y<=80 and c[0]>c[1]+16: p[x,y]=H('b7ad93')
    face_line(p,range(26,41),x0=42,top=60,warm=30); fill_holes(p,'244d70',most=6,box=(8,50,34,96)); fill_holes(p,'0f1a28',most=30,box=(28,44,48,66)); specks(p,least=4); reins(p,60,56); return im
if __name__=='__main__':
    im=polish(finish(sys.argv[2] if len(sys.argv)>2 else None)); im.save('z-dw.png'); sizes(im,(45,32)); print(grid(['z-dw.png',WH.BODY],(0,8,70,98),13,'v1.png',2))
