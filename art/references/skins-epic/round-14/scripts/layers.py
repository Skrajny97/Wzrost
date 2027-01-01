# layers.py: what is one drawing in all eight frames, each cut from PixelLab's own pictures: the head, the trunk (with the side PixelLab drew under the arm),
# the coat with its fire, the mane, the rope ends with the front edge of the coat
import math
from body import *
AD=Image.open(DR+'epic14-death-armless-1143357795-0.png').convert('RGBA'); ADM=Image.open(INP+'walks/epic14-death-armless-mask.png').convert('L')
# that picture was drawn in the first skin table; the same shades in the table kept now
OLD={'97653f':'9f6b50','895c3d':'88624d','7a5038':'7e5445','744f3e':'7e5445','6d4939':'6d4a38','5a3a28':'5c3629','dfa47f':'e0a87f','c38769':'c18664','a5704f':'a67359'}
def under():
    """the man without the near arm: start.png outside the mask, PixelLab's side, rope and cloth inside it"""
    o=without(M,ARM); q=o.load(); a=AD.load()
    for y in range(128):
        for x in range(128):
            if ADM.getpixel((x,y)): c=a[x,y]; q[x,y]=(HX(OLD.get(H6(c),H6(c))) if c[3]>=128 else CL)
    return o
U=under(); u=U.load()
SKULL=poly([(66,10),(84,10),(84,37),(75,37),(73,36.4),(71,35),(70,34),(69,33),(68.2,30),(68,26),(68,21.4),(66,21),(66,17),(66.4,13)])
HEAD={v:p[v] for v in SKULL if p[v][3] and not (skin(p[v]) and v[0]<74) and v not in MANE}
HEAD.update({v:p[v] for v in SKULL if p[v][3] and v[1]<20 and v[0]>=66})
SLEEVE=poly([(80,36),(90,36),(90,82),(80,82),(80,66),(80,50)])
BELT=69
def trunk():
    T={}
    for y in range(29,71):
        for x in range(44,81):
            v=(x,y); c=u[v]
            if not c[3] or v in HEAD or v in SLEEVE: continue
            if y>=BELT and not (bone(c) and x>=70 and y<70): continue
            if y>=66 and x<72 and y>=EDGETOP.get(x,69): continue
            T[v]=c
    return T
EDGETOP={}
def cloth():
    """the whole coat: start.png's, and PixelLab's cloth where the arm hung"""
    C=dict(COAT)
    for y in range(67,90):
        for x in range(40,70):
            v=(x,y)
            if v in C or not u[v][3]: continue
            if ADM.getpixel(v) and (bone(u[v]) or lum(u[v])<22) and y>=68: C[v]=u[v]
    return C
