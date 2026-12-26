# mend_a.py: two masks on design A: the head with crown and collar, and the cloak's lower half with one broken bolt along a fold. The sketches under the masks are only hints for PixelLab
import sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art3']
from PIL import Image
from finish3 import inside
from hint import head,H,CL,seg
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
base=sys.argv[1]
# 1 the head
im=load(base); p=im.load(); lum=lambda c:(3*c[0]+6*c[1]+c[2])/10
for x,y in poly([(44,35),(60,33),(66,38),(72,46),(72,50),(44,50)])|poly([(73,36),(82,40),(82,50),(73,48)]):     # the collar's underside darker and violet
    c=p[x,y]
    if c[3] and lum(c)>60 and not (c[0]>c[2]+15):
        t=(y-36)/13; k=max(.42,1-.62*max(0,t-.18)); p[x,y]=(int(c[0]*k*.96),int(c[1]*k*.93),min(255,int(c[2]*k*1.08)),255)
head(p); M=poly([(57,0),(82,0),(82,27),(79,30),(79,40),(82,40),(82,50),(74,49),(72,50),(45,50),(45,37),(50,34.6),(62,33.6),(64,29),(61,25),(57,24)]); save(im,M,'a-head')
# 2 the cloak
im=load(base); p=im.load(); B=[(50,54),(49,60),(46,65),(46,71),(43,76),(44,82),(40,88),(40,94),(36,99),(36,106)]
for x,y in seg(B): p[x,y]=H('f0c64a'); p[x+1,y]=H('fffbe6')
for S in ([(46,68),(49,72),(48,76)],[(43,80),(40,83),(40,86)],[(40,92),(44,96),(43,100)]):
    for x,y in seg(S): p[x,y]=H('f0c64a')
M=poly([(49,49.6),(55,49.6),(53,62),(52,80),(51.6,101),(54,104),(48,121),(12,121),(12,104),(24,95),(34,92),(40,76),(46,58)]); save(im,M,'a-cloak')
z=9; W=Image.new('RGB',(4*(80*z+6),124*z),(90,90,90))
for i,n in enumerate(('a-head','a-head-mask','a-cloak','a-cloak-mask')):
    g=Image.new('RGBA',(128,128),(40,48,34,255)); g.alpha_composite(Image.open(f'epic-wrath-{n}.png').convert('RGBA') if 'mask' not in n else Image.merge('RGBA',(Image.open(f'epic-wrath-{n}.png'),)*3+(Image.new('L',(128,128),255),))); W.paste(g.convert('RGB').crop((8,0,88,124)).resize((80*z,124*z),0),(i*(80*z+6),0))
W.save('v1.png'); print(W.size)
