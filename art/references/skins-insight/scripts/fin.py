# fin.py: the last pass of every frame, as in the accepted walks (birdwalk.py): pinholes closed, one dark line round what has none of its own, no crumbs; and the check for lone tips
from walklib import *
def finish(C,bare=(),line='020306',hole=None):
    im=draw(C); p=im.load()
    free={(x,y) for y in range(128) for x in range(128) if not p[x,y][3]}; Q=[(0,0)]; seen={(0,0)}
    while Q:
        x,y=Q.pop()
        for a,b in N4:
            v=(x+a,y+b)
            if v in free and v not in seen: seen.add(v); Q.append(v)
    for v in free-seen:
        n=[p[v[0]+a,v[1]+b] for a,b in N4 if 0<=v[0]+a<128 and 0<=v[1]+b<128 and p[v[0]+a,v[1]+b][3]]
        if len(n)>=3: p[v]=min(n,key=lum)
    for v in [(x,y) for y in range(1,127) for x in range(1,127) if p[x,y][3] and lum(p[x,y])>30 and (x,y) not in bare]:
        for a,b in N4:
            u=(v[0]+a,v[1]+b)
            if not p[u][3]: p[u]=H(line)
    for y in range(1,127):
        for x in range(1,127):
            if p[x,y][3] and lum(p[x,y])<14 and sum(1 for a,b in N8 if p[x+a,y+b][3])<=1: p[x,y]=CL
    specks(im,8); return im
def flowx(S,f):
    """whole rows, every place takes the pixel carried there: f(x,y) -> dx; no holes, no new colours"""
    R={}; out={}
    for (x,y),c in S.items(): R.setdefault(y,{})[x]=c
    for y,r in R.items():
        for x in range(min(r)-8,max(r)+9):
            c=r.get(x-round(f(x,y)))
            if c: out[x,y]=c
    return out
swing=lambda k,l=0:.5+.5*math.cos(math.pi*(k-l)/2)
def under(S,n,d=(-1,0)):
    """the layer goes on for n pixels under its neighbour: the nearest pixel repeated"""
    out=dict(S)
    for i in range(1,n+1):
        for (x,y),c in S.items(): out.setdefault((x+d[0]*i,y+d[1]*i),c)
    return out
def scaled(src,s,need=.45,n=8,like=lambda c:1.0,sy=None):
    """a small part at another size: every place takes the colour that fills most of it"""
    sy=sy or s; X=[x for x,_ in src]; Y=[y for _,y in src]; out={}
    for y in range(int((max(Y)+1)*sy)+1):
        for x in range(int((max(X)+1)*s)+1):
            C={}
            for i in range(n):
                for j in range(n):
                    c=src.get((math.floor((x+(i+.5)/n)/s),math.floor((y+(j+.5)/n)/sy)))
                    if c: C[c]=C.get(c,0)+1
            if sum(C.values())>=need*n*n: out[x,y]=max(C,key=lambda c:C[c]*like(c))
    return out
def pinholes(C,T,skip=('hair','lock','wing','far-wing')):
    """one pixel of a lower part that looks out between three pixels of one part above it is a gap from the leaning rows: it takes the colour beside it"""
    n=0
    for v in list(C):
        near=[(v[0]+a,v[1]+b) for a,b in N4]; t={}
        for u in near:
            if u in T and T[u]!=T[v] and T[u] not in skip: t.setdefault(T[u],[]).append(u)
        for name,U in t.items():
            if len(U)>=3 and sum((v[0]+a,v[1]+b) in T and T[v[0]+a,v[1]+b]==T[v] for a,b in N8)<=2: C[v]=sorted((C[u] for u in U),key=lum)[len(U)//2]; T[v]=name; n+=1; break
    return n
def whole(S,least=5):
    """hair: no pixel or two that hang on by a corner only"""
    left=set(S); out=dict(S)
    while left:
        q=left.pop(); g=[q]
        for x,y in g:
            for a,b in N4:
                u=(x+a,y+b)
                if u in left: left.remove(u); g.append(u)
        if len(g)<least:
            for v in g: out.pop(v)
    return out
