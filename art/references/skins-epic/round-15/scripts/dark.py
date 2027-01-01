# dark.py: PixelLab's working colours back into the colours of the first frame: grey pleats into the trousers' black, every shade to the nearest one of the drawing's own table
from PIL import Image
from where import D
H6=lambda c:'%02x%02x%02x'%c[:3]; HX=lambda h:tuple(int(h[i:i+2],16) for i in (0,2,4))+(255,)
lum=lambda c:.3*c[0]+.59*c[1]+.11*c[2]; red=lambda c:c[0]-max(c[1],c[2])
CLOTH=[(14,'030304'),(35,'090909'),(54,'121215'),(70,'1b1a1c'),(999,'212123')]      # by lightness
def cloth(c):
    l=lum(c)
    for t,h in CLOTH:
        if l<t: return HX(h)
def frame(n,k): return Image.open(f'{D}walk-{n}.png').convert('RGBA').crop((128*k-128,0,128*k,128))      # picture k (1-8) of a walk
