# view6.py <id> <base png> x0,y0,x1,y1 : the drafts of a head beside the base: enlarged, at 2:1 and 1:1
import sys,glob
from PIL import Image
i,base,b=sys.argv[1],sys.argv[2],[int(v) for v in sys.argv[3].split(',')]; z=int(sys.argv[4]) if len(sys.argv)>4 else 12
F=[base]+sorted(glob.glob(f'drafts/{i}-2026*.png')); w,h=(b[2]-b[0])*z,(b[3]-b[1])*z; W=Image.new('RGB',(len(F)*(max(w,192+100)+6),h+262),(90,90,90))
for k,f in enumerate(F):
    im=Image.open(f).convert('RGBA'); g=Image.new('RGBA',im.size,(26,33,20,255)); g.alpha_composite(im); g=g.convert('RGB'); X=k*(max(w,292)+6)
    W.paste(g.crop(b).resize((w,h),0),(X,0)); W.paste(g.resize((192,256),0),(X,h+4)); W.paste(g,(X+196,h+4)); print(k,f.split('/')[-1],im.size,im.getbbox())
W.save('view.png'); print(W.size)
