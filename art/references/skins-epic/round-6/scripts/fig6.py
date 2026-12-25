# fig6.py z <files or order ids…>: whole figures side by side, enlarged, with a 1:1 copy below
import sys,glob
from PIL import Image
z=int(sys.argv[1]); F=[]
for a in sys.argv[2:]: F+=[a] if a.endswith('.png') else sorted(glob.glob(f'drafts/{a}-2026*.png'))
W=Image.new('RGB',(len(F)*(96*z+6),128*z+132),(90,90,90))
for k,f in enumerate(F):
    im=Image.open(f).convert('RGBA'); g=Image.new('RGBA',im.size,(26,33,20,255)); g.alpha_composite(im); g=g.convert('RGB'); W.paste(g.resize((96*z,128*z),0),(k*(96*z+6),0)); W.paste(g,(k*(96*z+6),128*z+4)); W.paste(g.resize((48,64),0),(k*(96*z+6)+100,128*z+4)); print(k,f.split('/')[-1],im.size,im.getbbox())
W.save('view.png'); print(W.size)
