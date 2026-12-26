# wave.py: the hair in one slow wave from the root to the tips: every column of the one drawing rises and falls, the farther from the head the more and the later; the drawing itself never changes
import math
from mend_lib import poly,load
from hint2 import lum
HAIR={'A':dict(f='fin-A.png',P=[(8,18),(57,18),(60,25.6),(66,26.4),(65,34),(62,37.4),(56,37),(50,37.6),(45,40),(41,44),(40,49),(30,51),(8,51)],root=60,length=46,amp=2.6),
      'B':dict(f='fin-B.png',P=[(4,16),(62,16),(65,26.6),(71,27.4),(70,35),(67,38.4),(61,38),(55,39),(49,42),(45,47),(43,52),(28,54),(4,54)],root=65,length=60,amp=3.2)}
def hair(d):
    C=HAIR[d]; p=load(C['f']).load(); return {v:p[v] for v in poly(C['P']) if p[v][3] and not (p[v][0]>p[v][2]+14) and lum(p[v])>=40}      # the collar's own outline does not travel with the hair
def rise(d,x,k,n=8,y=32):
    C=HAIR[d]; u=max(0,min(1.05,(C['root']-x)/C['length'])); return C['amp']*u**1.25*math.sin(2*math.pi*k/n-u*3.3+.6-(y-32)*.075)
N4=((1,0),(-1,0),(0,1),(0,-1)); N8=[(a,b) for a in (-1,0,1) for b in (-1,0,1) if a or b]
def tidy(out):
    """Where the wave steps by a pixel the edge of a strand must not grow a spike, a notch or a loose point."""
    for _ in range(3):
        n=len(out); cut=[]
        for (x,y) in out:                         # a spike: one pixel standing alone on an even edge
            for s in (1,-1):
                if (x,y+s) in out and (x-1,y) not in out and (x+1,y) not in out and (x,y-s) not in out and (x-1,y+s) in out and (x+1,y+s) in out: cut.append((x,y)); break
        for v in cut: out.pop(v)
        add={}
        for (x,y) in {(x+a,y+b) for x,y in out for a,b in N4}-set(out):   # a notch: an empty place with hair on both sides and behind it
            if (x-1,y) in out and (x+1,y) in out and ((x,y+1) in out)!=((x,y-1) in out) or sum((x+a,y+b) in out for a,b in N4)>=3:
                c=[out[v] for v in ((x-1,y),(x+1,y),(x,y+1),(x,y-1)) if v in out]; add[x,y]=sorted(c,key=lum)[(len(c)-1)//2]
        out.update(add)
        if not cut and not add: break
    left=set(out); G=[]
    while left:
        q=left.pop(); g={q}; Q=[q]
        while Q:
            x,y=Q.pop()
            for a,b in N8:
                u=(x+a,y+b)
                if u in left: left.remove(u); g.add(u); Q.append(u)
        G.append(g)
    G.sort(key=len); main=G[-1]
    for g in G[:-1]:
        best=min(((abs(x-u)**2+abs(y-w)**2,(x,y),(u,w)) for x,y in g for u,w in main),default=None)
        if best and best[0]<=9 and len(g)>1:      # a tip that lost its last link gets it back
            (x,y),(u,w)=best[1:]; n=max(abs(x-u),abs(y-w))
            for i in range(1,n): out[round(x+(u-x)*i/n),round(y+(w-y)*i/n)]=out[x,y]
        else:
            for v in g: out.pop(v,None)
    return out
def wave(d,src,k):
    """Every place takes the pixel that was carried there: no holes, no kinks; the wave runs a little slanted, so the strands never step in one column."""
    out={}; at={}; X=[x for x,_ in src]; Y=[y for _,y in src]
    for x in range(min(X),max(X)+1):
        for y in range(min(Y)-4,max(Y)+5):
            v=(x,y-round(rise(d,x+.5,k,y=y)))
            if v in src: out[x,y]=src[v]; at[x,y]=v
    def odd(D,v):                                 # a single pixel much lighter or much darker than both its neighbours, which are alike
        x,y=v; l,r=D.get((x-1,y)),D.get((x+1,y))
        if not l or not r: return False
        a,b,c=lum(D[v]),lum(l),lum(r); return abs(b-c)<30 and min(abs(a-b),abs(a-c))>20 and (a>b)==(a>c)
    for v in [v for v in out if odd(out,v) and not odd(src,at[v])]:          # only the ones the wave made, not the ones that were drawn
        x,y=v; l,r=out[x-1,y],out[x+1,y]; out[v]=min((l,r),key=lambda c:abs(lum(c)-lum(out[v])))
    return tidy(out)
if __name__=='__main__':
    from PIL import Image
    z=5; w,h=68,56; W=Image.new('RGB',(8*(w*z+4),2*(h*z+4)),(90,90,90))
    for j,d in enumerate('AB'):
        H=hair(d)
        for k in range(8):
            im=load(HAIR[d]['f']); p=im.load()
            for v in H: p[v]=(0,0,0,0)
            q=Image.new('RGBA',(128,128),(40,48,34,255)); t=q.load(); O=wave(d,H,k)
            for v,c in O.items():
                if 0<=v[0]<128 and 0<=v[1]<128: t[v]=c
            for y in range(128):
                for x in range(128):
                    if p[x,y][3]: t[x,y]=p[x,y]
            W.paste(q.convert('RGB').crop((4+4*j,2,4+4*j+w,2+h)).resize((w*z,h*z),0),(k*(w*z+4),j*(h*z+4)))
        print(d,[[round(rise(d,x,k)) for x in (55,45,35,25,16)] for k in range(8)])
    W.save('v4.png'); print(W.size)
