# legs.py: PixelLab's legs of her walk in the trousers' own black. The pale points outside the dark line go, the line is one dark pixel everywhere, the boots keep PixelLab's shades in the first frame's colours;
# the standing foot is brought onto the road's pace (11.75 px a frame) by leaning the whole picture of the legs by at most two pixels from the hip to the sole, and the sole onto row 122
from arms import *
WALK='coded-1470168138'; SRC={5:'coded-682720998'}       # the sixth picture from another walk of the same order: clearer pleats, the same outline
BOOTS={1:[[(81.6,114),(89,114),(92.4,117),(97.6,118),(97.6,122),(90,123.6),(81.6,123.6)],[(37,106),(43,105),(45,109),(44.4,112),(43,115),(44.4,120.6),(40,120.6),(36,114),(34.6,109)]],
 2:[[(69,116),(77,116),(82,119.6),(85.6,120.6),(85.6,124.6),(69,124.6)],[(45,106.4),(51,105.6),(55,109.6),(55,110.8),(53.4,112),(53.4,119.6),(50,119.6),(46,113),(44.6,108)]],
 3:[[(57,115.4),(66,115.4),(66,117),(69,119),(72.6,120.6),(72.6,124.6),(57,124.6)]],
 4:[[(46,112),(53,113.4),(54,116),(59.4,120),(59.4,124.6),(51,124.6),(44,120),(44,114)],[(74.6,110.4),(82,110.4),(83,114),(87,119),(87,122),(83,122),(73,117),(73,113)]],
 5:[[(80,114),(88.4,114),(95,119),(95,123.6),(80,123)],[(36,106),(42,105),(45,109.6),(44.4,112),(43.4,114),(43.4,120.6),(39,120.6),(36,111)]],
 6:[[(66.6,113.6),(75.4,113.6),(76.4,117),(81.4,119),(81.4,122.9),(66.6,122.9)],[(47,105.8),(53,105.6),(55.6,109),(55,112.6),(54.9,119.9),(50,119.9),(46.6,110)]],
 7:[[(61,106.6),(64,105.6),(68,108),(71.4,112),(71.4,122),(69,123.6),(56,123.6),(56,117),(58.4,113),(58.4,110)]],
 8:[[(47,112.6),(53,114.4),(54.6,116),(59.4,120),(59.4,123.6),(50,123.6),(45,119.4),(45,115)],[(75,110.6),(82,111),(82.4,114),(86.4,119),(86.4,122.4),(82,122.4),(73,117.4),(73,113)]]}
LEAN=(0,0,1,2,0,1,0,0)          # at the sole, whole pixels
SOLE=(122,123,123,123,122,121,121,122)   # the row of the sole's dark line in PixelLab's picture
BOOT=[(10,'030304'),(21,'121215'),(29,'1b1a1c'),(999,'212123')]
# the front edge of the trousers where the far arm is beside it
FRONT={k:{y:81 for y in range(58,72)} for k in (0,1,6,7)}; FRONT[2]={y:80 for y in range(58,68)}
FRONT[6]={**{y:80 for y in range(58,70)},70:81,71:81,72:81,73:82,74:82,75:82,76:83,77:83,78:84,79:84,80:84}; FRONT[7]={**{y:81 for y in range(58,70)},70:82,71:82,72:84,73:84,74:85,75:85,76:86,77:86,78:88,79:89}
def shade(c,T):
    l=lum(c)
    for t,h in T:
        if l<t: return HX(h)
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
def raw(k):
    n=k+1; p=frame(SRC.get(k,WALK),n).load(); top=66+RISE[k]; arm=set()
    for y in range(36,88):
        for x in range(44,84 if k in (3,4,5) else 78):
            c=p[x,y]
            if c[3] and (H6(c) in SK and lum(c)>45 or bone(c)) and not (x>77 and y<70): arm.add((x,y))
    arm=set().union(*[g for g in comps(arm) if len(g)>14] or [set()])      # the near arm itself, not the pale points of the halo
    wide=arm|{(x+a,y+b) for x,y in arm for a,b in N8}; S={}
    for y in range(top,SOLE[k]+1):
        for x in range(128):
            c=p[x,y]
            if not c[3] or (x,y) in wide or H6(c) in SK and lum(c)>45 and y<88 or k in FRONT and x>FRONT[k].get(y,200): continue
            S[x,y]=c
    for (x,y),c in list(S.items()):               # bone-coloured points of the halo
        if y>=80 and bone(c): S.pop((x,y))
    return S,wide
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
def smooth(S,y0=72,y1=104,n=5):
    """front and back edge of the cloth: no bump and no dent lower than n rows"""
    Y=[y for y in range(y0-3,y1+4) if any(yy==y for _,yy in S)]; L={y:min(x for x,yy in S if yy==y) for y in Y}; R={y:max(x for x,yy in S if yy==y) for y in Y}
    def opened(D,up):
        a,b=(min,max) if up else (max,min); e={y:a(D[q] for q in range(y,y+n) if q in D) for y in D}; return {y:b(e[q] for q in range(y-n+1,y+1) if q in e) for y in D}
    R2=opened(opened(R,True),False); L2=opened(opened(L,False),True); av=lambda D,y:round(sum(D.get(q,D[y]) for q in range(y-2,y+3))/5); R2={y:av(R2,y) if y0+2<=y<=y1-4 else R2[y] for y in R2}      # and no corner on the front edge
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
    for y in range(66+RISE[k],90):                # where PixelLab's near arm hung in front, the pleats below are led up
        X=[x for x,yy in o if yy==y]
        if not X: continue
        for x in range(min(X),max(X)+1):
            if (x,y) not in o:
                d=next((d for d in range(1,24) if (x,y+d) in o and (x,y+d) not in wide),None)
                if d: o[x,y]=o[x,y+d]
    o={v:c for v,c in o.items() if v[1]>=68+RISE[k]}; o=even(o)
    for v in [v for v in o if any((v[0]+a,v[1]+b) not in o for a,b in N4)]: o[v]=LINE
    dy=122-SOLE[k]; out={}                        # one row of the cloth more or less, the sole on row 122
    for (x,y),c in o.items():
        if dy<0 and y==92: continue
        out[x,y+(dy if y>92 else 0)]=c
        if dy>0 and y==92: out[x,93]=c
    f=lambda y:round(LEAN[k]*max(0,min(1,(y-76)/40))); o=smooth(even({(x+f(y),y):c for (x,y),c in out.items()},rounds=1))
    for v in [v for v in o if any((v[0]+a,v[1]+b) not in o for a,b in N4)]: o[v]=LINE
    for v in [v for v in o if v[1]>104]:          # no lone light speck on the boots and on the hem
        N=[lum(o[v[0]+a,v[1]+b]) for a,b in N8 if (v[0]+a,v[1]+b) in o]
        if lum(o[v])>30 and N and sum(n>lum(o[v])-9 for n in N)<=1: o[v]=HX('1b1a1c' if sorted(N)[len(N)//2]>12 else '121215')
    return o
