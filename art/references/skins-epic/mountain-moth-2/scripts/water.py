# water.py: the waterfall of Duch Gór as running water. PixelLab's own streaks are read along every stream (straightened), closed into a loop and moved down by the same number of pixels in every frame;
# every pixel of the fall belongs to one stream in all frames, so the eye follows the light downwards and nothing flickers. The foam is one drawing that swells; a few drops fly and fall back
from lib import *
SRC=dic(load('dm-d2.png')); RUN,LOOP=5,40; RUNB,LOOPB=3,24          # pixels a frame and length of the loop: front sheet, deep sheet behind it
def ip(T,y):
    if y<=T[0][0]: return T[0][1]
    for (a,p),(b,q) in zip(T,T[1:]):
        if y<=b: return p+(q-p)*(y-a)/(b-a)
    return T[-1][1]
LEFT=[(49,46.6),(56,45.0),(60,44.0),(70,41.4),(80,38.8),(90,35.6),(100,31.8),(107,28.4),(116,25.0)]; RIGHT=[(49,56.4),(55,55.0),(60,54.0),(70,51.4),(80,50.4),(90,49.0),(100,47.4),(107,46.0),(116,44.6)]
M,MB=9,9
PAL=[H(h) for h in ('234866','244d70','2c5d83','346c93','447d9d','4b88a7','5396b5','65a8c4','80bed8','93ccdf','a1d8eb','a9e5f7','b6edfb','cef7fd','e3fafd','f2fbfc')]
def near(c): return min(range(len(PAL)),key=lambda i:sum((c[j]-PAL[i][j])**2 for j in range(3)))
waters=lambda c:c[2]-c[0]>44 or min(c[:3])>200
def calm(T,w=2,least=5):
    """no run shorter than `least` along a stream (the loop is closed)"""
    n=len(T); T=[sorted(T[(i+d)%n] for d in range(-w,w+1))[w] for i in range(n)]
    for _ in range(4):
        runs=[]; i0=next((i for i in range(n) if abs(T[i]-T[i-1])>1),None)
        if i0 is None: return T
        i=i0; seen=0
        while seen<n:
            j=i; 
            while seen<n and abs(T[j%n]-T[i%n])<=1: j+=1; seen+=1
            runs.append((i,j))
            if j==i: break
            i=j
        short=[r for r in runs if r[1]-r[0]<least]
        if not short: break
        a,b=min(short,key=lambda r:r[1]-r[0]); v=T[(a-1)%n] if abs(T[(a-1)%n]-T[a%n])<abs(T[b%n]-T[a%n]) else T[b%n]
        for i in range(a,b): T[i%n]=v
    return T
def tiles():
    A=[]; B=[]
    for j in range(M):
        col=[]
        for i in range(LOOP):
            y=60+i; x=ip(LEFT,y)+(j+.5)/M*(ip(RIGHT,y)-ip(LEFT,y)); c=SRC.get((int(x),y)); col.append(near(c) if c and waters(c) else (col[-1] if col else 6))
        A.append(calm(col))
    for j in range(MB):
        col=[]
        for i in range(LOOPB):
            y=66+i; x=ip(RIGHT,y)+.6+j*1.15; c=SRC.get((int(x),y)); k=near(c) if c and waters(c) and x<58+(y-66)*.12 else (1 if (i*3+j*7)%19>6 else 3); col.append(min(k,8))
        B.append(calm(col,2,6))
    return A,B
A,B=tiles()
HEM=(0,2.4,.6,3.0,.4,2.6,1.0,2.8,1.4,2.2,.8,2)
def fall(k,sway,y0=50,y1=116,dy=0,edge=66,phase=0,hem=False,tell=None):
    """(front sheet, deep sheet) in frame k; sway(y): the sideways shift of a row"""
    F={}; D={}; T={} if tell is None else tell        # tell: takes {(x, y): the stripe}, for the maps of the light
    for y in range(y0+dy,y1+1):
        t=(y-y0-dy)/(y1-y0-dy); Y=y0+t*(y1-y0); s=sway(y); L,R=ip(LEFT,Y)+s,ip(RIGHT,Y)+s
        e=min(edge,round(58.4+(Y-50)*.075+.8*math.sin(Y*.33-k*math.pi/4)+s))
        for x in range(math.floor(R),e):
            j=int((x+.5-R)/1.7); 
            if j<0: j=0
            T[x,y]=10+j
            if hem:                               # the deep sheet ends in torn tips, the further from the fall the higher
                q=121-2.0*j-HEM[min(11,j)]+1.1*math.sin(math.pi*k/4-j*1.9)
                if y>q: continue
                if y>q-1.6 and j%3!=1: D[x,y]=PAL[5]; continue
            D[x,y]=PAL[B[j%MB][(y-66-RUNB*k-j*5)%LOOPB]] if x<e-1 else H('1c3a57')
        for x in range(math.floor(L),math.ceil(R)):
            u=(x+.5-L)/(R-L)
            if u<0 or u>=1: continue
            i=A[min(M-1,int(u*M))][(y-60-RUN*k)%LOOP]; i=min(15,i+(1 if t>.45 and i>6 else 0)+(1 if t>.75 and i>7 else 0)+(1 if t>.75 and i>10 else 0)); F[x,y]=PAL[i]; T[x,y]=1+min(M-1,int(u*M))          # the lower, the whiter
        xs=[x for x in range(math.floor(L),math.ceil(R)) if (x,y) in F]
        if xs: F[min(xs)-1,y]=PAL[1]; T[min(xs)-1,y]=0
    return F,D
def foam_src():
    out={}
    for (x,y),c in SRC.items():
        if not (13<=x<=63 and 100<=y<=123) or not (waters(c) or c[2]-c[0]>30): continue
        L=lum(c)
        if y>=113 or x<=29 and y>=106 or x>=49 and y>=101 and (L>140 or y>108) or 30<=x<=48 and y>=108 and L>185: out[x,y]=c
    # behind the legs the foam ends as it begins on the other side: PixelLab's own left end, mirrored
    left={v:c for v,c in out.items() if v[0]<=31 and v[1]>=106}
    for v in [v for v in out if v[0]>55]: out.pop(v)
    for (x,y),c in left.items():
        q=(84-x-1,y)
        if q[0]>=53 and (q[0]>=56 or q not in out): out[q]=c
    for x in range(12,72):                        # it lies flat on the ground
        ys=[y for y in range(112,122) if (x,y) in out]
        if ys and max(ys)>=117:
            for y in range(max(ys)+1,122): out[x,y]=out[x,max(ys)]
    out={v:c for v,c in out.items() if v[1]<=121}
    from walker import comps
    out={v:out[v] for v in max(comps(out),key=len)}
    box=[(x,y) for x in range(8,74) for y in range(96,124)]; free=[v for v in box if v not in out]                       # holes take dark blue
    for g in comps(free,N4):
        if all(9<v[0]<72 and 97<v[1]<123 for v in g):
            for v in g: q=SRC.get(v); out[v]=q if q and waters(q) else PAL[3]
    return out
FOAM=foam_src()
PUFF=((20,111,5.2,0.0),(29,112,5.0,1.6),(39,113,5.6,3.0),(50,107,5.0,4.4),(62,111,5.2,5.6))
def foam(k,amp=1.7):
    """every puff rises and sinks once in a cycle, one after the other; a place takes the pixel that was carried there"""
    out={}; X=[x for x,_ in FOAM]; Y=[y for _,y in FOAM]
    def lift(x,y): return sum(amp*(.5+.5*math.sin(math.pi*k/4-ph))*math.exp(-((x-cx)**2/(2*r*r)+(y-cy+3)**2/46)) for cx,cy,r,ph in PUFF)
    for y in range(min(Y)-3,max(Y)+1):
        for x in range(min(X)-2,max(X)+2):
            d=lift(x,y); v=(x+round(.35*d if x<30 else 0),y+round(d))
            if v in FOAM: out[x,y]=FOAM[v]
    return out
DROPS=((25,107,-1.05,-3.0,.78,0),(19,109,-.75,-2.5,.66,3),(31,106,-1.3,-2.6,.60,5))
def rim(C,part):
    """the dark blue line of the foam only where it borders on nothing"""
    return {(x+a,y+b):H('244d70') for x,y in part for a,b in N4 if (x+a,y+b) not in C}
def drops(k):
    D={}
    for x0,y0,vx,vy,g,ph in DROPS:
        t=(k+ph)%8; x,y=x0+vx*t,y0+vy*t+.5*g*t*t; x,y=round(x),round(y)
        if t in (0,): continue
        big=t in (2,3,4,5)
        D[x,y]=H('f2fbfc')
        if big: D[x+1,y]=H('cef7fd'); D[x,y+1]=H('93ccdf'); D[x+1,y+1]=H('4b88a7')
        else: D[x,y+1]=H('65a8c4')
    return D
if __name__=='__main__' and False:
    import subprocess
    for k in range(8):
        C={}; F,D=fall(k,lambda y:0); C.update(D); C.update(F); fo=foam(k); C.update(fo); C.update(rim(C,fo)); C.update(drops(k)); pic(C).save(f'out/wa{k+1}.png')
    subprocess.run(['python3','view.py','out/v1.png','7']+[f'out/wa{k}.png:4,46,68,126' for k in (1,2,3,4)]); subprocess.run(['python3','view.py','out/v2.png','7']+[f'out/wa{k}.png:4,46,68,126' for k in (5,6,7,8)]); print(A[3])
