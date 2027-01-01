# tint.py: two changes of colour, the same on the first frame and on the riders, no pixel moved:
# the crimson rims of the black fire up to the crimson of the fire on the portrait's blade; the skin in the game's own light skin colours
import sys
from PIL import Image
from start import first
H6=lambda c:'%02x%02x%02x'%c[:3]; HX=lambda h:tuple(int(h[i:i+2],16) for i in (0,2,4))+(255,)
FIRE={'872525':'a01e30','581a1a':'a01e30','4a1e1e':'821c28','441013':'821c28','3d1316':'6b1b22','290a0a':'441013'}
SKIN={'e2ae92':'f0bc96','d0a692':'e5aa82','dc9e84':'eab087','d0937d':'e0a87f','c78c75':'d09975','b67a69':'c18664','ae8b83':'b58162','a87062':'b47a5c','926c63':'a0765d','96655b':'a67359','975e4e':'9f6b50','875345':'88624d','7c4b3f':'7e5445','764e47':'7e5445','724439':'6d4a38','66433c':'6d4a38','5e3427':'5c3629','581a1a':'5c3629','441013':'4a2c1e','3d1316':'4a2c1e','290a0a':'2a1810','4a1e1e':'4a2c1e'}
def tint(im,skin,fire):
    """skin(x,y), fire(x,y): where each is"""
    o=im.copy(); p=o.load()
    for y in range(o.height):
        for x in range(o.width):
            c=p[x,y]
            if not c[3]: continue
            h=H6(c)
            if fire(x,y) and h in FIRE: p[x,y]=HX(FIRE[h])
            elif skin(x,y) and h in SKIN: p[x,y]=HX(SKIN[h])
    return o
box=lambda *B:(lambda x,y:any(a<=x<=c and b<=y<=d for a,b,c,d in B))
# the first frame: neck, breast, near arm and fist; the far fist; the coat's fire
START=dict(skin=lambda x,y:box((46,28,78,61),(52,61,62,81),(83,70,90,80))(x,y) and not (y<37 and x>=74) and not (66<=x and y<30),fire=box((20,78,57,110)))
def start(): return tint(first(),**START)
