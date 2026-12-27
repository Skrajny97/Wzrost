# grid.py <out> <z> <x0,y0,x1,y1> <files…>: enlarged with coordinates every 5 pixels
import glob,sys
from PIL import Image,ImageDraw,ImageFont
FONT=next(iter(glob.glob('/usr/share/fonts/**/DejaVuSans.ttf',recursive=True)),None)
def grid(files,box,out,z,cols=None):
    x0,y0,x1,y1=box; F=ImageFont.truetype(FONT,max(9,z-2)) if FONT else ImageFont.load_default(); m=26; w,h=(x1-x0)*z+m,(y1-y0)*z+m; cols=cols or len(files); r=-(-len(files)//cols)
    W=Image.new('RGB',(cols*w,r*h),(20,20,20))
    for i,f in enumerate(files):
        im=f if isinstance(f,Image.Image) else Image.open(f).convert('RGBA'); g=Image.new('RGBA',im.size,(70,80,62,255)); g.alpha_composite(im); g=g.convert('RGB').crop(box).resize(((x1-x0)*z,(y1-y0)*z),0); d=ImageDraw.Draw(g)
        for x in range(x0,x1):
            if x%5==0: d.line([((x-x0)*z,0),((x-x0)*z,h)],fill=(150,60,60) if x%10==0 else (95,75,70))
        for y in range(y0,y1):
            if y%5==0: d.line([(0,(y-y0)*z),(w,(y-y0)*z)],fill=(150,60,60) if y%10==0 else (95,75,70))
        X,Y=(i%cols)*w,(i//cols)*h; W.paste(g,(X+m,Y+m)); d=ImageDraw.Draw(W)
        for x in range(x0,x1):
            if x%10==0: d.text((X+m+(x-x0)*z,Y+4),str(x),font=F,fill=(255,220,120))
        for y in range(y0,y1):
            if y%10==0: d.text((X+1,Y+m+(y-y0)*z),str(y),font=F,fill=(255,220,120))
    W.save(out); return W.size
if __name__=='__main__': print(grid(sys.argv[4:],tuple(map(int,sys.argv[3].split(','))),sys.argv[1],int(sys.argv[2])))
