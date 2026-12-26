# grid.py <out> <z> <cols> <x0,y0,x1,y1> <file[@frame]…>: enlarged crops with a ruler
import sys
from PIL import Image, ImageDraw
def grid(files,box,z,out,cols):
    w,h=box[2]-box[0],box[3]-box[1]; r=-(-len(files)//cols); W=Image.new('RGB',(cols*(w*z+6),r*(h*z+6)),(90,90,90))
    for i,f in enumerate(files):
        f,_,k=f.partition('@'); im=Image.open(f).convert('RGBA'); k=int(k or 0); im=im.crop((128*k,0,128*k+128,128)) if im.width>200 else im; g=Image.new('RGBA',im.size,(40,48,34,255)); g.alpha_composite(im); q=g.convert('RGB').crop(box).resize((w*z,h*z),0); d=ImageDraw.Draw(q)
        for x in range(box[0]-box[0]%5+5,box[2],5): d.line(((x-box[0])*z,0,(x-box[0])*z,4),fill=(255,255,120)); d.text(((x-box[0])*z+1,3),str(x),fill=(255,255,120))
        for y in range(box[1]-box[1]%5+5,box[3],5): d.line((0,(y-box[1])*z,4,(y-box[1])*z),fill=(255,255,120)); d.text((5,(y-box[1])*z-5),str(y),fill=(255,255,120))
        W.paste(q,((i%cols)*(w*z+6),(i//cols)*(h*z+6)))
    W.save(out); return W.size
if __name__=='__main__': print(grid(sys.argv[5:],tuple(map(int,sys.argv[4].split(','))),int(sys.argv[2]),sys.argv[1],int(sys.argv[3])))
