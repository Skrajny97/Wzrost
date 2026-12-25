# window6.py: the glass hero moved down a little, and the mask of the window that PixelLab paints behind him as his cloak
import glob,sys
from glass6 import *
O='/tmp/claude-0/s/948221237035/scratchpad/invwt/art/inputs/skins/'
def base(pattern,dy=3,dx=0):
    a=Image.open(glob.glob(pattern)[0]).convert('RGBA'); im=Image.new('RGBA',a.size,(0,0,0,0)); im.paste(a,(dx,dy)); return im
def mask(im,poly,name,ground=112,also=lambda x,y,c:False):
    big=Image.new('L',(W*Z,H*Z),0); ImageDraw.Draw(big).polygon(S(poly),fill=255); g=big.resize((W,H),Image.BOX).load(); p=im.load(); m=Image.new('L',(W,H),0); q=m.load()
    for y in range(H):
        for x in range(W):
            if g[x,y]>127 and (not p[x,y][3] or also(x,y,p[x,y])): q[x,y]=255
    im.save(O+name+'.png'); m.save(O+name+'-mask.png'); print(name,m.getbbox(),sum(1 for v in m.get_flattened_data() if v))
if __name__=='__main__':
    im=base('drafts/epic6-glass-e-*-0.png'); arch=curve([(50,2),(39,8),(28,20),(19,38),(14,60),(11,86),(10,113)])
    poly=arch+curve([(10,113),(22,116),(36,114),(50,116),(64,114),(78,116),(90,113)])+[(100-x,y) for x,y in arch][::-1]
    mask(im,poly,'epic-glass-a')
