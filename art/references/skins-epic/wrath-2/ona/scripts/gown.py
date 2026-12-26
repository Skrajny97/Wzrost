# gown.py: her long gown in motion: one drawing for all eight frames. The front edge with the panel moves as a whole with knee and shin, the back edge stays by the cloak, the folds between them only grow a little wider or narrower;
# the hem rises where the shin lifts it, so that the boot's tip looks out. Canvas coordinates: the drawing + OFF
import math
from mend_lib import poly,load
from hint2 import lum
K=(0,1,6,255); N4=((1,0),(-1,0),(0,1),(0,-1))
# per frame of one step: how far the front edge stands ahead of the drawing at the knee (y 90) and at the hem (y 120), the back edge at the hem, and how far the hem is lifted in front
KNEE=(1.8,.3,2.0,3.8); HEM=(4.6,-.6,-1.6,2.4); BACK=(-3.2,-2.2,-.6,-2.0); LIFT=(6.4,2.6,1.2,5.8)
def smooth(a,b,t): t=max(0,min(1,t)); t=t*t*(3-2*t); return a+(b-a)*t
def front(y,k): k%=4; return smooth(0,KNEE[k],(y-68)/22) if y<=90 else smooth(KNEE[k],HEM[k],(y-90)/28)
def back(y,k): k%=4; return smooth(0,BACK[k],(y-74)/44)
def edges(src):
    L,R={},{}
    for x,y in src: L[y]=min(L.get(y,999),x); R[y]=max(R.get(y,-1),x)
    return L,R
def seam(y): return 73                       # from here to the front the drawing moves whole: the panel on the front edge
def move(src,k,bottom=121):
    """The gown (drawing coordinates, y >= 69) in frame k."""
    L,R=edges(src); out={}
    for y in sorted(L):
        f,b=front(y,k),back(y,k); s0=seam(y); s1=s0+f; l0=L[y]; l1=l0+b
        for x in range(math.floor(l1)-1,math.ceil(R[y]+f)+2):
            c=x+.5
            if c>=s1: u=c-f
            else: u=l0+(c-l1)*(s0-l0)/(s1-l1)
            v=(math.floor(u),y)
            if v in src: out[x,y]=src[v]
    # the hem: lifted in front, resting behind; the lowest rows of the drawing are drawn together, never cut
    X=[x for x,y in out if y>108]; x0,x1=min(X),max(X); Y=max(y for _,y in out); T=100; new={v:c for v,c in out.items() if v[1]<T}
    for x in range(x0-2,x1+3):
        n=LIFT[k%4]*max(0,min(1,(x-(x0+(x1-x0)*.35))/((x1-x0)*.6)))**1.3; m=round(Y-n)
        for y in range(T,m+1):
            v=(x,round(T+(y-T)*(Y-T)/(m-T)))
            if v in out: new[x,y]=out[v]
    out=new
    return out
if __name__=='__main__':
    from PIL import Image
    im=load('wd-1.png'); p=im.load(); G={v:p[v] for v in poly([(52,82),(58,82),(58,86),(67,86),(67,70),(79.4,69),(79.4,84),(83,110),(83,120),(46,120),(46.6,112),(49,100),(51,84)]) if p[v][3] and v[1]<=120 and not (p[v][0]>p[v][2]+22 and v[1]<86 and v[0]<68)}
    W=Image.new('RGB',(4*(60*9+6),62*9),(90,90,90))
    for k in range(4):
        q=Image.open(f'w-A-{k+1}.png').convert('RGBA'); g=Image.new('RGBA',(128,128),(40,48,34,255)); g.alpha_composite(q); t=g.load()
        for (x,y),c in move(G,k).items():
            v=(x-2,y+1)
            if 0<=v[0]<128 and 0<=v[1]<128: t[v]=c
        W.paste(g.convert('RGB').crop((36,64,96,126)).resize((540,558),0),(k*546,0))
    W.save('v2.png'); print(W.size)
