# glasswparts.py: arm and legs of the glass woman: PixelLab's drawings of the bird woman's slim arm and legs in the colours of glass (ruby, violet, a golden stripe), nothing redrawn
from lib import *
import birdwlayers,birdwlegs
from birdlegs import hue
RUB=[(0,'1e0101'),(.14,'35040f'),(.28,'520810'),(.44,'7a172b'),(.58,'9a142d'),(.70,'bc1930'),(.82,'e03138'),(.92,'e85f6d'),(1,'f9b0b4')]
SLE=[(0,'130206'),(.12,'2b0a24'),(.26,'4a1240'),(.40,'7a172b'),(.54,'b01c2c'),(.66,'d6541d'),(.78,'f7a231'),(.90,'fdd046'),(1,'ffea91')]
def arm():
    out={}
    for v,c in birdwlayers.parts()['arm'].items():
        h,s,b=hue(c); l=lum(c)
        if l<15: out[v]=H('0f0104')
        elif v[1]>=74 and c[0]>c[2]+22 or c[0]>c[1]+16: out[v]=c                 # her hand
        elif h<75 and s>.2 and l>40: out[v]=ramp([(0,'512f22'),(.45,'b58a5a'),(1,'f3d9a0')],(l-40)/170)
        else: out[v]=ramp(SLE,min(1,(l/150)**.92))
    return out
def legs():
    out=[]
    for L in birdwlegs.legsw():
        N={}
        for v,c in L.items():
            h,s,b=hue(c); l=lum(c)
            if l<15: N[v]=H('0f0101')
            elif h<75 and s>.25 and l>40: N[v]=ramp([(0,'512f22'),(.5,'8f6448'),(1,'c79b6a')],(l-40)/170)
            elif s<.22: N[v]=ramp(RUB,.10+l/255*.9)
            else: N[v]=ramp(RUB,min(.84,(l/125)**.9))
        out.append(N)
    return out
if __name__=='__main__':
    from row import row
    from walklib import draw
    print(row([draw(arm())]+[draw(l) for l in legs()],(26,36,96,126),'v1.png',5,6))
