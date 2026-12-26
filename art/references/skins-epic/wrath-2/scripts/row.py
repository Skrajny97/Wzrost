# row.py <out> <z> <cols> <x0,y0,x1,y1> <files…>
import sys
from PIL import Image
bg=(40,48,34,255)
def on(im): g=Image.new('RGBA',im.size,bg); g.alpha_composite(im); return g.convert('RGB')
def row(F,box,out,cols,z):
    w,h=box[2]-box[0],box[3]-box[1]; r=-(-len(F)//cols); W=Image.new('RGB',(cols*(w*z+6),r*(h*z+6)),(90,90,90))
    for i,f in enumerate(F): W.paste(on(Image.open(f).convert('RGBA')).crop(box).resize((w*z,h*z),0),((i%cols)*(w*z+6),(i//cols)*(h*z+6)))
    W.save(out); return W.size
if __name__=='__main__': print(row(sys.argv[5:],tuple(map(int,sys.argv[4].split(','))),sys.argv[1],int(sys.argv[3]),int(sys.argv[2])))
