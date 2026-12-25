# sheet.py <z> <out> <file part…>: drafts side by side on the game's dark ground, each with its own 10-px grid marks on the rim
import sys,glob
from PIL import Image, ImageDraw
z=int(sys.argv[1]); F=[]
for a in sys.argv[3:]: F+= [a] if a.endswith('.png') else sorted(glob.glob(f'drafts/{a}*.png'))
I=[Image.open(f).convert('RGBA') for f in F]; W=Image.new('RGB',(sum(i.width*z+14 for i in I),max(i.height for i in I)*z+14),(90,90,90)); d=ImageDraw.Draw(W); x=14
for i in I:
    b=Image.new('RGBA',i.size,(26,33,20,255)); b.alpha_composite(i); W.paste(b.convert('RGB').resize((i.width*z,i.height*z),0),(x,14))
    for k in range(0,i.width,10): d.line([(x+k*z,8),(x+k*z,14)],fill=(255,255,255)); d.text((x+k*z+1,0),str(k),fill=(230,230,230)) if k%20==0 else None
    for k in range(0,i.height,10): d.line([(x-5,14+k*z),(x,14+k*z)],fill=(255,255,255))
    x+=i.width*z+14
W.save(sys.argv[2]); print(W.size,[f.split('/')[-1] for f in F],[i.getbbox() for i in I])
