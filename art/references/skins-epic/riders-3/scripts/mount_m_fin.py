# mount_m_fin.py <body.png> <water draft> [face.png]: the mountain man's rider finished: body by /resize, water by PixelLab in the mask at this size, head, hair and beard in the walk's own pixels, face by PixelLab; edges, crumbs, reins
from headlib import *
import mount_m_head as DH, mount_m_water as DW
def finish(water,face=None):
    im,M=DH.head(); p=im.load()
    if face:
        h=hard(face).load()
        for v in M: p[v]=h[v]
    man,ice=DW.clear(p); w=hard(water).load(); m=Image.open('epic-dm-water-mask.png').load(); W=set()
    for y in range(104):
        for x in range(96):
            if m[x,y] and w[x,y][3] and not p[x,y][3]: p[x,y]=w[x,y]; W.add((x,y))
    return im,W
CUT={3:88,4:89,5:89,6:88,7:90,8:91,9:90,10:89,11:91,12:92,13:92,14:91,15:90,16:92,17:93,18:92,19:91,20:90,21:91,22:92,23:91,24:89,25:89,26:88,27:87}     # the torn lower edge on the flank
def foam(p,W):
    """the walk's own foam where the streams strike the flank: small, with its blue flecks, its lower edge torn and hanging, thin towards the tail"""
    F=DW.DM.mv(DW.DM.P['foam'],DW.DM.ox,DW.DM.oy); X=[x for x,_ in F]; Y=[y for _,y in F]
    Q=scaled(F,.60,(max(X)+1,max(Y)+1),(27.2,94.0),sy=.62,need=.45,like=lambda c:1.55 if 100<lum(c)<205 else 1.1 if lum(c)>205 else .8)
    for v in [v for v in W if v[1]>=85 and lum(p[v])>150]: p[v]=CL; W.discard(v)               # PixelLab's flat plate goes
    N={v:c for v,c in Q.items() if v[1]<=CUT.get(v[0],0) and (p[v][3]==0 or v in W)}
    for v,c in N.items(): p[v]=c if lum(c)>95 else H('5396b5'); W.add(v)
    for v in sorted(N):                            # a broken blue rim below, not a line
        x,y=v
        if not p[x,y+1][3]: p[v]=H('447d9d' if (x*5+y)%7<4 else '93ccdf')
def polish(im,W):
    p=im.load()
    for y in range(20,95):                          # reddish, pink and bright blue points of the resize
        for x in range(3,68):
            c=p[x,y]
            if not c[3] or (x,y) in W: continue
            skin=24<=y<=42 and 36<=x<=49
            if not skin and c[2]>c[0]+70 and c[2]>c[1]+38 and lum(c)>50 : l=lum(c); p[x,y]=H('4a6076' if l<110 else '7f97ae')
            if not skin and x<27 and y>40 and c[0]>c[1]+30: p[x,y]=H('4a3226')
            if x>=48 and 72<=y<=80 and c[0]>c[1]+16: p[x,y]=H('b7ad93')
    foam(p,W); fill_holes(p,'244d70',most=4,box=(4,60,32,96))
    face_line(p,range(24,52),x0=41,top=60,warm=30); specks(p,least=5); reins(p,62,57); return im
if __name__=='__main__':
    im,W=finish(sys.argv[2],sys.argv[3] if len(sys.argv)>3 else None); im=polish(im,W); im.save('z-dm.png'); sizes(im,(44,32)); print(grid(['z-dm.png',DH.BODY],(0,8,70,98),13,'v1.png',2))
