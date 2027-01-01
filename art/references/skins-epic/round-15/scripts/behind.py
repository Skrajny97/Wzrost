# behind.py: what lies behind her near arm and under her coat, as patterns and masks for PixelLab: (1) she without her near arm: the shoulder's cap, the long hair behind it, the coat's cloth where the hand was; (2) the trousers without the coat
import math
from first import *
im=first(); p=im.load()
skin=lambda c:c[3] and H6(c) in set(SKIN.values()); bone=lambda c:c[3] and lum(c)>58 and red(c)<26 and c[0]>=c[2]-2
ARMP=poly([(61.6,42.6),(65.4,42.6),(65.4,46),(64.4,48),(63.6,50),(62.6,53),(61.6,56),(60.6,59),(60,62),(60,76),(62.4,78),(62.4,84),(60,86),(55,86),(52.6,82),(52.6,75.6),(53.4,70),(53.4,60),(54,57),(56,50),(57,46),(59,44)])
lerp=lambda P,y:next((a[0]+(b[0]-a[0])*(y-a[1])/(b[1]-a[1]) for a,b in zip(P,P[1:]) if y<=b[1]),P[-1][0]) if y>P[0][1] else P[0][0]
def armless():
    o=im.copy(); q=o.load()
    for v in ARMP: q[v]=CL
    TOP=[(58.6,69.6),(56.6,71.6),(54.6,74),(52.6,76.4),(50.6,78.4)]                         # the coat's upper edge, from the rope down to where it is seen again
    for x,y in ARMP:
        if y>=69 and x+.5>=lerp(TOP,y+.5):                     # cloth of the coat: the folds beside it led on
            for a,b in ((6,-5),(8,-7),(5,-4),(-8,7),(-10,9)):
                u=(x+a,y+b)
                if u not in ARMP and bone(p[u]): q[x,y]=p[u]; break
            else: q[x,y]=HX('dad7cf')
        elif y<70 and x<=lerp([(62,44),(62,50),(61,56),(60,62),(57,66),(53,71)],y): q[x,y]=p[x-9,y] if p[x-9,y][3] else HX('0c0a0d')
    for i in range(len(TOP)*6):                                 # the dark line on the coat's upper edge
        t=i/(len(TOP)*6-1)*(len(TOP)-1); j=min(len(TOP)-2,int(t)); a,b=TOP[j],TOP[j+1]; v=(int(a[0]+(b[0]-a[0])*(t-j)),int(a[1]+(b[1]-a[1])*(t-j)))
        if v in ARMP: q[v]=K
    CAP={}                                                       # the cap of the shoulder
    for y in range(43,54):
        for x in range(57,67):
            d=math.hypot((x+.5-63.2)/4.6,(y+.5-48.4)/5.4)
            if d<=1 and (x,y) in ARMP: CAP[x,y]=HX('f0bc96' if (x-63)*.7+(y-48)*.7<-2.6 else 'eab087' if (x-63)*.5+(y-48)*.8<2.2 else 'cb8e71' if (x-63)*.4+(y-48)*.9<3.8 else 'b47a5c')
    for v,c in CAP.items(): q[v]=c
    for x,y in CAP:
        for a,b in N4:
            u=(x+a,y+b)
            if u not in CAP and u in ARMP and u[1]>43: q[u]=K
    m=Image.new('L',(128,128),0)
    for v in ARMP: m.putpixel(v,255)
    return o,m
# ------------------------------------------------ the coat
COATP=poly([(58.6,68.6),(67,70.8),(72.4,71.6),(72,74),(71,76),(70,78),(69,80),(68,82),(67,84),(66,86),(65,87),(64,89),(63,90),(62.4,92),(61,93),(60,95),(59,96),(57.6,98),(56,99.6),(56,103),(54,105),(51,107),(47,110.4),(43.6,110.4),(41,106),(33,112),(20,112),(20,82),(38,82),(46,80),(50,77)])
BACK=[(60.6,70),(58.4,78),(55,87),(51,95),(47.6,102),(45,107),(44,110)]                # the back edge of the trousers
FRONT=[(72.4,71),(68.4,81),(63,90.6),(56,100),(50,107.4),(47,111)]                      # where the trousers are seen beside the coat
def nocoat():
    o=im.copy(); q=o.load(); M=set()
    for v in COATP|{u for u in ARMP if u[1]>=69}|{(x,y) for x in range(52,63) for y in range(69,87)}:
        if p[v][3] or v in ARMP: q[v]=CL; M.add(v)
    for v in HAIRP: q[v]=CL
    for v in ARMP: q[v]=CL
    for v in HAIRP:                                             # a short cap of hair stays on the skull and the nape
        if p[v][3] and v[0]>=65 and v[1]<=39 and v[0]+v[1]*.12>=68.6: q[v]=p[v]
    LINES=(.0,.34,.68)
    for y in range(69,111):
        b,f=lerp(BACK,y+.5),lerp(FRONT,y+.5); L=[int(b+l*(f-b)) for l in LINES]
        for x in range(int(b),int(f)+2):
            if q[x,y][3]: continue
            M.add((x,y)); i=max([j for j,l in enumerate(L) if x>=l] or [0]); n=(L+[int(f)+2])[i+1]-L[i]; t=(x-L[i])/max(1,n)
            q[x,y]=K if x in L else HX('1b1a1c' if t<.35 else '212123' if t<.8 else '121215')
    m=Image.new('L',(128,128),0)
    for v in M: m.putpixel(v,255)
    return o,m
