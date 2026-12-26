# feather.py: the portrait's own peacock feather straightened into a texture and laid along a curve, as a hint for PixelLab
import math
from lib import *
SRC=Image.open('p-feather.png').convert('RGBA'); q=SRC.load()
rows={}
for y in range(128):
    xs=[x for x in range(96) if q[x,y][3]]
    if xs: rows[y]=(min(xs),max(xs))
Y0,Y1=min(rows),max(rows)
def tex(u,v,mirror=False):
    """u 0 (root) … 1 (tip), v -1 … 1 across"""
    if mirror: v=-v
    y=Y0+u*(Y1-Y0); yi=min(Y1,max(Y0,int(y+.5))); a,b=rows[yi]; a+=1; b-=1
    if b<a: a=b=(rows[yi][0]+rows[yi][1])//2
    x=int(round(a+(v+1)/2*(b-a))); c=q[max(a,min(b,x)),yi]; return c if c[3] else None
def bez(P,t):
    a,b,c=P; s=1-t; return a[0]*s*s+2*b[0]*s*t+c[0]*t*t,a[1]*s*s+2*b[1]*s*t+c[1]*t*t
def width(u,w,neck=.36):
    """half width along the feather: narrow at the root, widest round the eye, a round end"""
    a=neck+(1-neck)*min(1,(u/.78))**1.3
    if u>.86: a*=math.sqrt(max(0,1-((u-.86)/.14)**2))
    return w*a
def feather(P,w,shade=1.0,mirror=False,clip=None,edge='04100c',tint=None,line=True):
    """pixels {(x,y): colour} of one feather along the curve P (root, bend, tip)"""
    N=260; C=[bez(P,i/N) for i in range(N+1)]; L=[0]
    for a,b in zip(C,C[1:]): L.append(L[-1]+math.dist(a,b))
    out={}
    xs=[c[0] for c in C]; ys=[c[1] for c in C]
    for y in range(max(0,int(min(ys)-w-2)),min(128,int(max(ys)+w+3))):
        for x in range(max(0,int(min(xs)-w-2)),min(128,int(max(xs)+w+3))):
            if clip and (x,y) not in clip: continue
            px,py=x+.5,y+.5; i=min(range(0,N+1,2),key=lambda i:(C[i][0]-px)**2+(C[i][1]-py)**2); u=L[i]/L[-1]
            j=min(N-1,i); tx,ty=C[j+1][0]-C[j][0],C[j+1][1]-C[j][1]; n=math.hypot(tx,ty) or 1; d=((px-C[i][0])*(-ty)+(py-C[i][1])*tx)/n; dist=math.hypot(px-C[i][0],py-C[i][1]); hw=width(u,w)
            if dist<=hw and (0<i<N or abs(abs(d)-dist)<.75):
                c=tex(u,max(-1,min(1,d/hw)),mirror)
                if c is None: continue
                r,g,b=[c[k]*shade for k in range(3)]
                if tint: r,g,b=[v*(1-tint[3])+tint[k]*tint[3] for k,v in enumerate((r,g,b))]
                out[x,y]=(int(r),int(g),int(b),255)
    if line:
        E={(x+a,y+b) for x,y in out for a,b in N4}-set(out)
        for v in E:
            if (not clip or v in clip) and 0<=v[0]<128 and 0<=v[1]<128: out[v]=H(edge)
    return out
if __name__=='__main__':
    from row import row
    im=Image.new('RGBA',(128,128),CL); p=im.load()
    for F in ([(100,10),(90,60),(60,100)],6.4),([(110,10),(108,60),(96,116)],6.4): 
        for v,c in feather(*F).items(): p[v]=c
    print(row([im],(40,0,128,128),'v1.png',1,8))
