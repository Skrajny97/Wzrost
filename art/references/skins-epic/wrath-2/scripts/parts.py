# parts.py: pieces PixelLab already drew, used again as patterns: scaled softly (only a hint, PixelLab draws the pixels anew)
from PIL import Image
from hint import CL
def piece(p,S):
    im=Image.new('RGBA',(128,128),CL); q=im.load()
    for v in S:
        if p[v][3]: q[v]=p[v]
    return im
def put(p,im,a,b,sx,sy=None,flip=False,only=None,rot=0):
    """`im` scaled by sx, sy about its point a, laid with a on b."""
    sy=sy or sx; w,h=im.size; f=-1 if flip else 1; pm=Image.new('RGBA',im.size,CL); q=pm.load(); s=im.load()
    for y in range(h):
        for x in range(w):
            r,g,bb,t=s[x,y]; q[x,y]=(r,g,bb,t) if t else (0,0,0,0)
    t=pm.transform((128,128),Image.AFFINE,(f/sx,rot,a[0]+.0-f*b[0]/sx-rot*b[1],0,1/sy,a[1]-b[1]/sy),Image.BILINEAR); u=t.load(); S=set()
    for y in range(128):
        for x in range(128):
            r,g,bb,k=u[x,y]
            if k>=128 and (only is None or (x,y) in only): p[x,y]=(min(255,r*255//k),min(255,g*255//k),min(255,bb*255//k),255); S.add((x,y))
    return S
