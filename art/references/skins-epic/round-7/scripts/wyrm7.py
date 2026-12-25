# wyrm7.py: the archer with the living dragon for a bow: the knot of its tail untied, and what PixelLab draws anew: his head and the head of the dragon
import glob
from inputs7 import *
rgb=lambda h:(*(int(h[i:i+2],16) for i in (0,2,4)),255)
def base():
    o=Image.open(sorted(glob.glob('drafts/epic7-archer-wyrm3-2026*.png'))[3]).convert('RGBA'); q=o.load(); im=o.copy(); p=im.load()
    for y in range(104,116):
        for x in range(17,32): p[x,y]=(0,0,0,0)
    for y in range(104,108):
        for x in range(36,41): p[x,y]=q[x,y-4]
    for x in range(36,42): p[x,108]=rgb('050101')
    p[32,110]=p[32,109]=rgb('050101')
    for x,y in ((41,105),(41,106),(41,107)): p[x,y]=rgb('0d0200')
    return im
if __name__=='__main__':
    im=base(); im.save('wyrm-base.png')
    V=[save(im,poly([(44,7.4),(58,7.4),(62,12),(63,20),(61,25),(57,27),(55,31),(50,33),(46.6,31),(44.6,27),(43,22),(43,11)]),'epic-wyrm7-head'),save(im,poly([(8,7),(31.6,7),(31.6,28),(26.8,30),(26.8,32),(24,34),(18,36),(14,34),(8,33)]),'epic-wyrm7-dragon')]
    im.save(O+'epic-wyrm7.png'); W=Image.new('RGB',(2*(96*8+6),128*8),(90,90,90))
    for k,g in enumerate(V): W.paste(g.resize((768,1024),0),(k*774,0))
    W.save('v-wm.png')
