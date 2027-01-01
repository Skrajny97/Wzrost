# first.py: her first frame: PixelLab's drawing (epic15-death-her-a 1730376040, version 0), five rows shorter (shorter.py); by script only colours: skin in the accepted women's table, the crimson of his fire, hair in cool black,
# bone without a pink cast, one eye that glows, no trace of a second eye at the edge of the mask
from PIL import Image
from shorter import SRC,drop
H6=lambda c:'%02x%02x%02x'%c[:3]; HX=lambda h:tuple(int(h[i:i+2],16) for i in (0,2,4))+(255,)
lum=lambda c:.3*c[0]+.59*c[1]+.11*c[2]; red=lambda c:c[0]-max(c[1],c[2]); CL=(0,0,0,0); K=HX('030304')
N4=((1,0),(-1,0),(0,1),(0,-1)); N8=[(a,b) for a in (-1,0,1) for b in (-1,0,1) if a or b]
SKIN={'e6af91':'eab087','f0bc96':'f0bc96','dc9e84':'dc9c78','d0937d':'cb8e71','c7937a':'cb8e71','b9836c':'b47a5c','a47664':'a67359','906756':'88624d','6d4a38':'6d4a38','4c3a33':'5c3629','4a2c1e':'4a2c1e'}
FIRE={'821c28':'a01e30','6e2629':'a01e30','6b1b22':'821c28','5d1b1f':'821c28','560c12':'6b1b22','441013':'6b1b22','812f2f':'a01e30'}
HAIR={'77736e':'6a6c72','878179':'74767c','636567':'5c5e64','5b5956':'4b4c52','3e3f46':'3e3f46','32302f':'2e2e33','120000':'0c0a0d','0d0202':'0c0a0d','100e0c':'0c0c0f','0e0705':'0b090b','1d0f0f':'141116','1b0303':'0c0a0d'}
BONE={'77736e':'726d63','878179':'807c71','5b5956':'67615c','636567':'67615c','3e3f46':'3d3d3e','e3d3c9':'dad7cf','dbcbc1':'d2ccbf'}
def inside(P,x,y):
    r=False; j=len(P)-1
    for i in range(len(P)):
        (a,b),(c,d)=P[i],P[j]
        if (b>y)!=(d>y) and x<(c-a)*(y-b)/(d-b)+a: r=not r
        j=i
    return r
poly=lambda P:{(x,y) for y in range(128) for x in range(128) if inside(P,x+.5,y+.5)}
# hair: everything dark behind the mask, the neck and the arm
HAIRP=poly([(64,16),(79,16),(79,22.9),(73,22.9),(73,22),(70,22),(70,33),(69,34),(69,36.9),(67.9,38),(67.9,40),(65,41),(65,43),(62,43),(60,44),(59,45),(58,46),(58,49),(57,50),(57,53),(56,53),(56,56),(55,57),(55,59),(54,60),(54,69.4),(51,72),(47,76),(20,78),(20,16)])|poly([(63,50),(64,50),(63,52),(64,55),(65,56),(66,58),(66.9,59),(66,62),(64.6,62.6),(58,63),(60,58),(62,53)])
FIREP=poly([(20,82),(44,82),(58,86),(59,95),(56,100),(54,109),(20,112)])
MASKP=poly([(67,19.6),(70,19.6),(73,22.9),(80,22.9),(82,26),(82,36),(78,36),(77,35),(74,34),(70,33),(70,24)])
def first(size=True):
    im=drop(Image.open(SRC).convert('RGBA'),(42,57,108,111),5); p=im.load()
    for y in range(128):
        for x in range(128):
            c=p[x,y]
            if not c[3]: continue
            h=H6(c); v=(x,y)
            if v in HAIRP and h in HAIR: p[v]=HX(HAIR[h])
            elif v in FIREP and h in FIRE: p[v]=HX(FIRE[h])
            elif h in SKIN and not v in MASKP: p[v]=HX(SKIN[h])
            elif h in BONE and y<111: p[v]=HX(BONE[h])
    # the mask: the painted mark in his mark's red, one glowing eye, the other eye at the edge gone
    for v in MASKP:
        if p[v][3] and H6(p[v]) in ('6e2629','812f2f'): p[v]=HX('812f2f')
    for v,h in {(75,30):'560c12',(76,30):'87030d',(75,31):'87030d',(76,31):'ed120e',(81,30):'050402',(81,31):'050402'}.items(): p[v]=HX(h)
    for v in ((70,37),(72,39),(66,44),(67,45),(60,77),(60,78)): p[v]=HX('4a2c1e')            # the darkest shade of the skin in the skin's own table
    return im
