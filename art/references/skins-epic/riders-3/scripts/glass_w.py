# glass_w.py: Żywy Witraż, her, seated from the parts of her new walk (../reszta-bw/glasswwalk.py). The gown lies over her thigh and falls down the horse's flank with its panes and the violet folds
from sitlib import *
B=module(S+'reszta-bw/glasswwalk.py','glasswwalk'); wd=os.getcwd(); os.chdir(S+'reszta-bw')
A=B.ARM; P=B.P; poly=B.poly; mv=B.move; BLADE={n:B.blade(n,2) for n in B.ORDER}; HAIR=B.hair(0); LEG=B.near_leg(1); FIN=B.finish; os.chdir(wd)
U=4; GWS=S+'ride6/'; ROOT=(51,49); AT=(50.6,49+U); FX,FY=.95,.80; HX,HY=.90,.98; HR=(62,30)
def at(T,y):
    if y<=T[0][0]: return T[0][1]
    for (a,p),(b,q) in zip(T,T[1:]):
        if y<=b: return p+(q-p)*(y-a)/(b-a)
    return T[-1][1]
# the near side of the gown on the horse (canvas): back edge, golden front edge
REAR=[(68,56),(74,53),(82,49.6),(92,46.4),(100,44.6),(107,44)]
EDGE=[(68,75),(72,79),(76,82),(83,82.4),(88,79.6),(94,75.4),(100,71.4),(107,67)]
TOP=[(56,71.6),(62,70.6),(70,70.6),(76,71.8),(81,74.4),(85,78.6)]; LOW=[(52,88),(60,89.4),(70,88.6),(78,87),(82,85)]
BOT=107
FD=(0,2)
def gown():
    """her over-gown (panes above, violet folds below) laid from the walk's own drawing between the two edges on the horse: from the thigh it hangs straight down"""
    O=P['over']; rows={}
    for x,y in O: rows.setdefault(y,[]).append(x)
    lo,hi=min(rows),max(rows); out={}
    for y in range(68,BOT+1):
        t=(y-68)/(BOT-68); ys=round(lo+1+t*(hi-6-lo)); r=rows.get(ys)
        if not r: continue
        a,b=min(r),max(r); r1,e1=at(REAR,y+.5),at(EDGE,y+.5)
        for x in range(math.floor(r1),math.ceil(e1)+1):
            u=(x+.5-r1)/(e1-r1)
            if 0<=u<1:
                c=O.get((int(a+u*(b-a+1)),ys))
                if c: out[x,y]=c
    return out
def shaded(G):
    """the cloth lies on the thigh: lighter panes on its upper side, a soft shadow under it, and a hem in five round folds"""
    out={}
    for (x,y),c in G.items():
        c_=x+.5; t=(y+.5-at2(TOP,c_))/(at2(LOW,c_)-at2(TOP,c_)); f=1.0
        if 53<c_:
            if 0<=t<.34: f=1.16
            elif .72<t<=1.0: f=.80
            elif 1.0<t<1.22: f=.70
        out[x,y]=(min(255,int(c[0]*f)),min(255,int(c[1]*f)),min(255,int(c[2]*f)),255) if lum(c)>14 else c
    X=[x for x,y in out if y>=BOT-1]; x0,x1=min(X),max(X); w=(x1-x0+1)/5
    for x,y in list(out):
        u=(x-x0+.5)/w; t=(u-int(max(0,min(4,u)))-.5)*2; edge=BOT-1.6*max(0,(x-x0)/(x1-x0))-2.6*min(1,abs(t))**2.4
        if y>edge: out.pop((x,y))
    return out
def at2(T,x):
    if x<=T[0][0]: return T[0][1]
    for (a,p),(b,q) in zip(T,T[1:]):
        if x<=b: return p+(q-p)*(x-a)/(b-a)
    return T[-1][1]
def borrowed():
    """knee and lower thigh in ruby panes as PixelLab drew them for the king, the small bare fist as it drew it for the bird woman: the same light, the same place"""
    q=Image.open(GWS+'gm-sit-1.png').convert('RGBA').load(); m=Image.open(GWS+'epic-sit-gm2-mask.png').load(); K_={(x,y):q[x,y][:3]+(255,) for y in range(73,96) for x in range(76,96) if m[x,y] and q[x,y][3]>=128}
    q=Image.open(GWS+'bw-sit-2.png').convert('RGBA').load(); m=Image.open(GWS+'epic-sit-bw-mask.png').load(); F_={(x,y):q[x,y][:3]+(255,) for y in range(56,72) for x in range(78,96) if m[x,y] and q[x,y][3]>=128}
    return K_,F_
def compose(up=13,fore=86,sit=None,mask='epic-sit-gw-mask.png'):
    C={}; tag={}
    def lay(n,S_):
        for v,c in S_.items():
            if 0<=v[0]<128 and 0<=v[1]<128: C[v]=c; tag[v]=n
    lay('lining',scaled(mv(B.CLOAKIN,0,0),FX,ROOT,AT,sy=FY))
    for n in B.ORDER: lay(n,scaled(BLADE[n],FX,ROOT,AT,sy=FY,like=lambda c:1.3 if lum(c)>165 else 1.1 if lum(c)<10 else 1))
    lay('leg',thigh(poly([(60,75),(70,73),(79,73.6),(85,76),(88,80),(88,88),(83,90.4),(66,90.4)]),('d42a3f','b01c34','8a1530','5c0f2a','36091f')))
    lay('shin',{(x+14,y-11):c for (x,y),c in LEG.items() if y>=100})
    knee,hand=borrowed(); lay('leg',{v:c for v,c in knee.items() if v not in {u for u,t in tag.items() if t=='shin' and u[1]>=94}}); lay('gown',shaded(gown()))
    lay('torso',mv(P['trunk'],0,U)); lay('torso',mv(P['breast'],0,U)); h=scaled(HAIR,HX,HR,(HR[0],HR[1]+U),sy=HY); lay('hair',h); lay('neck',mv(P['neck'],0,U))
    arm=raised(A,(B.SH[0]+1,B.SH[1]+U),up,fore); w=78; ya=sorted(y for x,y in arm if x==76); lay('arm',{v:c for v,c in arm.items() if v[0]<w}); lay('arm',{(x-FD[0],y+FD[1]):c for (x,y),c in hand.items()})
    lay('paul',mv(P['paul'],1,U)); lay('crown',mv(P['crown'],0,U+1)); lay('head',mv(P['head'],0,U))
    im=FIN(dict(C),{v for v,t in tag.items() if t=='hair'}|{v for v,t in tag.items() if t=='crown'}|{v for v,t in tag.items() if t=='paul' and lum(C[v])<44},'0a0306'); return im,tag
if __name__=='__main__': im,tag=compose(sit=sys.argv[1] if len(sys.argv)>1 else None); im.save('g-gw.png'); look(im,'v1.png').save('soft-gw.png')
