# start8.py: the start frame of the moth woman: a burning golden eye like in her portrait, nothing under the fist, and the mask of her torso, which PixelLab draws again in strict profile
import glob,sys
from PIL import Image
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art3']
from finish3 import inside
S='/tmp/claude-0/s/948221237035/scratchpad/skins/'; O='/tmp/claude-0/s/948221237035/scratchpad/invwt/art/inputs/skins/'
rgb=lambda h:(*(int(h[i:i+2],16) for i in (0,2,4)),255)
def base():
    im=Image.open(sorted(glob.glob(S+'walk/drafts/skin-epic-shadow-female-2026*.png'))[3]).convert('RGBA'); p=im.load()
    for x,y,c in ((71,28,'ffc83c'),(72,28,'fffbe0'),(71,29,'ffb02e'),(72,29,'8a4a10'),(70,28,'1d0f07'),(73,28,'1d0f07'),(70,29,'1d0f07'),(73,29,'3f2e1b')): p[x,y]=rgb(c)
    for y in range(82,87):
        for x in range(57,62): p[x,y]=rgb('000105') if y==82 else rgb('3d2825')
        p[62,y]=rgb('020109')
    return im
def torso_mask(im):
    p=im.load(); P=[(64,46.6),(68,45),(75,45),(80.6,47),(81,56),(80,62),(79.6,70),(75,72.6),(70,72),(64,69.6),(63,66),(63.4,60),(64.6,54)]
    return {(x,y) for y in range(128) for x in range(128) if inside(P,x+.5,y+.5) and not (y<48 and p[x,y][3] and p[x,y][0]>120)}
if __name__=='__main__':
    im=base(); im.save(O+'epic-moth8-torso.png'); M=torso_mask(im); m=Image.new('L',im.size,0); q=m.load()
    for v in M: q[v]=255
    m.save(O+'epic-moth8-torso-mask.png'); print(m.getbbox(),len(M)); g=Image.new('RGBA',im.size,(58,66,50,255)); g.alpha_composite(im); r=Image.new('RGBA',im.size,(255,0,255,255)); r.putalpha(m.point(lambda v:130 if v else 0)); h=g.copy(); h.alpha_composite(r)
    W=Image.new('RGB',(2*(58*8+6),80*8),(90,90,90))
    for k,i in enumerate((g,h)): W.paste(i.convert('RGB').crop((28,10,86,90)).resize((464,640),0),(k*470,0))
    W.save(S+'walk/v8c.png')
