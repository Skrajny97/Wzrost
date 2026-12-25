# zoomf.py <z> <out> x0,y0,x1,y1 <files…>: frames side by side with a pixel scale
import sys
from PIL import Image,ImageDraw
z=int(sys.argv[1]); b=tuple(map(int,sys.argv[3].split(','))); F=sys.argv[4:]; w,h=(b[2]-b[0])*z,(b[3]-b[1])*z
W=Image.new('RGB',(len(F)*(w+6),h),(90,90,90)); d=ImageDraw.Draw(W)
for k,f in enumerate(F):
    im=Image.open(f).convert('RGBA'); g=Image.new('RGBA',im.size,(26,33,20,255)); g.alpha_composite(im); X=k*(w+6); W.paste(g.convert('RGB').crop(b).resize((w,h),0),(X,0))
    for x in range(b[0]//10*10,b[2],10):
        if x>=b[0]: d.text((X+(x-b[0])*z,0),str(x),fill=(255,255,255))
    for y in range(b[1]//10*10,b[3],10):
        if y>=b[1]: d.text((X,(y-b[1])*z),str(y),fill=(255,255,255))
W.save(sys.argv[2]); print(W.size)
