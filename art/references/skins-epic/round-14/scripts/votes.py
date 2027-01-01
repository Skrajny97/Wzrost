# votes.py: a drawing made smaller as one piece (every place takes the colour that fills most of it) and the head of the first frame at the riders' size
import math
from PIL import Image
from where import *
from start import first
CL=(0,0,0,0)
def votes(src,box,s,a,b,need=.45,n=8,light=1.25,red=1.6):
    """the pixels of src in box (x0,y0,x1,y1), smaller by s about the point a, laid with a on b: every place takes the colour that fills most of it"""
    p=src.load(); out={}
    X0=math.floor(b[0]+(box[0]-a[0])*s); X1=math.ceil(b[0]+(box[2]-a[0])*s); Y0=math.floor(b[1]+(box[1]-a[1])*s); Y1=math.ceil(b[1]+(box[3]-a[1])*s)
    for y in range(Y0,Y1+1):
        for x in range(X0,X1+1):
            C={}
            for i in range(n):
                for j in range(n):
                    u=math.floor((x+(i+.5)/n-b[0])/s+a[0]); v=math.floor((y+(j+.5)/n-b[1])/s+a[1])
                    if box[0]<=u<box[2] and box[1]<=v<box[3] and p[u,v][3]: C[p[u,v]]=C.get(p[u,v],0)+1
            if sum(C.values())>=need*n*n: out[x,y]=max(C,key=lambda c:C[c]*(red if c[0]>110 and c[0]>2*c[1] else light if sum(c[:3])>540 else 1))
    return out
def g(im,z,box=None):
    im=im.crop(box) if box else im; b=Image.new('RGBA',im.size,(128,128,128,255)); b.alpha_composite(im); return b.resize((im.width*z,im.height*z),0)
JAW={30:68,31:68,32:68,33:69,34:70,35:71,36:73}
def head(st,eye,s=.84):
    """the head of start.png (skull, horn and the hair over the brow), smaller, its eye on `eye`"""
    o=Image.new('RGBA',st.size,CL); q=o.load(); p=st.load()
    for y in range(8,37):
        for x in range(60,84):
            if (y>=30 and x<JAW[y]) or (20<=y<30 and x<66) or (y<20 and x<62): continue
            q[x,y]=p[x,y]
    return votes(o,(60,8,84,37),s,(75.5,25.5),(eye[0]+.5,eye[1]+.5))
