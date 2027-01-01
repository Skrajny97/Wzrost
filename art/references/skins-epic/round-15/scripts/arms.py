# arms.py: the two arms cut out of PixelLab's walk of her (each picture of the swing is PixelLab's own drawing): the near arm with its shoulder and bandage, the hand of the first frame as one piece; the far arm with sleeve, bandage and hand, and the front line of the robe
import math
from dark import *
from first import SKIN,poly,K,CL,N4,N8,first
ARMS='coded-1470168138'; PIC=(1,2,3,4,5,4,3,2); RISE=(0,-1,-2,-1)*2; LINE=HX('030304')
SK=set(SKIN.values())|{'e0a87f','d09975','c18664','7e5445','9f6b50'}
isskin=lambda c:c[3] and H6(c) in SK and lum(c)>50
green=lambda c:c[1]>c[0]+8 and c[1]>c[2]+8
bone=lambda c:c[3] and lum(c)>52 and red(c)<26 and c[0]>=c[2] and H6(c) not in SK
NEAR={1:dict(box=[(50,41),(67,41),(66.4,45),(65.4,48),(63,51),(61.6,54),(58.6,57.6),(58,62),(57.6,64),(57.6,72),(57,76),(50,76),(50,60)],ban=[(50.6,64),(57,64),(56.6,68),(55.6,72),(55.6,76),(51,76),(50.6,70)]),
 2:dict(box=[(51,39),(66,39),(65.4,45),(64,49),(62,54),(60,58),(59.6,63),(59.6,75),(53,75),(52,70),(53,58)],ban=[(53.4,63),(59,63),(58.6,70),(58.4,75),(54,75.6),(53.6,70)]),
 3:dict(box=[(56,38),(67,38),(66.6,42),(65.4,47),(64.4,52),(64,58),(63.6,63),(65,68),(66,74),(60.6,74),(59,70),(57,64)],ban=[(58.6,63),(64.4,63),(64.4,67),(65.4,72),(65.4,74),(61,74),(60.4,68),(59,66)]),
 4:dict(box=[(57,39),(67,39),(67,44),(66.6,54),(68.4,60),(68.6,63.6),(71,68),(73.6,73),(70,73.6),(66,70),(61,63)],ban=[(63.4,64.6),(66,63.6),(69,63.6),(70.4,67),(72.4,70),(73.6,72.6),(71,73.4),(68.4,70.6),(66,68),(64,66)]),
 5:dict(box=[(58,41),(67.6,41),(67.6,50),(68.4,57),(71,61),(71.6,64),(74,68),(76.6,72),(74,73),(70,70),(62,64)],ban=[(66.4,65),(69,64),(71.6,63.6),(72.4,65.6),(73.6,68),(75,70),(76.4,71.4),(76,73.2),(73,73.2),(71.4,71),(69.6,69),(68.4,67)])}
def near(n):
    """PixelLab's picture n (1-5): skin and bandage without the dark line, without the hand"""
    p=frame(ARMS,n).load(); B=poly(NEAR[n]['box']); W=poly(NEAR[n]['ban'])
    b={v:p[v] for v in W if p[v][3] and (bone(p[v]) or lum(p[v])>46 and not green(p[v]) and not isskin(p[v])) and v[1]>=62}
    S={v:p[v] for v in B if isskin(p[v]) and v not in b}; V=set(S)|set(b); C=[]
    while V:
        q=V.pop(); g={q}; Q=[q]
        while Q:
            x,y=Q.pop()
            for a,c in N8:
                u=(x+a,y+c)
                if u in V: V.remove(u); g.add(u); Q.append(u)
        C.append(g)
    G=max(C,key=len); return {v:c for v,c in S.items() if v in G},{v:c for v,c in b.items() if v in G}
# ---- the hand of the first frame
_f=first().load(); HANDP=poly([(52.6,76),(61.4,76),(62.4,79),(62.4,83),(60.4,86),(55,86),(52.6,82)])
HAND={v:_f[v] for v in HANDP if _f[v][3] and (isskin(_f[v]) or _f[v][0]>_f[v][2]+20 and lum(_f[v])<60)}
HAND.update({(x+a,y+b):_f[x+a,y+b] for x,y in list(HAND) for a,b in N4 if (x+a,y+b) not in HAND and _f[x+a,y+b][3] and lum(_f[x+a,y+b])<22})
for x,y in [v for v in HAND if isskin(HAND[v]) and lum(HAND[v])>60]:       # its dark line all round, but for the wrist
    for a,b in N4:
        if y>77 and (x+a,y+b) not in HAND: HAND[x+a,y+b]=LINE
AT={1:(-5,-1),2:(-1,-2),3:(7,-3),4:(16,-4),5:(20,-4)}
