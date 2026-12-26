# guide_b.py: the pattern of design B: the man of a-3 without the cloak, his robe drawn on as a rough sketch with a long skirt, a short train ending in cloud and a wider sleeve; PixelLab draws the real thing
import sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art3']
from PIL import Image
from finish3 import inside
import math
CL=(0,0,0,0); K=(0,1,6,255); H=lambda h:tuple(int(h[i:i+2],16) for i in (0,2,4))+(255,); N4=((1,0),(-1,0),(0,1),(0,-1))
poly=lambda P:{(x,y) for y in range(128) for x in range(128) if inside(P,x+.5,y+.5)}
im=Image.open('a-3.png').convert('RGBA'); p=im.load()
for y in range(128):
    for x in range(128): p[x,y]=p[x,y][:3]+(255,) if p[x,y][3]>=128 else CL
src=im.copy().load()
for v in poly([(12,48.6),(55,48.6),(53,62),(52,80),(51.6,101),(56,104),(47,120),(12,120)]): p[v]=CL
def cloth(P,fold,cols,edge=True):
    S=poly(P)
    for x,y in S:
        t=(fold(x,y)*10)%10; p[x,y]=H(cols[0] if t<3 else cols[1] if t<6.4 else cols[2])
    if edge:
        for x,y in S:
            if any((x+a,y+b) not in S for a,b in N4): p[x,y]=K
    return S
def line(P,h,w=1):
    for (x0,y0),(x1,y1) in zip(P,P[1:]):
        n=int(max(abs(x1-x0),abs(y1-y0))*2)+1
        for i in range(n+1):
            x,y=x0+(x1-x0)*i/n,y0+(y1-y0)*i/n
            for k in range(w): p[int(x)+k,int(y)]=H(h)
leg=[(66,74),(77,74),(78,100),(74,101),(74,113),(81,119),(81,124),(63,124),(64,101),(65,88)]
boots={v:src[v] for v in poly([(62,99),(76,99),(76,113),(82,118),(82,124),(62,124)]) if src[v][3]}
back={v:src[v] for v in poly([(47,101),(63,101),(63,122),(58,122)]) if src[v][3]}
# his back and waist, bare of any cloak
cloth([(54,48.4),(66,48.4),(66,70),(54.4,70),(54.6,60)],lambda x,y:(x+(y-49)*.1)/6.0,('14152a','1e1f3d','2a2a50'))
# the long skirt: close to the hip, then flaring into the train
S=cloth([(54,66),(73,68.6),(71.6,82),(69,96),(66,108),(62,117),(50,119),(36,120),(22,120),(14,118.6),(23,115),(33,109),(41,101.6),(47,92),(51,80)],lambda x,y:(x+(max(0,y-74)**1.35)*.36*(1-(x-40)/44))/7.0,('14152a','232448','383560'))
for v,c in boots.items(): p[v]=c
line([(72,69),(70.8,80),(68,94),(65.4,107),(61.4,116)],'c9ccda'); line([(61,116),(49,118),(38,119)],'9da1b6')
# its end is cloud
for cx,cy,r,l,d in ((24,116.6,4.6,'9a96ba','4a4470'),(31,113,4.6,'8d88ae','4a4470'),(17,118,3.6,'7d789e','3c375e'),(37,117,4,'7d789e','3c375e'),(29,119,3.6,'6d688f','332f52')):
    for y in range(128):
        for x in range(128):
            q=math.hypot(x+.5-cx,(y+.5-cy)*1.15)
            if q<=r and y<122: p[x,y]=K if q>r-1 and not p[x,y][3] else H(l if (y+.5-cy)<-r*.15 and q<r-1.4 else d)
# the wide bell sleeve, straight down from the arm, its lower point at the knee
hand={v:src[v] for v in poly([(58,74),(67,74),(67,84),(58,84)]) if src[v][3] and src[v][0]>src[v][2]+20}
cloth([(66,76),(70,79),(66,88),(59.6,95),(58,93),(60,85)],lambda x,y:0,('241433','241433','241433'))
cloth([(54.4,49),(65,49.4),(66.6,62),(68,75.6),(64,79.6),(60.6,86),(58.6,95),(55.6,93),(53.4,82),(53,64)],lambda x,y:(x+(y-49)*.06)/4.6,('191a33','2b2b52','443f70'))
line([(67.6,76),(63.6,80),(60.4,86.4),(58.4,94)],'dfe2ec'); line([(66.6,76),(62.6,80),(59.4,86.4),(57.4,93)],'9da1b6')
for (x,y),c in hand.items(): p[x+4,y+4]=c
# longer hair
for P,h in (([(47,24),(40,22),(33,23),(28,26)],'c9ccda'),([(47,25),(40,23),(34,24)],'8d909f'),([(43,29),(36,31),(30,31),(24,34)],'c9ccda'),([(43,30),(36,32),(30,32)],'8d909f'),([(48,34),(42,37),(37,38),(32,42)],'b1b4c4'),([(48,35),(42,38),(38,39)],'73768a')): line(P,h)
from hint import head
head(p); im.save('guide-b.png'); print(im.getchannel('A').getbbox())
