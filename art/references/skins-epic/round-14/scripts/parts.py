# parts.py: the first frame taken apart: the mane, the coat with its fire, the near arm; and the patterns for the two orders that close what they hide:
# the body without its coat (only for PixelLab to walk), the man without his near arm
from PIL import Image
from tint import H6,HX,start
CL=(0,0,0,0); K=HX('030304'); N4=((1,0),(-1,0),(0,1),(0,-1)); N8=[(a,b) for a in (-1,0,1) for b in (-1,0,1) if a or b]
lum=lambda c:.3*c[0]+.59*c[1]+.11*c[2]; red=lambda c:c[0]-max(c[1],c[2])
def inside(P,x,y):
    r=False; j=len(P)-1
    for i in range(len(P)):
        (a,b),(c,d)=P[i],P[j]
        if (b>y)!=(d>y) and x<(c-a)*(y-b)/(d-b)+a: r=not r
        j=i
    return r
poly=lambda P:{(x,y) for y in range(128) for x in range(128) if inside(P,x+.5,y+.5)}
im=start(); p=im.load()
for y in range(95,111):                       # the red lining between the legs in the trousers' black (it would flicker once he walks)
    for x in range(60,70):
        if p[x,y][3] and red(p[x,y])>20: p[x,y]=HX('090909')
from calm import calm,rect                    # beads, rope, rope ends, bandage without chequered single points
calm(p,rect(60,31,77,45),40); calm(p,rect(56,61,82,69)); calm(p,rect(66,69,86,88)); calm(p,rect(47,61,57,73))
p[48,62]=HX('7e5445')
skin=lambda c:c[3] and red(c)>20 and lum(c)>40 and c[1]>=c[2]+4
# ---- the mane: every dark pixel behind the head and the shoulder; one dark line stays round the skin and the skull
R=poly([(30,8),(67,8),(67,16.5),(66,17),(66,21),(68,21.4),(68,30),(66,32),(63,33.6),(60,35),(56,36),(52.6,38.6),(51,42),(50,47),(48.2,49),(48.2,57),(30,58)])
MANE={v:p[v] for v in R if p[v][3] and max(p[v][:3])<75}
LINE={v for v in MANE if any(skin(p[v[0]+a,v[1]+b]) for a,b in N4)}
# ---- the near arm: upper arm with the shoulder, forearm in its bandage, fist; each with its own dark line
SH=[(47,61.6),(47,55),(47.6,49),(49,43),(51,38.6),(54,35.6),(58,34),(61.4,34),(62,37),(62.6,41),(61.6,44),(61,45),(60,47.6),(60,51),(59,55),(57.4,57.4),(57.6,61.6)]
FO=[(47,61),(58.4,61),(58.4,66),(58.8,70),(58.8,73.4),(51.4,73.4),(50,69),(48,65)]
FI=[(51.6,73),(62,73),(63,76),(63,80),(61,82),(53,82),(51.6,79)]
def arm():
    A={}
    for v in poly(SH)|poly(FO): 
        if p[v][3] and not (v in MANE and v not in LINE): A[v]=p[v]
    f={v for v in poly(FI) if skin(p[v]) or (red(p[v])>6 and lum(p[v])<60)}
    for v in f: A[v]=p[v]
    for x,y in f:
        for a,b in N8:
            u=(x+a,y+b)
            if u not in A and p[u][3] and lum(p[u])<22: A[u]=p[u]
    return A
# ---- the coat and its fire
EDGE={69:69,70:69,71:69,72:69,73:69,74:68,75:68,76:67,77:67,78:66,79:66,80:65,81:65,82:64,83:64,84:63,85:62,86:62,87:61,88:60,89:59,90:59,91:58,92:57,93:57,94:56,95:56,96:55}
ROWS={97:[(23,53)],98:[(23,53)],99:[(26,53)],100:[(26,52)],101:[(26,51)],102:[(26,41),(44,50)],103:[(25,41),(44,49)],104:[(25,40),(44,47)],105:[(31,36),(43,45)],106:[(31,33),(43,43)],107:[(31,32),(42,42)],108:[(31,31)]}
ARM=arm()
def coat():
    C={}
    for y in range(68,109):
        X=[(20,EDGE[y])] if y in EDGE else ROWS.get(y,[])
        for a,b in X:
            for x in range(a,b+1):
                if p[x,y][3] and (x,y) not in ARM and not (y<=72 and x<59): C[x,y]=p[x,y]
    return C
COAT=coat()
def paint(D,im=None):
    o=im or Image.new('RGBA',(128,128),CL); q=o.load()
    for v,c in D.items(): q[v]=c
    return o
def without(*D):
    o=im.copy(); q=o.load()
    for d in D:
        for v in d: q[v]=CL
    return o
