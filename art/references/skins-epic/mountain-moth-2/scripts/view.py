# view.py <out> <z> <file[:x0,y0,x1,y1]>…: pictures side by side, enlarged, on the review page's dark green
import sys
from PIL import Image
bg=(40,48,34,255)
def on(im): g=Image.new('RGBA',im.size,bg); g.alpha_composite(im); return g.convert('RGB')
def view(out,z,files,gap=6):
    I=[]
    for f in files:
        f,_,b=f.partition(':'); im=Image.open(f).convert('RGBA')
        if b:
            if b[0]=='@': k=int(b[1:]); im=im.crop((k*128,0,k*128+128,128))
            else: im=im.crop(tuple(int(v) for v in b.split(',')))
        I.append(on(im).resize((im.width*z,im.height*z),0))
    W=Image.new('RGB',(sum(i.width+gap for i in I),max(i.height for i in I)),(90,90,90)); x=0
    for i in I: W.paste(i,(x,0)); x+=i.width+gap
    W.save(out); return W.size
if __name__=='__main__': print(view(sys.argv[1],int(sys.argv[2]),sys.argv[3:]))
