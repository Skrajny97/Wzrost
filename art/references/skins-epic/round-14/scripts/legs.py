# legs.py: PixelLab's legs in the trousers' own black. The pale points outside the dark line go, the line is one dark pixel everywhere, the boots keep PixelLab's shades in the first frame's colours;
# the standing foot is brought onto the road's pace (11.75 px a frame) by leaning the whole picture of the legs by one or two pixels from the hip to the sole, and the sole onto row 122
from dark import *
from parts import poly,K,CL,N4,N8
import arms as A
WALK='walk-coded-2-1277050251'; LINE=HX('030304'); RISE=(0,-1,-2,-1)*2
BOOTS={1:[[(80,114),(88,114),(91,116),(98.4,116),(98.4,121),(94,122),(90,123.6),(80,123.6)],[(36,105),(41,105),(44.6,109),(44.6,111.5),(43,113),(44.6,121.6),(41,121.6),(36,117.6),(33.6,108)]],
 2:[[(66,116),(77,116),(84.6,120),(84.6,124.6),(66,124.6)],[(44,104.6),(50,104.6),(54.4,110),(54.4,120.6),(50,120.6),(44,110)]],
 3:[[(55.6,115),(66,115),(66,117.6),(72,121),(72,124.6),(55,124.6)]],
 4:[[(73,111.6),(82,111.6),(88.4,118),(88.4,122.6),(82,122.6),(72,118.6)],[(43,112),(50,112),(52.4,114.6),(52.4,118),(56.6,120),(56.6,124.6),(46,124.6),(42,119.6)]],
 5:[[(79,115),(88,115),(96.4,119),(96.4,122.6),(79,122.6)],[(35,104),(41,104),(45.6,110),(45.6,112),(42.6,116),(42.6,121.6),(39,121.6),(35,114)]],
 6:[[(64,115),(76,115),(81.6,119),(81.6,122.6),(64,122.6)],[(45,105),(50,104),(55,110),(55,115),(54.4,120.6),(51,120.6),(45,109.6)]],
 7:[[(61,110),(67,110),(72.4,112),(74.4,116),(74.4,120.6),(70.6,120.6),(70.6,123.6),(54,123.6),(54,115),(60,114),(62,112)]],
 8:[[(44,111),(47,112),(53,115),(53.4,118),(57.6,120),(57.6,123.6),(42,123.6),(42,116)],[(73,112),(83,112),(89.6,118),(89.6,121.6),(82,121.6),(73,119.6)]]}
LEAN=(-1,0,0,2,-1,2,1,1)        # at the sole, whole pixels
SOLE=(122,123,123,123,121,121,121,121)   # the row of the sole's dark line in PixelLab's picture
BOOT=[(10,'030304'),(21,'121215'),(29,'1b1a1c'),(39,'212123'),(999,'2c2927')]
def shade(c,T):
    l=lum(c)
    for t,h in T:
        if l<t: return HX(h)
# the front edge of the trousers where PixelLab's far hand hangs beside it (frames 3 and 7): what lies beyond belongs to the hand
FRONT={2:{62:79,63:79,64:79,65:79,66:80,67:80,68:81,69:81,70:82,71:82,72:82,73:83,74:83,75:83,76:84,77:85,78:85,79:85},6:{62:79,63:79,64:79,65:79,66:79,67:79,68:80,69:80,70:80,71:81,72:81,73:81,74:81,75:82,76:82,77:82,78:83,79:83}}
for k_ in (0,1,7): FRONT[k_]={y:80 for y in range(58,68)}
def raw(k):
    n=k+1; p=frame(WALK,n).load(); top=66+RISE[k]; arm=set()
    for y in range(28,84):
        for x in range(30,78):
            c=p[x,y]
            if c[3] and (H6(c) in A.SK and lum(c)>45 or A.bone(c)): arm.add((x,y))
    wide=arm|{(x+a,y+b) for x,y in arm for a,b in N8}; S={}
    for y in range(top,SOLE[k]+1):
        for x in range(128):
            c=p[x,y]
            if not c[3] or (x,y) in wide or H6(c) in A.SK and lum(c)>45 and y<84 or k in FRONT and x>FRONT[k].get(y,200): continue
            S[x,y]=c
    for (x,y),c in list(S.items()):               # bone-coloured points of the halo
        if y>=84 and A.bone(c): S.pop((x,y))
    return S,wide
def comps(V,N=N8):
    V=set(V); C=[]
    while V:
        q=V.pop(); g={q}; Q=[q]
        while Q:
            x,y=Q.pop()
            for a,b in N:
                u=(x+a,y+b)
                if u in V: V.remove(u); g.add(u); Q.append(u)
        C.append(g)
    return sorted(C,key=len,reverse=True)
def even(S,line=LINE,rounds=3):
    """the edge of a drawing without spurs and notches of one pixel"""
    for _ in range(rounds):
        cut=[]; add=[]
        for (x,y) in S:
            l,r,u,d=((x-1,y) in S,(x+1,y) in S,(x,y-1) in S,(x,y+1) in S)
            if l+r+u+d<=1 or (not u and not d and l!=r) or (not l and not r and u!=d): cut.append((x,y))
        for v in cut: S.pop(v)
        for (x,y) in {(x+a,y+b) for x,y in S for a,b in N4}-set(S):
            l,r,u,d=((x-1,y) in S,(x+1,y) in S,(x,y-1) in S,(x,y+1) in S)
            if (u and d and l!=r) or (l and r and u!=d) or l+r+u+d==4: add.append((x,y))
        for v in add: S[v]=line
        if not cut and not add: break
    return S
def smooth(S,y0=70,y1=104):
    """front and back edge of the cloth: no bump and no dent lower than three rows"""
    Y=[y for y in range(y0-3,y1+4) if any(yy==y for _,yy in S)]; L={y:min(x for x,yy in S if yy==y) for y in Y}; R={y:max(x for x,yy in S if yy==y) for y in Y}
    def opened(D,up):                            # up: a bump is a larger number
        a,b=(min,max) if up else (max,min); g=lambda f,D_:{y:f(D_[q] for q in (y-1,y,y+1) if q in D_) for y in D_}
        e={y:a(D[q] for q in (y,y+1,y+2) if q in D) for y in D}; return {y:b(e[q] for q in (y-2,y-1,y) if q in e) for y in D}
    R1=opened(R,True); R2=opened(R1,False); L1=opened(L,False); L2=opened(L1,True)
    for y in Y:
        if not y0<=y<=y1: continue
        for x in [x for x,yy in S if yy==y and (x>R2[y] or x<L2[y])]: S.pop((x,y))
        for x in list(range(R[y]+1,R2[y]+1))+list(range(L2[y],L[y])): S.setdefault((x,y),LINE)
    return S
def legs(k):
    S,wide=raw(k); S={v:S[v] for v in comps(S)[0]}
    for _ in range(2):                            # the halo: pale points outside the dark line
        for v in [v for v in S if lum(S[v])>40 and any((v[0]+a,v[1]+b) not in S and (v[0]+a,v[1]+b) not in wide for a,b in N4) and any(lum(S.get((v[0]+a,v[1]+b),(99,)*4))<14 for a,b in N4)]: S.pop(v)
    bt=set().union(*[poly(P) for P in BOOTS[k+1]]); o={v:shade(c,BOOT) if v in bt else cloth(c) for v,c in S.items()}
    for y in range(66+RISE[k],88):                # where PixelLab's near arm hung in front, the pleats below are led up
        X=[x for x,yy in o if yy==y]
        if not X: continue
        for x in range(min(X),max(X)+1):
            if (x,y) not in o:
                d=next((d for d in range(1,24) if (x,y+d) in o and (x,y+d) not in wide),None)
                if d: o[x,y]=o[x,y+d]
    o={v:c for v,c in o.items() if v[1]>=67+RISE[k]}; o=even(o)
    for v in [v for v in o if any((v[0]+a,v[1]+b) not in o for a,b in N4)]: o[v]=LINE
    dy=122-SOLE[k]; out={}                        # one row of the cloth more or less, the sole on row 122
    for (x,y),c in o.items():
        if dy<0 and y==90: continue
        out[x,y+(dy if y>90 else 0)]=c
        if dy>0 and y==90: out[x,91]=c
    f=lambda y:round(LEAN[k]*max(0,min(1,(y-74)/42))); o=smooth(even({(x+f(y),y):c for (x,y),c in out.items()},rounds=1))
    for v in [v for v in o if any((v[0]+a,v[1]+b) not in o for a,b in N4)]: o[v]=LINE
    for v in [v for v in o if v[1]>104]:          # no lone light speck on the boots and on the hem
        N=[lum(o[v[0]+a,v[1]+b]) for a,b in N8 if (v[0]+a,v[1]+b) in o]
        if lum(o[v])>30 and N and sum(n>lum(o[v])-9 for n in N)<=1: o[v]=HX('1b1a1c' if sorted(N)[len(N)//2]>12 else '121215')
    return o
