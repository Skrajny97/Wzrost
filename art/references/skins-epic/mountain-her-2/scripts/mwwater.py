# mwwater.py: the waterfall of Duch Gór, her: his running water, narrower and lighter. The streaks are read from PixelLab's drawing of his fall along every stream, closed into a loop and moved down by the same number of pixels in every frame;
# the foam is dense where the fall strikes, rolls backwards in smaller and smaller curls to single drops and ends low behind the heel. Everything in her walk's own coordinates
import math
from lib import *
def dic(f): p=load(f).load(); return {(x,y):p[x,y] for y in range(128) for x in range(128) if p[x,y][3]}
D1,D2,D3=(dic(f'mw/dm-d{i}.png') for i in (1,2,3))
PAL=[H(h) for h in ('234866','244d70','2c5d83','346c93','447d9d','4b88a7','5396b5','65a8c4','80bed8','93ccdf','a1d8eb','a9e5f7','b6edfb','cef7fd','e3fafd','f2fbfc')]
def near(c): return min(range(len(PAL)),key=lambda i:sum((c[j]-PAL[i][j])**2 for j in range(3)))
snap=lambda c:PAL[near(c)]
waters=lambda c:c[2]-c[0]>44 or min(c[:3])>200
def ip(T,y):
    if y<=T[0][0]: return T[0][1]
    for (a,p),(b,q) in zip(T,T[1:]):
        if y<=b: return p+(q-p)*(y-a)/(b-a)
    return T[-1][1]
# ---- the streaks: his streams, read in his drawing
SL=[(49,46.6),(56,45.0),(60,44.0),(70,41.4),(80,38.8),(90,35.6),(100,31.8),(107,28.4),(116,25.0)]; SR=[(49,56.4),(55,55.0),(60,54.0),(70,51.4),(80,50.4),(90,49.0),(100,47.4),(107,46.0),(116,44.6)]
RUN,LOOP,RUNB,LOOPB=5,40,3,24; M,MB=7,7
def calm(T,w=2,least=5):
    """no run shorter than `least` along a stream (the loop is closed)"""
    n=len(T); T=[sorted(T[(i+d)%n] for d in range(-w,w+1))[w] for i in range(n)]
    for _ in range(4):
        i0=next((i for i in range(n) if abs(T[i]-T[i-1])>1),None)
        if i0 is None: return T
        runs=[]; i=i0; seen=0
        while seen<n:
            j=i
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
            y=60+i; x=ip(SL,y)+(j+.5)/M*(ip(SR,y)-ip(SL,y)); c=D2.get((int(x),y)); col.append(near(c) if c and waters(c) else (col[-1] if col else 6))
        A.append(calm(col))
    for j in range(MB):
        col=[]
        for i in range(LOOPB):
            y=66+i; x=ip(SR,y)+.6+j*1.15; c=D2.get((int(x),y)); k=near(c) if c and waters(c) and x<58+(y-66)*.12 else (1 if (i*3+j*7)%19>6 else 3); col.append(min(k,8))
        B.append(calm(col,2,6))
    return A,B
A,B=tiles()
# ---- her fall: left and right edge of the front sheet, right edge of the deep one
LEFT=[(48,38.6),(56,37.4),(66,35.4),(76,33.0),(86,30.2),(96,26.8),(106,22.8),(118,18.6)]; RIGHT=[(48,46.0),(56,45.2),(66,43.8),(76,42.2),(86,40.4),(96,38.2),(106,35.6),(118,33.0)]; EDGE=[(48,55.0),(70,55.6),(96,54.0),(118,51.0)]
HEM=(0,2.4,.6,3.0,.4,2.6,1.0,2.8,1.4,2.2,.8,2); LIGHT=1
def fall(k,sway,y0=48,y1=117,dy=0,tell=None):
    """(front sheet, deep sheet) in frame k; sway(y): the sideways shift of a row; into `tell` goes which stripe a place is of: 0 the left edge, 1 to 7 the bright sheet, from 8 on the deep one"""
    F={}; D={}
    for y in range(y0+dy,y1+1):
        t=(y-y0-dy)/(y1-y0-dy); Y=y0+t*(y1-y0); s=sway(y); L,R=ip(LEFT,Y)+s,ip(RIGHT,Y)+s; e=round(ip(EDGE,Y)+.8*math.sin(Y*.33-k*math.pi/4)+s*.7)
        for x in range(math.floor(R),e):
            j=max(0,int((x+.5-R)/1.7)); q=119-2.2*j-HEM[min(11,j)]+1.1*math.sin(math.pi*k/4-j*1.9)       # the deep sheet ends in torn tips
            if y>q: continue
            if tell is not None: tell[x,y]=8+j
            if y>q-1.6 and j%3!=1: D[x,y]=PAL[5]; continue
            D[x,y]=PAL[min(9,B[j%MB][(y-66-RUNB*k-j*5)%LOOPB]+(1 if B[j%MB][(y-66-RUNB*k-j*5)%LOOPB]>2 else 0))] if x<e-1 else H('1c3a57')
        for x in range(math.floor(L),math.ceil(R)):
            u=(x+.5-L)/(R-L)
            if u<0 or u>=1: continue
            i=A[min(M-1,int(u*M))][(y-60-RUN*k)%LOOP]; i=min(15,i+(LIGHT if i>3 else 0)+(1 if t>.45 and i>6 else 0)+(1 if t>.75 and i>7 else 0)+(1 if t>.75 and i>10 else 0)); F[x,y]=PAL[i]      # the lower, the whiter
            if tell is not None: tell[x,y]=1+min(M-1,int(u*M))
        xs=[x for x in range(math.floor(L),math.ceil(R)) if (x,y) in F]
        if xs: F[min(xs)-1,y]=PAL[1]
        if xs and tell is not None: tell[min(xs)-1,y]=0
    return F,D
# ---- the foam: his curls and splashes, a size smaller
def comps(S,N=N8):
    left=set(S); G=[]
    while left:
        q=left.pop(); g=[q]
        for x,y in g:
            for a,b in N:
                u=(x+a,y+b)
                if u in left: left.remove(u); g.append(u)
        G.append(g)
    return sorted(G,key=len,reverse=True)
def piece(S,pts,least=70): return {(x-10,y):snap(S[x,y]) for x,y in poly(pts) if (x,y) in S and waters(S[x,y]) and lum(S[x,y])>least}
def scaled(D,q,ax,ay,bx,by):
    """D made q times as large round (ax, ay), which goes to (bx, by): every new pixel takes the colour that fills most of its place"""
    out={}; X=[x for x,_ in D]; Y=[y for _,y in D]; n=5
    for y in range(math.floor(by+(min(Y)-ay)*q)-1,math.ceil(by+(max(Y)+1-ay)*q)+1):
        for x in range(math.floor(bx+(min(X)-ax)*q)-1,math.ceil(bx+(max(X)+1-ax)*q)+1):
            cnt={}
            for i in range(n):
                for j in range(n): c=D.get((math.floor(ax+(x+(i+.5)/n-bx)/q),math.floor(ay+(y+(j+.5)/n-by)/q))); cnt[c]=cnt.get(c,0)+1
            c=max(cnt,key=lambda c:(cnt[c]+(1.5 if lum(c)>200 else 0) if c else cnt[c]*.92))
            if c: out[x,y]=c
    return out
def tidy(D,least=6):
    for g in comps(D):
        if len(g)<least:
            for v in g: D.pop(v)
    return D
def calm2(D):
    for _ in range(2):
        E=dict(D)
        for (x,y),c in D.items():
            n=[D[x+a,y+b] for a,b in N4 if (x+a,y+b) in D]
            if len(n)==4 and c not in n: E[x,y]=sorted(n,key=lum)[2]
        D=E
    return D
CURL=tidy({v:c for v,c in piece(D2,[(15,122),(15,117),(15,112),(18,108.6),(21,107),(26,107),(27.4,110),(27,114),(28,117),(27,122)]).items() if v[1]<=121})
TORN=tidy({(x,y-1):c for (x,y),c in piece(D1,[(16,121.6),(18,113),(20,108.6),(26,108.6),(30,111),(30,122.6),(24,123)],90).items()})
KIND=((CURL,1.0,0),(TORN,1.0,1))
Q0=.84; QS,QP=.70,.72; END=(1.0,122.0); START=(20.0,122.0)      # how large the first curl is beside his; the chain's end and beginning
def tail(k):
    """two kinds of curls take turns; in a loop every curl goes two stops, so the picture closes"""
    C={}
    for i in range(9,-2,-1):
        s=i+2*(k%8)/8
        if s<0: continue
        S,f,up=KIND[i%2]; lx=min(x for x,_ in S); q=Q0*QS**s*f; bx=END[0]+(START[0]-END[0])*QP**s; by=122.0-up*QS**(s*.5)
        if q*14<.8: continue
        w=scaled(S,q,lx,122,bx,by)
        if not w: continue
        if q*14<6.5: lo=max(y for _,y in w); w={(x,y):(PAL[14] if y<lo or q*14<1.6 else PAL[10]) for x,y in w}
        else: w=calm2(w)
        for (x,y) in list(w):                     # a thin blue line parts a curl from the smaller one behind it, only where both are big enough
            for a,b in ((-1,0),(0,-1),(-1,-1)):
                v=(x+a,y+b)
                if v not in w and v in C and q*14>6: C[v]=PAL[8]
        C.update(w)
    return C
MASS={(x+4,y-1):c for (x,y),c in piece(D1,[(17,122),(18,113),(20,108.6),(27,108.6),(31,113),(36,114.6),(41,113),(42,117),(42,123.6),(17,123.6)],90).items()}
RICH=piece(D2,[(33,119),(33,113),(32,109),(36,105),(47,105),(47,113),(46,119)],60)
FRONT={(x+1,y+1):c for (x,y),c in piece(D3,[(44,121),(44,113),(47,112),(52,113),(56,116),(56,121)],60).items() if lum(c)>110}
_B={v:c for v,c in {**FRONT,**MASS,**RICH}.items() if v[1]<=122}
BODY=calm2({v:c for v,c in scaled(_B,Q0,14,122,17.0,122).items() if v[1]<=121})
LOW=lambda x:121.6 if x<20 else 121 if x<24 else 122 if x<30 else 121 if x<33 else 122 if x<38 else 121 if x<42 else 120
for x in range(10,50):                            # every curl reaches its own bottom, no gaps under it
    ys=[y for (X,y) in BODY if X==x]
    if ys and max(ys)>=117:
        for y in range(max(ys)+1,int(LOW(x))+1): BODY[x,y]=PAL[9] if (x//3)%2 else PAL[12]
BODY=tidy(BODY,4); X_=[x for x,_ in BODY]
PUFF=((20,112,4.4,0.0),(26,111,4.4,1.5),(32,111,4.4,3.0),(37,114.6,4.0,4.4),(42,118,3.0,5.6))
def boil(k,amp=1.7):
    out={}; X=[x for x,_ in BODY]; Y=[y for _,y in BODY]
    lift=lambda x,y:sum(amp*(.5+.5*math.sin(math.pi*k/4-ph))*math.exp(-((x-cx)**2/(2*r*r)+(y-cy+3)**2/40)) for cx,cy,r,ph in PUFF)
    for y in range(min(Y)-3,max(Y)+1):
        for x in range(min(X)-2,max(X)+2):
            v=(x,y+round(lift(x,y)))
            if v in BODY: out[x,y]=BODY[v]
    return out
def foam(k):
    C=tail(k); B_=boil(k)
    for (x,y) in list(B_):
        for a,b in ((-1,0),(0,-1)):
            v=(x+a,y+b)
            if v not in B_ and v in C and (y+x)%4: C[v]=PAL[8]
    C.update(B_); C={v:c for v,c in C.items() if v[0]>=0 and v[1]<=122}
    X=[x for x,_ in C]; Y=[y for _,y in C]; free=[(x,y) for x in range(min(X)-1,max(X)+2) for y in range(min(Y)-1,max(Y)+2) if (x,y) not in C]
    for g in comps(free,N4):
        if len(g)<=2:
            for v in g: C[v]=PAL[9]
    return C
# single drops: x, y, vx, vy, g, the frame it is thrown in, how many frames it flies, big in the middle of its way
SPRAY=((17.0,108.0,-1.35,-2.3,1.0,0,7,1),(21.0,105.0,-.9,-2.8,1.05,3,7,1),(14.0,113.0,-1.2,-1.9,.95,5,6,0),(43.0,118.0,.7,-2.0,.80,2,5,0)); BOOTS=((38.0,114.0,-.5,-3.1,1.1,4,5,1),(41.6,116.0,.5,-2.8,1.15,5,4,0),(44.0,114.6,-.35,-2.9,1.1,0,5,1),(40.0,113.0,-.7,-2.5,1.0,1,4,0))
def drops(k,which=SPRAY+BOOTS):
    D={}
    for x0,y0,vx,vy,g,k0,n,big in which:
        t=(k-k0)%8
        if t<1 or t>n: continue
        x,y=round(x0+vx*t),round(y0+vy*t+.5*g*t*t)
        if x<0: continue
        D[x,y]=H('f2fbfc')
        if big and 1<t<n: D[x+1,y]=H('cef7fd'); D[x,y+1]=H('93ccdf'); D[x+1,y+1]=H('4b88a7')
        else: D[x,y+1]=H('65a8c4')
    return D
def rim(C,part): return {(x+a,y+b):H('244d70') for x,y in part for a,b in N4 if (x+a,y+b) not in C}
if __name__=='__main__':
    from row import row
    I=[]
    for k in range(8):
        C={}; F,D=fall(k,lambda y:-1.2*math.cos(math.pi*(k-1)/4-(y-50)/11)*(1-.25*(y-50)/66)); C.update(D); C.update(F); fo=foam(k); C.update(fo); C.update(rim(C,fo)); C.update(drops(k)); im=Image.new('RGBA',(128,128),CL); q=im.load()
        for v,c in C.items():
            if 0<=v[0]<128 and 0<=v[1]<128: q[v]=c
        I.append(im)
    print(row(I,(0,44,60,126),'v1.png',8,5))
