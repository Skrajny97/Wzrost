# mend_a.py: two masks on design A: the head with crown and collar, and the cloak's lower half with one broken bolt along a fold. The sketches under the masks are only hints for PixelLab
import sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art3']
from PIL import Image
from finish3 import inside
from hint import CL
poly=lambda P:{(x,y) for y in range(128) for x in range(128) if inside(P,x+.5,y+.5)}
def load(f):
    im=Image.open(f).convert('RGBA'); p=im.load()
    for y in range(128):
        for x in range(128): p[x,y]=p[x,y][:3]+(255,) if p[x,y][3]>=128 else CL
    return im
def save(im,M,n):
    im.save(f'epic-wrath-{n}.png'); m=Image.new('L',(128,128),0)
    for v in M: m.putpixel(v,255)
    m.save(f'epic-wrath-{n}-mask.png')
