# give.py <class slug> <letter> <draft part>: a chosen portrait into ocena/: the game's size and ×6 on the game's dark ground
import sys,glob
from PIL import Image
S='/tmp/claude-0/s/948221237035/scratchpad/'; D=S+'invasions/art/drafts/'
slug,letter,part=sys.argv[1:4]
src=part if part.endswith('.png') else glob.glob(f'{D}*{part}.png')[0]
i=Image.open(src).convert('RGBA'); assert i.size==(96,128),i.size
x0,_,x1,_=i.getbbox(); d=round((96-x1-x0)/2)
if abs(d)>1: m=Image.new('RGBA',i.size,(0,0,0,0)); m.paste(i,(d,0)); i=m  # the figure stands in the middle of its picture
import retouch; i=retouch.apply(f'{slug}-{letter}',i)
i.save(f'{S}skins/ocena/{slug}-{letter}-gra.png')
b=Image.new('RGBA',i.size,(26,33,20,255)); b.alpha_composite(i)
b.convert('RGB').resize((96*6,128*6),Image.NEAREST).save(f'{S}skins/ocena/{slug}-{letter}-x6.png',optimize=True)
print(slug,letter,src.split('/')[-1],i.getbbox())
