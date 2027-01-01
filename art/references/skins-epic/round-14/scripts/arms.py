# arms.py: the two arms cut out of PixelLab's walk (each picture of the swing is PixelLab's own drawing): near arm with its shoulder, bandage and fist; far arm with sleeve, bandage and fist
from dark import *
from parts import poly,K,CL,N4,N8
from tint import SKIN
ARMS='walk-coded-2-312173318'
SK=set(SKIN.values())|{'f0bc96','eab087','e5aa82','e0a87f','d09975','c18664','b58162','b47a5c','a67359','a0765d','9f6b50','88624d','7e5445','6d4a38','5c3629','4a2c1e','764e47'}
isskin=lambda c:c[3] and H6(c) in SK and lum(c)>50
green=lambda c:c[1]>c[0]+8 and c[1]>c[2]+8
bone=lambda c:c[3] and lum(c)>52 and red(c)<26 and c[0]>=c[2] and H6(c) not in SK
# the bandage of every picture: where it is (elbow end, wrist end, half width)
NEAR={1:dict(box=[(36,33),(62,33),(61,40),(60,46),(58,55),(51,59),(51,84),(36,84)],ban=[(39,60),(50,60),(49.4,64),(48,68),(46,72),(39,72)]),
      2:dict(box=[(42,32),(61.4,32),(61,38),(60.4,45),(58,55),(55,58),(55,84),(42,84)],ban=[(44,60),(53.4,60),(53,66),(52.4,72),(45,72),(44,66)]),
      3:dict(box=[(47,31),(62.4,31),(62.4,38),(61.4,46),(60.6,56),(59.6,60),(60,66),(66,72),(66,82),(54,82),(47,64)],ban=[(50,60),(59,60),(59,64),(60,68),(60.4,71),(55,72),(53,67),(50,63)]),
      4:dict(box=[(49,33),(63.4,33),(63.4,38),(63,42),(65,52),(67,59),(67.4,62),(70,66),(77.6,69),(78.6,78),(66,79),(58,66),(54,58)],ban=[(60.4,61.4),(62.6,59),(67,59),(67.4,61.6),(68.4,64),(70.4,66.6),(70.4,68.6),(68,71),(65,69.6),(62,67),(59.6,64)]),
      5:dict(box=[(50,33),(63.4,33),(64,40),(66,50),(68,57),(71,60),(74,65),(81,67),(84,71),(82,77),(71,77),(60,64),(54,55)],ban=[(62.6,61),(65,59),(70,59),(70.6,61.4),(72.4,64),(75,65.6),(74.4,67.4),(72,70),(69,69),(65,66),(62,64)])}
def near(k,walk=ARMS):
    """k: PixelLab's picture 1–5. Returns {'skin': …, 'ban': …}: pixels of skin and of the bandage, without the dark line"""
    im=frame(walk,k); p=im.load(); B=poly(NEAR[k]['box']); W=poly(NEAR[k]['ban'])
    S={v:p[v] for v in B if isskin(p[v]) and not (v in W and bone(p[v]))}
    b={v:p[v] for v in W if p[v][3] and v not in S and (bone(p[v]) or lum(p[v])>40 and not green(p[v]))}
    # the largest piece only
    A=set(S)|set(b); C=[]
    while A:
        q=A.pop(); g={q}; Q=[q]
        while Q:
            x,y=Q.pop()
            for a,c in N8:
                u=(x+a,y+c)
                if u in A: A.remove(u); g.add(u); Q.append(u)
        C.append(g)
    G=max(C,key=len); return {v:c for v,c in S.items() if v in G},{v:c for v,c in b.items() if v in G}
