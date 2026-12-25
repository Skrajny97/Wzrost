# inputs6.py: the pictures and masks for PixelLab's heads: white is drawn anew, all else stays to the pixel
import sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art3']
from PIL import Image
from finish3 import inside
S='/tmp/claude-0/s/948221237035/scratchpad/skins/'; O='/tmp/claude-0/s/948221237035/scratchpad/invwt/art/inputs/skins/'
def mask(name,poly,keep=lambda x,y,c:False,src=None):
    p=src.load(); m=Image.new('RGB',src.size,(0,0,0)); q=m.load()
    for y in range(128):
        for x in range(96):
            if inside(poly,x+.5,y+.5) and not keep(x,y,p[x,y]): q[x,y]=(255,255,255)
    m=m.convert('L'); m.save(O+name+'-mask.png'); print(name,m.convert('L').getbbox(),sum(1 for v in m.convert('L').get_flattened_data() if v))
h=Image.open(S+'ocena3/smoczy-B-gra.png').convert('RGBA'); h.save(O+'epic-hunter.png')
grey=lambda c:c[3] and max(c[:3])-min(c[:3])<20
mask('epic-hunter-head',[(44,9),(57,9),(59.9,13),(59.9,27),(57,31),(54,33),(48,33),(44,31),(42,26),(42,13)],lambda x,y,c:x>=59 and y>=17 and c[3]>0,h)
a=Image.open(S+'ocena4/cma-kobieta-A-gra.png').convert('RGBA'); a.save(O+'epic-moth-woman-a.png')
mask('epic-moth-woman-a-head',[(36,1),(62,1),(62,18),(60,28),(57,31),(54,38),(50,41),(43,41),(41,36),(39,30),(37,20)],src=a)
b=Image.open(S+'ocena4/cma-kobieta-B-gra.png').convert('RGBA'); b.save(O+'epic-moth-woman-b.png')
mask('epic-moth-woman-b-head',[(35,1),(63,1),(63,20),(61,28),(56,33),(52,38),(50,42),(36,43),(35,34),(35,18)],src=b)
for v,poly in (('a',[(44,10),(57,10),(60,14),(60,27),(58,31),(54,34),(47,35),(45,31),(43.4,27),(43,20),(42.6,14)]),('b',[(44,10),(57,10),(60,14),(60,27),(58,31),(54,34),(47.4,35),(47,29),(44,28),(42.4,24),(42,14)])):
    g=Image.open(S+f'ocena4/lowczyni-{v.upper()}-gra.png').convert('RGBA'); g.save(O+f'epic-huntress-{v}.png')
    mask(f'epic-huntress-{v}-head',poly,lambda x,y,c:x>=59 and y>=17 and c[3]>0,g)
