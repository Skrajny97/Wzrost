# tint.py: only colours: the robe as midnight blue silk, going to violet towards the hem; the cloak royal violet; the three lights further apart. Shapes, edges, skin, gold, silver, hair, cloud and boots stay
import sys
from PIL import Image
from mend_lib import poly
from hint2 import lum
HX=lambda h:tuple(int(h[i:i+2],16) for i in (0,2,4))
BLUE=[(0,'04050d'),(.2,'0a0f26'),(.42,'121c40'),(.64,'1d305e'),(.84,'2f4a83'),(1,'4766a0')]
VIOL=[(0,'070410'),(.2,'150c2a'),(.42,'281a48'),(.64,'3d2b6a'),(.84,'57418d'),(1,'7760ae')]
def ramp(R,t):
    t=max(0,min(1,t))
    for (a,ca),(b,cb) in zip(R,R[1:]):
        if t<=b: k=(t-a)/(b-a); A,B=HX(ca),HX(cb); return tuple(round(A[i]+(B[i]-A[i])*k) for i in range(3))
    return HX(R[-1][1])
def cloth(c):
    r,g,b=c[:3]; return b>g and 5<lum(c)<84 and b-min(r,g)>=6 and g-r<8 and not (r>g+9 and r>=b-14)
def tint(im,cloak,violet_from,lo=9,hi=66,gamma=1.12,fade=None,start=lambda x:50 if x<73 else 47):
    """fade(x,y): how much of the new colour (1 all, 0 none): it dies away into the cloud."""
    p=im.load(); C=poly(cloak) if cloak else set(); out=im.copy(); q=out.load(); y0,y1=violet_from
    for x in range(128):
        for y in range(start(x),128):
            c=p[x,y]
            if not c[3] or not cloth(c): continue
            f=fade(x,y) if fade else 1
            if f<=0: continue
            t=max(0,min(1,(lum(c)-lo)/(hi-lo)))**gamma; w=1 if (x,y) in C else max(0,min(1,(y-y0)/(y1-y0))); A,B=ramp(BLUE,t),ramp(VIOL,t); n=[A[i]*(1-w)+B[i]*w for i in range(3)]; q[x,y]=tuple(round(c[i]*(1-f)+n[i]*f) for i in range(3))+(255,)
    return out
CLOAK_A=[(49,46),(55,46),(53.6,62),(52,80),(51.6,101),(54,104),(48,121),(8,121),(8,104),(24,95),(34,92),(40,76),(46,58)]
def tintA(im): return tint(im,CLOAK_A,(210,240),fade=lambda x,y: max(0,min(1,(106-y-(52-x)*.35)/12)) if x<53 else 1)
def tintB(im): return tint(im,None,(70,108),fade=lambda x,y: max(0,min(1,(x-26-(y-104)*.2)/14)))
if __name__=='__main__':
    from row import row
    a=Image.open('best-A.png').convert('RGBA'); b=Image.open('best-B.png').convert('RGBA'); tintA(a).save('tint-A.png'); tintB(b).save('tint-B.png'); print(row(['best-A.png','tint-A.png','best-B.png','tint-B.png'],(4,0,106,126),'v1.png',4,8))
