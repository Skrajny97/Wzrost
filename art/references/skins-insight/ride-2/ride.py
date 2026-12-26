# ride.py: the rides of Autorski Wgląd drawn after the accepted walks (26.12.2026).
# PixelLab paints the rider whole at the walk's size (<name>-big.png, 128 x 128), `ride.py --big` takes small
# leftovers off it, PixelLab's own resize brings it to the riders' size (<name>-small.png), and `ride.py` sets it
# on the riders' canvas (96 x 104: the sole on row 92, the toe on column 66, the eye then falls on row 32), puts
# single pixels right (outlines, reins, stray points, the coat's hem) and gives the skin the walk's colours:
# <name>-ride.png. No face is drawn by hand. sm = Zbroja Systemu, the man; sw = the woman; nm = Płaszcz Narratora,
# the man; 1 and 2 are the two versions the author chooses from.
import os,sys
from PIL import Image
HERE=os.path.dirname(os.path.abspath(__file__))
# the large drawings
CL=(0,0,0,0); BR=((74,45,31,255),(59,36,27,255))
def lone(im,keep=0):
    """points and islands of fewer than 12 pixels that hang in the air go away"""
    p=im.load(); w,h=im.size; seen=set()
    for x in range(w):
        for y in range(h):
            if p[x,y][3] and (x,y) not in seen:
                S=[(x,y)]; seen.add((x,y)); i=0
                while i<len(S):
                    a,b=S[i]; i+=1
                    for u in (-1,0,1):
                        for v in (-1,0,1):
                            q=(a+u,b+v)
                            if 0<=q[0]<w and 0<=q[1]<h and q not in seen and p[q][3]: seen.add(q); S.append(q)
                if len(S)<12:
                    for q in S: p[q]=CL
                    pass
def rowcopy(p,src,rows,x0,x1):
    for y in rows:
        for x in range(x0,x1): p[x,y]=p[x,src]
def load(f):
    im=Image.open(os.path.join(HERE,f)).convert('RGBA'); p=im.load()
    for x in range(im.width):
        for y in range(im.height): p[x,y]=p[x,y][:3]+(255,) if p[x,y][3]>127 else CL
    return im
def big_sm1():
    im=load('sm1-big.png'); p=im.load(); rowcopy(p,99,(100,101,102),84,98); return im
def big_sm2():
    im=load('sm2-big.png'); p=im.load(); rowcopy(p,95,(96,97,98),80,94); p[100,58]=p[99,58]; return im
def big_sw1():
    im=load('sw1-big.png'); p=im.load(); p[88,74]=BR[0]; p[48,47]=p[47,47]; return im
def big_sw2():
    im=load('sw2-big.png'); p=im.load(); p[32,34]=CL; p[39,73]=p[39,72]; p[95,56]=BR[0]; return im
def big_nm1():
    im=load('nm1-big.png'); p=im.load()
    for y in range(66,75): p[64,y]=p[63,y]
    for v in ((95,74),(96,74),(97,74)): p[v]=BR[1]
    p[81,61]=p[82,61]; return im
def big_nm2():
    im=load('nm2-big.png'); p=im.load()
    for y in range(59,66): p[61,y]=p[60,y]
    p[94,67]=BR[1]; return im
# the riders' canvas
def solid(im):
    p=im.load()
    for x in range(im.width):
        for y in range(im.height): p[x,y]=p[x,y][:3]+(255,) if p[x,y][3]>127 else CL
    return im
def place(im,toe=66,sole=92,box=None):
    im=solid(im.convert('RGBA')); p=im.load(); w,h=im.size
    s=max(y for y in range(h) for x in range(w//2,w) if p[x,y][3]); t=max(x for y in range(s-7,s+1) for x in range(w) if p[x,y][3])
    o=Image.new('RGBA',(96,104),CL); o.paste(im,(toe-t,sole-s)); return o,(toe-t,sole-s)
# single pixels at the riders' size
H=lambda s:tuple(int(s[i:i+2],16) for i in (0,2,4))+(255,)
BK=H('050507'); R1,R2=H('6b4430'),H('4a2d1f')
def get(n): im,_=place(Image.open(os.path.join(HERE,n+'-small.png'))); return im,im.load()
def inside(P,x,y):
    n=False; j=len(P)-1
    for i in range(len(P)):
        a,b=P[i]; c,d=P[j]
        if (b>y+.5)!=(d>y+.5) and x+.5<(c-a)*(y+.5-b)/(d-b)+a: n=not n
        j=i
    return n
WING=[(0,14),(36,14),(36,24),(33,30),(33.6,35),(30,37),(27.6,39),(26.6,46),(25.6,54),(24,62),(20,78),(0,80)]
isw=lambda c:c[3] and c[1]>c[0]+22 and .3*c[0]+.59*c[1]+.11*c[2]>52
def rein(p,L):
    for i,v in enumerate(L): p[v]=(R1,R2)[i%2]
def sm1():
    im,p=get('sm1'); q=get('sm2')[1]
    for x in range(36):
        for y in range(14,80):
            if inside(WING,x,y) and isw(p[x,y]): p[x,y]=CL
    for x in range(36):
        for y in range(14,80):
            if inside(WING,x,y) and isw(q[x,y]) and not p[x,y][3]: p[x,y]=q[x,y]
    for v in ((58,86),(43,72),(44,72)): p[v]=BK
    p[35,51]=p[34,51]; p[19,76]=p[20,76]; p[30,36]=p[29,36]; p[32,35]=p[31,35]; return im
def sm2():
    im,p=get('sm2'); p[31,65]=p[32,66]; p[42,72]=p[43,72]=BK; p[35,34]=BK; return im
def sw1():
    im,p=get('sw1'); p[21,56]=p[20,56]; rein(p,[v for v in ((52,55),(53,56),(54,57),(55,58),(56,59),(57,60),(58,61))]); return im
def sw2():
    im,p=get('sw2')
    L=[(x,y) for y in range(46,58) for x in range(51,70) if p[x,y][3] and ((p[x,y][0]>p[x,y][2]+14) or (p[x,y][0]>120 and 47<y<56 and 52<x<58))]
    for i,(x,y) in enumerate(L): p[x,y]=R1 if (x+y)%2 else R2
    for v in ((54,50),(54,51),(55,52),(53,53),(55,53),(54,54)): p[v]=CL
    return im
def nm1():
    im,p=get('nm1'); p[33,27]=BK; p[40,38]=H('3c3b42'); p[40,39]=H('4d4c54')
    for x in (30,31,32,33): p[x,73]=H('0d0d1b')
    for v in ((54,59),(56,60)): p[v]=R2
    p[55,59]=H('33251c'); return im
def nm2():
    im,p=get('nm2')
    for x in (32,33,34): p[x,73]=H('0d0d1b')
    for x in (35,36): p[x,72]=BK
    for v in ((57,58),(58,59),(62,66)): p[v]=R2
    p[49,57]=BK; return im
SKIN=dict(sm=((1.167,1.187,1.186),[(36,28,50,39)]),sw=((1.022,1.115,1.10),[(39,30,48,38)]),nm=((1.04,1.115,1.133),[(39,32,47,39),(49,51,58,60)]))
def skin(k,im):
    """the skin in the colours of the accepted walk; gives back where it is, for the skin tones"""
    g,B=SKIN[k[:2]]; p=im.load(); L=[]
    for a,b,c,d in B:
        for y in range(b,d):
            for x in range(a,c):
                q=p[x,y]
                if q[3] and q[0]>q[1]+18 and q[1]>q[2]+4 and q[0]>90 and (q[1]/q[0]<.8 or k[:2]!='nm'): p[x,y]=tuple(min(v,round(q[i]*g[i])) for i,v in enumerate((236,190,158)))+(255,); L.append((x,y))
    return L
ALL=dict(sm1=sm1,sm2=sm2,sw1=sw1,sw2=sw2,nm1=nm1,nm2=nm2); BIG=dict(sm1=big_sm1,sm2=big_sm2,sw1=big_sw1,sw2=big_sw2,nm1=big_nm1,nm2=big_nm2)
if __name__=='__main__':
    if '--big' in sys.argv:
        for k,f in BIG.items(): im=f(); lone(im); im.save(os.path.join(HERE,k+'-clean.png'))
    else:
        for k,f in ALL.items(): im=f(); L=skin(k,im); im.save(os.path.join(HERE,k+'-ride.png')); print(k,'skin',L)
