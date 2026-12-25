# third.py <name> <rider.png>: the files of a third choice
import sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/ride2']
from PIL import Image
from ride_finish import horse,OUT
name,f=sys.argv[1:3]; r=Image.open(f).convert('RGBA'); r.save(f'{OUT}{name}-3.png',optimize=True); h=horse(r); h.save(f'{OUT}{name}-3-na-koniu.png',optimize=True); g=Image.new('RGBA',h.size,(26,33,20,255)); g.alpha_composite(h); g.convert('RGB').resize((h.width*4,h.height*4),0).save(f'{OUT}{name}-3-na-koniu-x4.png',optimize=True); print(name,r.size,h.size)
