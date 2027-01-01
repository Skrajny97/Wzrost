# bodies.py: the riders out of PixelLab's drawings: the body by PixelLab's /resize of its own big rider, the mane of the sister version laid
# behind it as one piece, the one small head (PixelLab's masked drawing) on top; by script only places, the colours of start.png, crumbs, the short reins
from votes import *
from smallhead import small_head
from hairtop import crown2
T=D+'rider7-epic14-death-two-hands-61-'; O=D+'rider7-epic14-death-one-hand-60-'
H6=lambda c:'%02x%02x%02x'%c[:3]; HX=lambda h:tuple(int(h[i:i+2],16) for i in (0,2,4))+(255,); lum=lambda c:.3*c[0]+.59*c[1]+.11*c[2]
N4=((1,0),(-1,0),(0,1),(0,-1)); N8=N4+((1,1),(1,-1),(-1,1),(-1,-1))
def placed(f,dx,dy):
    im=Image.open(f).convert('RGBA'); o=Image.new('RGBA',(96,104),CL); p=im.load(); q=o.load()
    for y in range(im.height):
        for x in range(im.width):
            if p[x,y][3]>=128 and 0<=x+dx<96 and 0<=y+dy<104: q[x+dx,y+dy]=p[x,y][:3]+(255,)
    return o
def behind(body,other,box):
    """of the other version only the dark locks that lie behind the body, as one piece"""
    p=body.load(); q=other.load(); o=body.copy(); r=o.load()
    for y in range(box[1],box[3]):
        for x in range(box[0],box[2]):
            if not p[x,y][3] and q[x,y][3] and max(q[x,y][:3])<82: r[x,y]=q[x,y]
    return o
# ---- the colours of start.png, each part its own
BONE=[HX(h) for h in 'f0ebe5 e5e2db dad7cf d2ccbf c2beb1 afaa9f a1a097 999589 8f8b81 807c71 726d63 67615c 4f4d46 3d3d3e 32302f 212123 090909 030304'.split()]
SKIN=[HX(h) for h in 'e2ae92 dc9e84 d0937d c78c75 b67a69 a87062 96655b 975e4e 875345 7c4b3f 764e47 66433c 3d1316 290a0a 160302 030304'.split()]
FIRE=[HX(h) for h in '872525 581a1a 441013 3d1316 290a0a 160302 080000 030304 050402 060101'.split()]
DARK=[HX(h) for h in '3d3d3e 32302f 2c2927 212123 1b1a1c 121215 0e0705 090909 060101 050402 030304 000000'.split()]
def lab(c):
    r,g_,b=[(v/255)**2.2 for v in c[:3]]; X=.4124*r+.3576*g_+.1805*b; Y=.2126*r+.7152*g_+.0722*b; Z=.0193*r+.1192*g_+.9505*b; f=lambda t:t**(1/3) if t>.008856 else 7.787*t+16/116
    X,Y,Z=f(X/.9505),f(Y),f(Z/1.089); return 116*Y-16,500*(X-Y),200*(Y-Z)
def near(c,P,wl=1.0): a=lab(c); return min(P,key=lambda k:(wl*(lab(k)[0]-a[0]))**2+(lab(k)[1]-a[1])**2+(lab(k)[2]-a[2])**2)
redness=lambda c:c[0]-max(c[1],c[2])
def colours(im,skin,coat):
    """every pixel in the nearest shade of its own part: skin boxes, the coat with its fire, the rest (bone, black)"""
    p=im.load(); inside=lambda x,y,B:any(a<=x<=c and b<=y<=d for a,b,c,d in B)
    for y in range(104):
        for x in range(96):
            c=p[x,y]
            if not c[3]: continue
            if lum(c)<40 and redness(c)<22: p[x,y]=near(c,DARK)
            elif inside(x,y,coat):
                if lum(c)>150 and redness(c)<60: p[x,y]=near(c,BONE)
                elif redness(c)>14: p[x,y]=near(c,FIRE)
                else: p[x,y]=near(c,BONE)
            elif inside(x,y,skin) and redness(c)>(40 if lum(c)>170 else 24 if lum(c)<45 else 12): p[x,y]=near(c,SKIN)
            elif lum(c)<62: p[x,y]=near(c,DARK)
            else: p[x,y]=near(c,BONE)
def head_on(im,eye):
    p=im.load(); ex,ey=eye; H=small_head(); C={(x+ex-43,y+ey-33):c for (x,y),c in H.items()}
    for y in range(ey-13,ey+9):                  # the old face goes, the mane behind it stays
        for x in range(ex-3 if y<ey+4 else ex-5,min(96,ex+9)):
            if y>=ey+8 and x<ex-1: continue
            p[x,y]=CL
    for v,c in C.items(): p[v]=c
    for y in range(ey+3,ey+11):                  # what is open under the jaw: the dark of the neck
        for x in range(ex-6,ex+5):
            if p[x,y][3]: continue
            if any(p[a,y][3] for a in range(x-6,x)) and any(p[a,y][3] for a in range(x+1,x+7)) and any(p[x,b][3] for b in range(y+1,y+6)) and any(p[x,b][3] for b in range(y-6,y)): p[x,y]=HX('1d0f0f')
def gaps(im,box):
    """what stays open between the mane and the body: the black of the mane"""
    p=im.load(); n=0
    for y in range(box[1],box[3]):
        for x in range(box[0],box[2]):
            if p[x,y][3]: continue
            if any(p[a,y][3] for a in range(x-5,x)) and any(p[a,y][3] for a in range(x+1,x+6)) and any(p[x,b][3] for b in range(y+1,y+6)) and any(p[x,b][3] for b in range(y-5,y)): p[x,y]=HX('030304'); n+=1
    return n
def reins(im,x,y,x0,rows):
    """the long reins go, two short ends stay in front of the fist as on every accepted rider"""
    p=im.load()
    for b in range(rows[0],rows[1]+1):
        for a in range(x0,96):
            c=p[a,b]
            if c[3]: p[a,b]=CL
    for i,(a,b) in enumerate(((0,0),(1,0),(2,1),(3,1),(4,2),(5,2),(-1,2),(0,3),(1,3),(2,4),(3,4),(4,5))):
        if not p[x+a,y+b][3]: p[x+a,y+b]=HX(('6b4430','4a2d1f')[i%2])
def sole(im):
    """one missing pixel under the boot"""
    p=im.load()
    for x in range(48,66):
        if not p[x,93][3] and p[x-1,93][3] and (p[x+1,93][3] or p[x+2,93][3]): p[x,93]=HX('030304')
def crumbs(im,least=6):
    p=im.load(); left={(x,y) for y in range(104) for x in range(96) if p[x,y][3]}; gone=0
    while left:
        q=left.pop(); G_={q}; Q=[q]
        while Q:
            x,y=Q.pop()
            for a,b in N8:
                u=(x+a,y+b)
                if u in left: left.remove(u); G_.add(u); Q.append(u)
        if len(G_)<least:
            for v in G_: p[v]=CL; gone+=1
    return gone
def rider1(stage=9):
    im=placed(T+'1914861187-0.png',7,10); v=placed(T+'533377337-0.png',7,10); im=behind(behind(im,v,(0,0,48,44)),v,(0,0,34,58))
    colours(im,[(24,36,47,62),(48,50,60,60)],[(0,65,40,104)]); head_on(im,(44,32)); crown2(im,(44,32)); gaps(im,(24,34,36,46)); reins(im,59,55,59,(54,66)); sole(im); print('crumbs',crumbs(im)); return im
def rider2(stage=9):
    im=placed(O+'519086167-0.png',7,12); v=placed(O+'1648901635-0.png',7,12); im=behind(behind(im,v,(0,0,48,44)),v,(0,0,36,62))
    colours(im,[(28,37,50,57),(56,50,66,61),(31,62,40,71)],[(0,63,31,104),(32,72,46,104)]); head_on(im,(48,32)); crown2(im,(48,32)); gaps(im,(24,34,40,46)); reins(im,64,55,64,(54,66)); sole(im); print('crumbs',crumbs(im)); return im
def rider3():
    Q=D+'rider7-epic14-death-hand-on-thigh-60-'
    im=placed(Q+'1074837191-0.png',7,12)
    colours(im,[(28,37,50,60),(56,50,66,61),(37,61,47,71)],[(0,66,36,104),(30,73,46,104)]); head_on(im,(48,32)); crown2(im,(48,32)); gaps(im,(24,34,40,46)); reins(im,64,55,64,(54,66)); sole(im); print('crumbs',crumbs(im)); return im
