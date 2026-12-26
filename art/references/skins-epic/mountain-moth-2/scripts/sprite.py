# sprite.py: turning small drawings without mush: RotSprite (three times Scale2x, turned at eight times the size, every pixel takes the most frequent colour of its own middle)
import math
import numpy as np
from lib import *
def _ids(d,pad=3):
    xs=[x for x,_ in d]; ys=[y for _,y in d]; x0,y0=min(xs)-pad,min(ys)-pad; w,h=max(xs)-x0+pad+1,max(ys)-y0+pad+1
    pal=[None]+sorted(set(d.values())); ix={c:i for i,c in enumerate(pal)}; a=np.zeros((h,w),int)
    for (x,y),c in d.items(): a[y-y0,x-x0]=ix[c]
    return a,pal,x0,y0
def scale2x(a):
    p=np.pad(a,1,mode='edge'); C=p[1:-1,1:-1]; U,D,L,R=p[:-2,1:-1],p[2:,1:-1],p[1:-1,:-2],p[1:-1,2:]; h,w=a.shape; o=np.zeros((h*2,w*2),a.dtype); g=(U!=D)&(L!=R)
    o[0::2,0::2]=np.where(g&(L==U),L,C); o[0::2,1::2]=np.where(g&(U==R),R,C); o[1::2,0::2]=np.where(g&(L==D),L,C); o[1::2,1::2]=np.where(g&(D==R),R,C); return o
def turn(d,piv,deg,to=None,sx=1.0,sy=1.0,keep=()):
    """d turned by deg (clockwise on the screen is negative: x to the right, y down, angle as in arm.py: positive swings the lower end to the right) about piv, piv laid on `to`"""
    if not d: return {}
    to=to or piv; a,pal,x0,y0=_ids(d); b=scale2x(scale2x(scale2x(a))); r=math.radians(deg); c,s=math.cos(r),math.sin(r); H_,W_=b.shape; out={}
    R=int(max(math.hypot(x-piv[0],y-piv[1]) for x,y in d))+3; F=[(i+.5)/4 for i in range(4)]
    X=np.arange(math.floor(to[0])-R,math.floor(to[0])+R+1); Y=np.arange(math.floor(to[1])-R,math.floor(to[1])+R+1); gx,gy=np.meshgrid(X,Y); votes=[]
    for fy in F:
        for fx in F:
            dx=(gx+fx-to[0]); dy=(gy+fy-to[1])          # inverse of: x' = x c + y s, y' = -x s + y c
            u=(dx*c-dy*s)/sx+piv[0]; v=(dx*s+dy*c)/sy+piv[1]
            iu=np.floor((u-x0)*8).astype(int); iv=np.floor((v-y0)*8).astype(int); ok=(iu>=0)&(iu<W_)&(iv>=0)&(iv<H_); votes.append(np.where(ok,b[np.clip(iv,0,H_-1),np.clip(iu,0,W_-1)],0))
    V=np.stack(votes); mid=[5,6,9,10]
    for j in range(gx.shape[0]):
        for i in range(gx.shape[1]):
            q=V[:,j,i]; n=np.count_nonzero(q)
            if n<8: continue
            h={}
            for t,k in enumerate(q):
                if k: h[k]=h.get(k,0)+(2 if t in mid else 1)
            out[int(gx[j,i]),int(gy[j,i])]=pal[max(h,key=lambda k:h[k])]
    return out
def group(d):
    left=set(d); G=[]
    while left:
        q=left.pop(); g={q}; Q=[q]
        while Q:
            x,y=Q.pop()
            for a,b in N8:
                u=(x+a,y+b)
                if u in left: left.remove(u); g.add(u); Q.append(u)
        G.append(g)
    return sorted(G,key=len,reverse=True)
def outline(d,col=K,top=26):
    """the border of a shape gets its dark line again, inside the shape"""
    out=dict(d)
    for (x,y),c in d.items():
        if any((x+a,y+b) not in d for a,b in N4) and lum(c)>top: out[x,y]=col
    return out
if __name__=='__main__':
    import subprocess
    O=dic(load('../../gmwt/art/references/walks/start/skin-epic-warrior-male.png')); arm={v:O[v] for v in poly([(47.4,46),(59,46),(59,56),(58,70),(61,72),(61,84),(49,84),(49,66),(45,58)]) if v in O}; im=Image.new('RGBA',(128,128),CL); p=im.load()
    for i,a in enumerate((-30,-15,0,20,40)):
        for v,c in turn(arm,(54,48),a,(14+i*24,20)).items():
            if 0<=v[0]<128 and 0<=v[1]<128: p[v]=c
    im.save('out/turn.png'); subprocess.run(['python3','view.py','out/v3.png','12','out/turn.png:0,10,128,70'])
