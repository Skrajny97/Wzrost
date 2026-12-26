# glass_w_low.py <body.png>: blades and gown of the glass queen built at the rider's own size: six blades from the shoulder over the croup, the gown's upper tier over the thigh (its bronze rim runs along the underside of the thigh), below it panes and violet folds down the flank
from headlib import *
import blades96 as BL
QUEEN=((31.8,47.5),(52,43.4,34.8,26.4,18.4,11,4.4),(35.6,39,41.2,42.4,42,40))
OUT=[(35.4,61.6),(48.6,61.6),(52.6,63),(55.6,65.6),(56.4,69),(55.6,73),(53.6,76.6),(50.8,81),(48.2,85.4),(45.8,90.6),(26.6,90.6),(26.9,84),(28.2,78),(30.6,70.6),(33.2,64)]
RIM=[(30.4,73.8),(35,75.8),(41,76.2),(47,75.2),(52,73.2),(55.8,70.6)]
FRONT=[(48.6,61.8),(52.4,63.2),(55.2,65.8),(56,69),(55.2,73),(53.2,76.8),(50.4,81.2),(47.8,85.6),(45.4,90.6)]
def line(P):
    """an unbroken line one pixel wide, corners touching"""
    L=[]
    for (x0,y0),(x1,y1) in zip(P,P[1:]):
        n=int(max(abs(x1-x0),abs(y1-y0))*6)+2
        for i in range(n+1):
            v=(math.floor(x0+(x1-x0)*i/n),math.floor(y0+(y1-y0)*i/n))
            if not L or L[-1]!=v: L.append(v)
    i=1
    while i<len(L)-1:
        if max(abs(L[i-1][0]-L[i+1][0]),abs(L[i-1][1]-L[i+1][1]))<=1: L.pop(i)
        else: i+=1
    return L
import glass_w as GW
VI=lambda c:c[2]>c[0]*.86 and lum(c)>16 or c[:3] in ((40,8,50),(50,13,60),(65,19,44))
def shift(S_,f): return {(x+round(f(y)),y):c for (x,y),c in S_.items()}
def gown():
    """the walk's own panes: the upper tier stretched along the thigh, the lower panes slanting back with the fall of the cloth, the violet folds spreading behind and below them"""
    O=GW.P['over']; like=lambda c:1.7 if c[:3] in ((182,134,86),(159,114,85)) else 1.25 if lum(c)>150 else 1.12 if lum(c)<14 else 1.0
    def rim(x): return 82-max(0,(x-55))**1.35*.30                          # the lower rim of the upper tier in the walk
    up={v:c for v,c in O.items() if v[1]<=rim(v[0])+1.2}; low={v:c for v,c in O.items() if v not in up}
    vio={v:c for v,c in low.items() if v[1]>=96 and v[0]<56 and (VI(c) or v[1]>104 and v[0]<50)}; pane={v:c for v,c in low.items() if v not in vio and v[1]<=113}
    G={}; T={}
    def put(S_,t):
        for v,c in S_.items():
            if 0<=v[0]<96 and 0<=v[1]<104: G[v]=c; T[v]=t
    slope=lambda S_,g: {(x,y+round(g(x))):c for (x,y),c in S_.items()}
    # behind the panes the violet folds of the under-skirt fall from the hip and spread towards the tail
    F=GW.B.under(0); back=scaled({v:c for v,c in F.items() if v[1]>=84},.70,(80,84),(47.5,73.0),sy=.56,like=lambda c:1.25 if lum(c)<34 else 1.0,need=.4)
    put(shift(back,lambda y:-(y-73)*.30),'folds')
    hip=poly96([(33.4,62),(41,62),(41,80),(33,84),(28.6,82),(29.6,76),(31.4,69)])
    for x,y in hip: put({(x,y):H('4c0e0a' if x<31+(82-y)*.12 else '601832' if (x+y//3)%5 else '370107')},'hip')
    put(shift(scaled(pane,.98,(70,72),(55.4,67.4),sy=.60,like=like,need=.4),lambda y:-(y-70)*.16),'panes')
    put(slope(scaled(up,1.26,(71,66),(56.2,61.8),sy=.80,like=like,need=.4),lambda x:max(0,x-45)*.22),'tier')
    for x in {x for x,y in G if T[x,y]=='tier'}:     # the shadow under the rim
        y=max(y for xx,y in G if xx==x and T[xx,y]=='tier')
        for d,h in ((1,'200405'),(2,None)):
            if (x,y+d) in G and h: G[x,y+d]=H(h)
    X=[x for x,y in G if T[x,y]=='folds' and y>=88]; x0,x1=min(X),max(X); w=(x1-x0+1)/4         # a hem of round folds
    for v in [v for v in G if T[v]=='folds']:
        u=(v[0]-x0+.5)/w; t=(u-int(max(0,min(3,u)))-.5)*2
        if v[1]>91.6-2.4*min(1,abs(t))**2.2-(1.2 if u<.6 else 0): G.pop(v); T.pop(v)
    for v in list(G):
        for a,b in N4:
            u=(v[0]+a,v[1]+b)
            if u not in G and v[1]>62: G[u]=H('0f0208'); T[u]='line'
    return G,T
def lay(im,face=None):
    """cloak and gown of the resize go, the new ones come under everything that stands before them"""
    p=im.load(); BODY=poly96([(35.6,30),(60,30),(60,61),(49,61),(48.6,62.4),(34.6,62.4),(35,57)])|poly96([(56.4,64),(70,64),(70,97),(47,97),(51,84),(54.6,76),(56.4,71)]); hair=lambda c:c[2]>=c[0] and c[2]-c[0]<70 and c[1]>c[0]-4 and lum(c)<140 and c[1]>c[2]*.52
    M=set()
    C=BL.paint(*QUEEN); G,T=gown()
    for y in range(44,98):
        for x in range(0,60):
            v=(x,y)
            if not p[v][3] or v in BODY: continue
            if y<62 and hair(p[v]) and x<36 and not (C.get(v) and y>56): continue
            p[v]=CL
    for S_ in (C,):
        for v,c in S_.items():
            if 0<=v[0]<96 and 0<=v[1]<104 and not p[v][3]: p[v]=c; M.add(v)
    for y in range(48,64):                          # between cloak and back the dark inside of the cloak
        for x in range(30,40):
            if not p[x,y][3] and any(p[a,y][3] for a in range(x+1,min(x+8,60))): p[x,y]=H('030d2c'); M.add((x,y))
    for v,c in G.items():
        if 0<=v[0]<96 and 0<=v[1]<104 and v not in BODY: p[v]=c; M.add(v)
    return im,M
if __name__=='__main__':
    im,M=lay(hard(sys.argv[1])); p=im.load(); fr={v for v in grow(M,1) if 0<=v[0]<96 and 0<=v[1]<104 and not p[v][3] and v[1]>58}; store(im,M|fr,'epic-gw-low','mk.png'); print(len(M|fr),grid(['epic-gw-low.png','mk.png',sys.argv[1]],(0,8,70,98),10,'v1.png',3))
    from ride_finish import horse
    h=horse(im); g=Image.new('RGBA',h.size,(40,48,34,255)); g.alpha_composite(h); g.convert('RGB').resize((h.width*8,h.height*8),0).save('v2.png')
