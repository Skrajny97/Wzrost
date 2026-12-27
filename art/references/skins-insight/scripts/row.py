# row.py <out> <z> <cols> <x0,y0,x1,y1> <files…>: pictures side by side, enlarged, on the road's dark green
import sys
from PIL import Image
bg=(40,48,34,255)
def on(im): g=Image.new('RGBA',im.size,bg); g.alpha_composite(im); return g.convert('RGB')
def row(F,box,out,cols,z,gap=6):
    w,h=box[2]-box[0],box[3]-box[1]; r=-(-len(F)//cols); W=Image.new('RGB',(cols*(w*z+gap),r*(h*z+gap)),(90,90,90))
    for i,f in enumerate(F):
        im=f if isinstance(f,Image.Image) else Image.open(f).convert('RGBA')
        W.paste(on(im).crop(box).resize((w*z,h*z),0),((i%cols)*(w*z+gap),(i//cols)*(h*z+gap)))
    W.save(out); return W.size
if __name__=='__main__': print(row(sys.argv[5:],tuple(map(int,sys.argv[4].split(','))),sys.argv[1],int(sys.argv[3]),int(sys.argv[2])))
