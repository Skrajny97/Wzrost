# fist.py: the fist of the first frame, smaller, as one piece on the second rider; the tassels of PixelLab's masked pass of the same rider
from bodies import *
def fist2(im,s=.8,at=(35.0,68.0)):
    st=first(); q=st.load(); o=Image.new('RGBA',st.size,CL); r=o.load(); p=im.load()
    for y in range(72,83):
        for x in range(51,64):
            c=q[x,y]
            skin=redness(c)>24 and lum(c)>34
            edge=lum(c)<34 and any(0<=x+a<128 and redness(q[x+a,y+b])>24 and lum(q[x+a,y+b])>34 for a,b in N4)
            if c[3] and (skin or edge): r[x,y]=c
    for v,c in votes(o,(50,71,64,83),s,(57.0,77.5),at,light=1.0,red=1.0).items(): p[v]=c
def tassels2(im):
    q=placed(D+'rider7-epic14-death-2-whole-1303147538-0.png',2,0).load(); p=im.load()
    for y in range(62,71):
        for x in range(41,49):
            c=q[x,y]
            if c[3] and lum(c)>95 and redness(c)<20 and p[x,y][3] and lum(p[x,y])<70: p[x,y]=near(c,BONE)
def tassels(im,a=(42.5,60.0),at=(47.5,63.0),s=.84):
    """the two rope ends PixelLab drew on its other rider (reins-5, version 0), smaller, as one piece under the knot"""
    q=Image.open(D+'rider7-epic14-death-reins-5-753491284-0.png').convert('RGBA'); r=q.load(); o=Image.new('RGBA',q.size,CL); t=o.load(); p=im.load()
    for y in range(60,71):
        for x in range(38,49):
            c=r[x,y]
            if not c[3]: continue
            bone=lum(c)>70 and redness(c)<24
            L=38 if y<64 else 38; 
            if bone and x>=39: t[x,y]=c
            elif lum(c)<40 and any(lum(r[x+i,y+j])>70 and x+i>=39 and redness(r[x+i,y+j])<24 and 39<=x+i<=47 for i,j in N8): t[x,y]=(3,3,4,255)
    for v,c in votes(o,(38,60,49,71),s,a,at,need=.42,light=1.35).items():
        if p[v][3]: p[v]=near(c,BONE)
