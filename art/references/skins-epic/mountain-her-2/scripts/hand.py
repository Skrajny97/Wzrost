# hand.py: the accepted relaxed hand of Gniew A (thumb, back of the hand, fingers) for the other men too, in the game's skin steps
from lib import *
from dye_bird import TS,near
G=Image.open('gniewA.png').convert('RGBA').load()
skin=lambda c:c[3] and c[0]>c[2]+18 and c[0]>c[1]+8
HAND={v:G[v] for v in poly([(57,75.6),(70,75.6),(70,88),(57,88)]) if skin(G[v]) and not (min(G[v][:3])>150 and G[v][0]-G[v][2]<40)}
SR=[(0,'2a1610'),(.18,'4a2c1e'),(.34,'6d4939'),(.5,'97653f'),(.62,'b47a5c'),(.76,'cb8e71'),(.92,'eab087'),(1,'f0bd97')]
def tone(c): return ramp(SR,(lum(c)-22)/168)
def put_hand(im,dx=0,dy=0,old=None,fill=None):
    """the old hand goes (its place takes the colour that `fill` gives), the new one is laid at the same wrist"""
    p=im.load()
    for v in old or (): p[v]=fill(v) if fill else K
    for (x,y),c in HAND.items(): p[x+dx,y+dy]=tone(c)
    for (x,y) in HAND:                            # a dark line round it
        for a,b in N4:
            v=(x+dx+a,y+dy+b)
            if (x+a,y+b) not in HAND and p[v][3] and lum(p[v])>30 and not (p[v][0]>190 and p[v][1]>150): p[v]=H('1a0c08')
    return im
