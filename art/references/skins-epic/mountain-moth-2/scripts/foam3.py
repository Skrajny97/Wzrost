# foam3.py: the foam of the waterfall behind a man who walks, from PixelLab's own drawings of this order (version 2: the curl and the torn core with the streaks; version 3: the low splashes in front).
# The core boils where the fall strikes, highest and densest there. Behind it one curl after the other rolls backwards and shrinks: the chain is similar to itself (every curl is the one before it, Q times as large), so after a loop the picture closes.
# In front it ends low at the heel in small splashes. All in the walk's own coordinates (drawing's x - 10).
from lib import *
from water import PAL,waters
from walker import comps
D2=dic(load('dm-d2.png')); D3=dic(load('dm-d3.png')); OX=-10
def snap(c): return PAL[min(range(len(PAL)),key=lambda i:sum((c[j]-PAL[i][j])**2 for j in range(3)))]
def piece(S,pts,least=70): return {(x+OX,y):snap(S[x,y]) for x,y in poly(pts) if (x,y) in S and waters(S[x,y]) and lum(S[x,y])>least}
def scaled(D,q,ax,ay,bx,by):
    """D made q times as large (q<=1) round (ax, ay), which goes to (bx, by): every new pixel takes the colour that fills most of its place"""
    out={}; X=[x for x,_ in D]; Y=[y for _,y in D]; n=5
    for y in range(math.floor(by+(min(Y)-ay)*q)-1,math.ceil(by+(max(Y)+1-ay)*q)+1):
        for x in range(math.floor(bx+(min(X)-ax)*q)-1,math.ceil(bx+(max(X)+1-ax)*q)+1):
            cnt={}
            for i in range(n):
                for j in range(n):
                    c=D.get((math.floor(ax+(x+(i+.5)/n-bx)/q),math.floor(ay+(y+(j+.5)/n-by)/q))); cnt[c]=cnt.get(c,0)+1
            c=max(cnt,key=lambda c:(cnt[c]+(1.5 if c and lum(c)>200 else 0) if c else cnt[c]*.92))
            if c: out[x,y]=c
    return out
D1=dic(load('dm-d1.png'))
def tidy(D,least=6):
    for g in comps(D):
        if len(g)<least:
            for v in g: D.pop(v)
    return D
CURL=piece(D2,[(15,122),(15,117),(15,112),(18,108.6),(21,107),(26,107),(27.4,110),(27,114),(28,117),(27,122)],70); CURL=tidy({v:c for v,c in CURL.items() if v[1]<=121})
TORN=piece(D1,[(16,121.6),(18,113),(20,108.6),(26,108.6),(30,111),(30,122.6),(24,123)],90); TORN=tidy({(x,y-1):c for (x,y),c in TORN.items()})
def calm(D):
    """no single pixel of another colour inside the foam: it takes what lies round it"""
    for _ in range(2):
        E=dict(D)
        for (x,y),c in D.items():
            n=[D[x+a,y+b] for a,b in N4 if (x+a,y+b) in D]
            if len(n)==4 and c not in n:
                n=sorted(n,key=lum); E[x,y]=n[2]
        D=E
    return D
KIND=((CURL,1.0,0),(TORN,1.0,1))                 # the drawing, its size beside the first, how many pixels higher it sits
QS,QP=.70,.735; END=(-1.0,122.0); START=(17.8,122.0)
def tail(k):
    """two kinds of curls take turns; in a loop every curl goes two stops, so the picture closes"""
    C={}
    for i in range(9,-2,-1):
        s=i+2*(k%8)/8
        if s<0: continue
        S,f,up=KIND[i%2]; lx=min(x for x,_ in S); q=QS**s*f; bx=END[0]+(START[0]-END[0])*QP**s; by=122.0-up*QS**(s*.5)
        if q*14<.8: continue
        w=scaled(S,q,lx,122,bx,by)
        if not w: continue
        if q*14<6.5:                              # a small splash is plain: white above, light blue below
            lo=max(y for _,y in w); w={(x,y):(PAL[14] if y<lo or q*14<1.6 else PAL[10]) for x,y in w}
        else: w=calm(w)
        for (x,y) in list(w):                     # a thin blue line parts a curl from the smaller one behind it, only where both are big enough
            for a,b in ((-1,0),(0,-1),(-1,-1)):
                v=(x+a,y+b)
                if v not in w and v in C and q*14>6: C[v]=PAL[8]
        C.update(w)
    return C
# the core: version 2 has the streaks running into the foam, version 1 the torn left end and the uneven bottom
MASS={(x+4,y-1):c for (x,y),c in piece(D1,[(17,122),(18,113),(20,108.6),(27,108.6),(31,113),(36,114.6),(41,113),(42,117),(42,123.6),(17,123.6)],90).items()}
RICH=piece(D2,[(33,119),(33,113),(32,109),(36,105),(47,105),(47,113),(46,119)],60)
# in front it falls to the ground and runs out in two low tongues of version 3
FRONT=piece(D3,[(44,121),(44,113),(47,112),(52,113),(56,116),(56,121)],60); FRONT={(x+1,y+1):c for (x,y),c in FRONT.items() if lum(c)>110}
BODY=calm({**FRONT,**MASS,**RICH})
LOW=lambda x:122 if x<14 else 121 if x<18 else 122 if x<25 else 121 if x<28 else 122.6 if x<34 else 121.4 if x<37 else 122 if x<42 else 121       # the bottom follows the curls
BODY={(x,y):c for (x,y),c in BODY.items() if y<=LOW(x)}
for x in range(12,44):                            # every curl reaches its own bottom, no gaps under it
    ys=[y for (X,y) in BODY if X==x]
    if ys and max(ys)>=117:
        for y in range(max(ys)+1,int(LOW(x))+1): BODY[x,y]=PAL[9] if (x//3)%2 else PAL[12]
BODY={v:c for v,c in BODY.items() if not (v[0]<16 and v[1]>115+(v[0]-11)*1.1)}; BODY=tidy(BODY,4)
PUFF=((17,111,5.0,0.0),(24,110,5.0,1.5),(31,110,5.0,3.0),(37,114,4.4,4.4),(42,118,3.2,5.6))
def boil(k,amp=1.9):
    """every part of the core rises and sinks once in a loop, one after the other: a place takes the pixel that was carried there"""
    out={}; X=[x for x,_ in BODY]; Y=[y for _,y in BODY]
    lift=lambda x,y:sum(amp*(.5+.5*math.sin(math.pi*k/4-ph))*math.exp(-((x-cx)**2/(2*r*r)+(y-cy+3)**2/46)) for cx,cy,r,ph in PUFF)
    for y in range(min(Y)-3,max(Y)+1):
        for x in range(min(X)-2,max(X)+2):
            v=(x,y+round(lift(x,y)))
            if v in BODY: out[x,y]=BODY[v]
    return out
def foam(k):
    C=tail(k); B=boil(k)
    for (x,y) in list(B):
        for a,b in ((-1,0),(0,-1)):
            v=(x+a,y+b)
            if v not in B and v in C and (y+x)%4: C[v]=PAL[8]
    C.update(B); C={v:c for v,c in C.items() if v[0]>=2 and v[1]<=122}
    X=[x for x,_ in C]; Y=[y for _,y in C]; free=[(x,y) for x in range(min(X)-1,max(X)+2) for y in range(min(Y)-1,max(Y)+2) if (x,y) not in C]
    for g in comps(free,N4):                      # no pinholes
        if len(g)<=2:
            for v in g: C[v]=PAL[9]
    return C
# single drops: (x, y, vx, vy, g, the frame it is thrown in, how many frames it flies, big in the middle of its way)
SPRAY=((15.0,107.0,-1.45,-2.4,1.0,0,7,1),(19.0,104.0,-1.0,-3.0,1.05,3,7,1),(12.0,112.0,-1.3,-2.0,.95,5,6,0),(43.4,118.0,.75,-2.1,.80,2,5,0))
# with the boot that pushes off a drop or two jump: the near one leaves the water in frame 5, the far one in frame 1
BOOTS=((38.0,114.0,-.5,-3.3,1.1,4,5,1),(41.6,116.0,.5,-2.9,1.15,5,4,0),(44.4,114.6,-.35,-3.0,1.1,0,5,1),(40.0,113.0,-.7,-2.6,1.0,1,4,0))
def drops(k,which=SPRAY+BOOTS):
    D={}
    for x0,y0,vx,vy,g,k0,n,big in which:
        t=(k-k0)%8
        if t<1 or t>n: continue
        x,y=round(x0+vx*t),round(y0+vy*t+.5*g*t*t)
        if x<2: continue
        D[x,y]=H('f2fbfc')
        if big and 1<t<n: D[x+1,y]=H('cef7fd'); D[x,y+1]=H('93ccdf'); D[x+1,y+1]=H('4b88a7')
        else: D[x,y+1]=H('65a8c4')
    return D
if __name__=='__main__':
    import subprocess, water as wa
    for k in range(8):
        C={}; F,D=wa.fall(k,lambda y:0,y1=121,hem=True); sh=lambda S:{(x-10,y):c for (x,y),c in S.items()}; C.update(sh(D)); C.update(sh(F)); fo=foam(k); C.update(fo); C.update(wa.rim(C,fo)); pic({v:c for v,c in C.items() if 0<=v[0]<128}).save(f'out/fo{k+1}.png')
    subprocess.run(['python3','view.py','out/v1.png','9']+[f'out/fo{k}.png:0,84,54,126' for k in (1,2,3,4)]); subprocess.run(['python3','view.py','out/v2.png','9']+[f'out/fo{k}.png:0,84,54,126' for k in (5,6,7,8)])
