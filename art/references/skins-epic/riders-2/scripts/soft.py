# soft.py <in> <out> <size>: a soft picture of the new size (averaged colours, clear edges), only for PixelLab to start from
import sys
from PIL import Image
def soft(im,n):
    a=im.convert('RGBA'); pm=Image.new('RGBA',a.size); q=pm.load(); p=a.load()
    for y in range(a.height):
        for x in range(a.width): r,g,b,t=p[x,y]; q[x,y]=(r*t//255,g*t//255,b*t//255,t)
    s=pm.resize((n,n),Image.LANCZOS); q=s.load(); o=Image.new('RGBA',(n,n),(0,0,0,0)); u=o.load()
    for y in range(n):
        for x in range(n):
            r,g,b,t=q[x,y]
            if t>=128: u[x,y]=(min(255,r*255//t),min(255,g*255//t),min(255,b*255//t),255)
    return o
if __name__=='__main__': soft(Image.open(sys.argv[1]),int(sys.argv[3])).save(sys.argv[2])
