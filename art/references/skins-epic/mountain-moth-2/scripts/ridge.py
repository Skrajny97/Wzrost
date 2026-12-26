# ridge.py: a mountain ridge painted in the portrait's own palette: snowy peaks with a lit and a shaded side, gullies, firs, a mossy shoulder plate with a rim of snow. Light from the front (right) and above
from lib import *
SNOW,SNOW2,ICE,ICE2=H('f2fbfc'),H('d4ddde'),H('9dbfcb'),H('7896a8')
ROCK=[H(h) for h in ('a8b3b6','7e8c92','535d63')]; DEEP=[H(h) for h in ('445b6f','2a3d52','1f2e39')]
FIR=[H(h) for h in ('416239','324b2f','1f361b','112015')]; MOSS=[H(h) for h in ('5d694b','416239','324b2f','1f361b')]
def noise(x,y,s=0):
    n=(x*374761393+y*668265263+s*974711)&0xffffffff; n=(n^(n>>13))*1274126177&0xffffffff; return ((n^(n>>16))&0xffff)/65535
def peak(ax,ay,lx,rx,by,snow,wob,seed=0):
    """apex, foot left and right, foot row, depth of the snow at the ridge line, the ridge line's wander [(row share, dx)…]"""
    D={}; h=by-ay
    def line(y):
        t=(y-ay)/h
        for (a,b),(c,d) in zip(wob,wob[1:]):
            if t<=c: return ax+b+(d-b)*(t-a)/(c-a)
        return ax+wob[-1][1]
    for y in range(ay,by+1):
        t=(y+.5-ay)/h; e=lambda s:(noise(0,(y+s)//3,seed+s)-.5)*1.6*min(1,t*3)
        x0=ax-(ax-lx)*t**.94+e(1); x1=ax+(rx-ax)*t**.94+e(2); m=line(y)
        for x in range(math.floor(x0),math.ceil(x1)+1):
            if not x0-.5<=x<=x1+.5: continue
            lit=x>=m; u=(x-m)/max(1,x1-m) if lit else (m-x)/max(1,m-x0)
            zig=[0,2,4,1,-1,3,5,2][(x+seed*3)%8]; depth=snow*(1-.35*u)+zig*(.9 if lit else .7)-(0 if lit else 3)
            if y-ay<depth: c=(SNOW if u<.72 or noise(x,y,seed)>.45 else SNOW2) if lit else (ICE if u<.7 else ICE2)
            else:
                g=(x*2+y+seed)%9 if lit else (x*2-y+seed)%8     # gullies run down the slope
                if lit: c=SNOW2 if g==0 and y-ay<depth+9 else ROCK[0] if g<3 else ROCK[1] if g<7 else ROCK[2]
                else: c=DEEP[0] if g<3 else DEEP[1] if g<7 else DEEP[2]
            D[x,y]=c
    return D
def ring(D,only=None):
    """a black line round a shape"""
    out={}
    for x,y in D:
        for a,b in N4:
            v=(x+a,y+b)
            if v not in D: out[v]=K
    return {**out,**D}
def fir(x,top,foot,w,seed=0):
    D={}; n=max(2,(foot-top)//4)
    for y in range(top,foot+1):
        t=(y-top)/(foot-top); tier=((y-top)%4)/4; r=max(0,(.35+.65*t)*w*(.55+.6*tier))
        for i in range(-round(r),round(r)+1):
            D[x+i,y]=FIR[0] if i>0 and tier<.5 and noise(i,y,seed)>.35 else FIR[1] if i>=0 else FIR[2] if i>-r*.7 else FIR[3]
    D[x,foot+1]=H('342c23'); return D
def plate(P,rim):
    """the mossy shoulder plate under the ridge: polygon; its rim as a line of snow over dark steel"""
    D={}
    for x,y in poly(P): k=noise(x//2,y//2,5); D[x,y]=ROCK[1] if k>.82 else ROCK[2] if k>.7 else MOSS[1] if k>.4 else MOSS[2] if k>.15 else MOSS[3]
    L=seg(rim)
    for x,y in L:
        for i,c in ((-1,SNOW2),(0,SNOW),(1,ICE2),(2,DEEP[0]),(3,DEEP[1])): D[x,y+i]=c
    return D
def ridge(dx=0,dy=0):
    C={}
    C.update(ring(peak(31,18,15,50,46,11,[(0,0),(.3,1),(.6,-1),(1,0)],3)))
    C.update(ring(peak(47,5,24,72,47,15,[(0,0),(.25,-1),(.5,1),(1,-2)],1)))
    C.update(ring(plate([(23,43),(29,39),(38,37),(47,38.4),(58,38),(64,41),(65,46),(55,50),(43,51),(31,48)],[(22,43),(29,46.4),(37,48.6),(46,49.6),(56,48.6),(65,45)])))
    for a in ((25,28,42,4.6,1),(33,26,44,5,2),(41,34,46,4,3)): C.update(ring(fir(*a)))
    return {(x+dx,y+dy):c for (x,y),c in C.items()}
if __name__=='__main__':
    im=pic(ridge()); im.save('out/ridge.png')
    import subprocess; subprocess.run(['python3','view.py','out/v1.png','12','out/ridge.png:10,0,76,62','out/ridge-cut.png:50,4,96,50'])
