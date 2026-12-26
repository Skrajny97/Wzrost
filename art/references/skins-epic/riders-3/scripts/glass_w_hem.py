# glass_w_hem.py: the violet under-skirt of the glass queen on the horse, in the walk's own way: clear folds between single dark valley lines, a light and a dark side each, one continuous hem; the bronze tip of the panes lies on top. And the ruby of her walk's boots for knee, shin and boot
from headlib import *
VAL=[((30.2,80),(25.4,88.6)),((33.6,81.5),(30.6,91.4)),((38.2,82),(35.8,92.6)),((43.6,82),(41.6,92.4)),((48.8,80),(46.2,91.0)),((53.0,77.6),(50.4,88.4))]      # valley lines, top and bottom: they follow the flank
HEM=[(24.8,88.0),(28,90.4),(32,91.9),(36.5,92.6),(41,92.4),(45.5,91.3),(49,89.4),(51.6,87.4)]
def at(T,x):
    if x<=T[0][0]: return T[0][1]
    for (a,p),(b,q) in zip(T,T[1:]):
        if x<=b: return p+(q-p)*(x-a)/(b-a)
    return T[-1][1]
def vx(k,y): (x0,y0),(x1,y1)=VAL[k]; return x0+(x1-x0)*(y-y0)/(y1-y0)
def skirt(p,low):
    warm=lambda c:c[0]>c[2]+26 and c[0]>c[1]+4; blue=lambda c:c[2]>c[0]+24 and c[1]>=c[0]-2 or c[2]>c[0]+14 and lum(c)<30 and c[2]>c[1]+12 and c[0]<14
    box=[(x,y) for y in range(80,97) for x in range(22,53)]
    for v in box:                                  # the torn hem goes; panes, bronze edge and blades stay
        c=p[v]
        if not c[3] or warm(c) or blue(c): continue
        near=[p[v[0]+a,v[1]+b] for a,b in N8]
        if lum(c)<24 and any(blue(n) and n[3] and lum(n)>24 for n in near) and not any(warm(n) and n[3] for n in near) and v[0]<28: continue
        if v[1]<83 and lum(c)<24 and any(warm(n) and n[3] for n in near): continue
        if sum(p[v[0]+a,v[1]+b][3]>0 and warm(p[v[0]+a,v[1]+b]) for a,b in N8)>=5: continue          # lead and light inside the panes
        p[v]=CL
    for v in box:                                  # loose warm crumbs below the tip
        c=p[v]
        if c[3] and warm(c) and v[1]>84 and sum(p[v[0]+a,v[1]+b][3]>0 and warm(p[v[0]+a,v[1]+b]) for a,b in N8)<3: p[v]=CL
    S={}
    for y in range(80,95):
        for x in range(22,54):
            cx,cy=x+.5,y+.5; k=next((k for k in range(len(VAL)-1) if vx(k,cy)<=cx<vx(k+1,cy)),None)
            if k is None or cy>at(HEM,cx): continue
            u=(cx-vx(k,cy))/(vx(k+1,cy)-vx(k,cy)); t=min(1,max(0,(cy-81)/6))
            c='2a0c33' if math.floor(vx(k,cy))==x and k else '471b4d' if u<.26 else '823ba8' if .36<=u<.62 and t>.35 else '692e83' if u<.78 else '471b4d'
            if t<.3: c={'823ba8':'592263','692e83':'471b4d','471b4d':'320f34'}.get(c,c)
            S[x,y]=H(c)
    for v,c in S.items():
        x,y=v; c0=p[v]
        if c0[3] and (warm(c0) or (blue(c0) and x<26)): continue
        if c0[3] and lum(c0)<24 and any(p[x+a,y+b][3] and warm(p[x+a,y+b]) for a,b in N4): continue
        p[v]=c
    for v in list(S):                              # one continuous dark hem and outer edge
        x,y=v
        for a,b in ((0,1),(-1,0),(1,0)):
            u=(x+a,y+b)
            if u not in S and not p[u][3]: p[u]=H('14051a')
    for (x,y) in box:                              # one dark line round the bronze tip where it lies on the folds
        c=p[x,y]
        if c[3] and warm(c):
            for a,b in ((0,1),(1,0)):
                u=(x+a,y+b)
                if u in S and p[u][3] and not warm(p[u]): p[u]=H('160a1c')
def ruby(p,X=(50,68),Y=(63,95)):
    """knee, shin and boot in the ruby of the walk: nearly wine-red, one light stripe"""
    for y in range(*Y):
        reds=[x for x in range(*X) if p[x,y][3] and p[x,y][0]>p[x,y][1]+18 and p[x,y][0]>p[x,y][2]*1.25 and not (p[x,y][1]>p[x,y][2]+8 and lum(p[x,y])>56)]
        if not reds: continue
        old={x:p[x,y] for x in reds}; top=max(lum(c) for c in old.values()); hi=[x for x in reds if lum(old[x])>top-6 and lum(old[x])>58]
        for x in reds:
            l=lum(old[x]); p[x,y]=H('96142d' if l>76 else '82162c' if l>58 else '691120' if l>42 else '450610' if l>18 else '0f0101')
        for x in range(*X):                        # the violet and pink points of the resize at the knee
            c=p[x,y]
            if c[3] and x not in reds and c[2]>c[1]+24 and lum(c)>30: p[x,y]=H('450610')
    red=lambda c:c[3] and c[0]>c[1]+18 and c[0]>c[2]*1.25
    for y in range(76,89):                         # the one light stripe down the shin, a darker front and back beside it
        for x,h in ((53,'450610'),(54,'691120'),(55,'82162c'),(56,'96142d'),(57,'b1172f'),(58,'691120')):
            if red(p[x,y]) and not (p[x,y][1]>p[x,y][2]+8 and lum(p[x,y])>56): p[x,y]=H(h)
    for x in range(56,65):
        for y in range(89,92):
            if red(p[x,y]): p[x,y]=H('b1172f' if y==90 and 59<=x<=62 else '82162c' if x>57 else '691120')
    for y in range(66,77):                         # the knee: ruby glass with one glint, the bronze rim of the walk instead of pink points
        for x in range(54,62):
            c=p[x,y]
            if c[3] and c[1]>60 and c[0]>c[2]+20: p[x,y]=H('9c7050' if lum(c)<150 else 'b68656')
    for v,h in (((58,71),'d52935'),((57,71),'b1172f'),((58,72),'b1172f'),((57,72),'96142d')):
        if p[v][3]: p[v]=H(h)
