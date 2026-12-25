# start9.py: the start frames of the two new men: the bird man with a bare fist and nothing of the far arm, the glass man with a mask that goes round his head
import glob,sys
from PIL import Image
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art3']
from finish3 import inside
S='/tmp/claude-0/s/948221237035/scratchpad/skins/'; O='/tmp/claude-0/s/948221237035/scratchpad/invwt/art/inputs/skins/'; CL=(0,0,0,0)
rgb=lambda h:(*(int(h[i:i+2],16) for i in (0,2,4)),255); HX=lambda c:'%02x%02x%02x'%c[:3]
d=lambda n,k:Image.open(sorted(glob.glob(S+f'walk/drafts/{n}-2026*.png'))[k]).convert('RGBA')
FIST={'715e4b':'6d4939','713e33':'6d4939','aa6344':'97653f','886b4f':'6d4939'}
def bird():
    im=d('skin-epic-bird-male',0); p=im.load(); q=d('skin-epic-glass-male',0).load()
    for y in range(66,84):                      # what was seen of the far hand
        for x in range(78 if y<77 else 79,90): p[x,y]=CL
    for y in range(75,83):                      # a bare fist like on the portrait
        for x in range(57,68):
            c=q[x+1,y]; k=HX(c)
            if k in ('eab087','cb8e71','aa6344','715e4b','713e33') or (k=='886b4f' and x<66): p[x-2,y]=rgb(FIST.get(k,k))
            elif k in ('160101','0f0101','050101','240506') and x<67 and 57<=x-2: p[x-2,y]=rgb('050101')
    return im
def glass(head=None):
    im=d('skin-epic-glass-male',0)
    if head is not None:
        h=Image.open(sorted(glob.glob(S+'art9/drafts/epic9-glass-head-2026*.png'))[head]).convert('RGBA').load(); p=im.load()
        for x,y in HEAD: p[x,y]=h[x,y] if h[x,y][3]>127 else CL
    return im
P=[(49,2),(84,2),(84,34),(77,37.4),(68,38),(66,34),(62,31.6),(55,31.6),(51,27),(49,20)]
HEAD=[(x,y) for y in range(128) for x in range(128) if inside(P,x+.5,y+.5)]
if __name__=='__main__':
    b=bird(); b.save('start-bird.png'); g=glass(); g.save(O+'epic-glass9-head.png'); m=Image.new('L',g.size,0)
    for v in HEAD: m.putpixel(v,255)
    m.save(O+'epic-glass9-head-mask.png'); print(m.getbbox(),len(HEAD))
    W=Image.new('RGB',(2*(90*7+6),122*7),(90,90,90))
    for k,i in enumerate((b,g)):
        a=Image.new('RGBA',i.size,(58,66,50,255)); a.alpha_composite(i)
        if k: r=Image.new('RGBA',i.size,(255,0,255,255)); r.putalpha(m.point(lambda v:110 if v else 0)); a.alpha_composite(r)
        W.paste(a.convert('RGB').crop((8,2,98,124)).resize((630,854),0),(k*636,0))
    W.save('v9s.png')
