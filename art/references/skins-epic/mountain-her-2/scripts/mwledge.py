# mwledge.py: pattern of her ledge: one peak, two firs, a shelf of snow with icicles, a size smaller than his and closer to the neck
import math
from lib import *
from mwwater import dic,scaled,comps
sys_=None
SNOW,SNOW2,ICE,ICE2=H('f2fbfc'),H('d4ddde'),H('9dbfcb'),H('7896a8'); ROCK=[H(h) for h in ('a8b3b6','7e8c92','5b6b78')]; DEEP=[H(h) for h in ('445b6f','2a3d52','1f2e39')]
def peak(ax,ay,lx,rx,by,snow,seed=0):
    """one steep peak: lit from the front (right), the ridge line wandering, the snow running down in tongues, gullies in the rock"""
    D={}; h=by-ay
    def ridge(t): return ax+[0,.9,-1.2,1.4,-.4,2.0,.6][min(6,int(t*6.99))]*min(1,t*3)
    for y in range(ay,by+1):
        t=(y+.5-ay)/h; x0=ax-(ax-lx)*t**.92+.7*math.sin(y*.9+seed); x1=ax+(rx-ax)*t**.96+.7*math.sin(y*.7+2+seed); m=ridge(t)
        for x in range(math.floor(x0),math.ceil(x1)+1):
            if not x0-.5<=x<=x1+.5: continue
            lit=x>=m; u=(x-m)/max(1,x1-m) if lit else (m-x)/max(1,m-x0); tongue=[0,3,6,2,-1,4,1,5,0,2][(x+seed*3)%10]
            if y-ay<snow*(1-.3*u)+tongue*(1.0 if lit else .7)-(0 if lit else 2): c=(SNOW if u<.70 else SNOW2) if lit else (ICE if u<.66 else ICE2)
            else:
                g=(x*2+y*1+seed)%9 if lit else (x*2-y+seed)%8
                c=(SNOW2 if g==0 and y-ay<snow+12 else ROCK[0] if g<3 else ROCK[1] if g<7 else ROCK[2]) if lit else (DEEP[0] if g<3 else DEEP[1] if g<7 else DEEP[2])
            D[x,y]=c
    return D
def ledge():
    C={}; pk=peak(43,11,27,62,45,13,1)
    for v in {(x+a,y+b) for x,y in pk for a,b in N4}-set(pk): C[v]=H('16222b')
    C.update(pk)
    # shelf: a soft lip of snow over blue ice, icicles under it
    top=lambda x:44.6+.6*math.sin(x*.55)+max(0,(27-x))*.5; bot=lambda x:49.4+1.0*math.sin(x*.42+1)-max(0,(28-x))*.9+max(0,x-46)*.18
    for x in range(23,57):
        for y in range(40,56):
            if top(x)<=y+.5<=bot(x): d=bot(x)-y; C[x,y]=SNOW if d>2.4 else H('cfeef8') if d>1.4 else H('7cc0de')
    for x in range(23,57):
        ys=[y for y in range(40,56) if (x,y) in C and top(x)<=y+.5<=bot(x)]
        if ys: C.setdefault((x,max(ys)+1),H('244d70'))
    for x,l in ((26,3),(29,6),(31,3),(34,7),(37,4)):
        y0=round(bot(x))
        for i in range(l): C[x,y0+i]=[H('e3fafd'),H('b6edfb'),H('80bed8')][min(2,int(i*3/l))]
        C[x,y0+l]=H('2c5d83')
    F=dic('mw/part-firs.png'); two={v:c for v,c in F.items() if v[0]<46 and not (v[0]>=37 and v[1]<21)}; A={v:c for v,c in F.items() if v[0]<36.5}; Bb={v:c for v,c in F.items() if 34<=v[0]<=43 and not (v in A and v[0]<36)}
    for S,q,a,b in ((Bb,.86,(38.5,47),(36.4,46.4)),(A,.90,(31.5,47),(28.6,46.6))):
        s=scaled(S,q,a[0],a[1],b[0],b[1])
        for v,c in s.items(): C[v]=c
        for v in {(x+i,y+j) for x,y in s for i,j in N4}-set(s):
            if v[1]<46 and (v not in C or lum(C[v])>60): C[v]=H('0e1a18')
    return C
if __name__=='__main__':
    from row import row
    C=ledge(); im=Image.new('RGBA',(128,128),CL); q=im.load()
    for v,c in C.items(): q[v]=c
    g=load('in/skin2-mountain-female-guide-2.png'); o=im.copy(); r=o.load(); b=g.load()
    for y in range(128):
        for x in range(128):
            if b[x,y][3] and not (x<48 and y<74): r[x,y]=b[x,y]
    print(row([im,o,'w-gm-1.png' if False else '../reszta-gm/w-dm-1.png'],(4,0,92,90),'v1.png',3,8))
