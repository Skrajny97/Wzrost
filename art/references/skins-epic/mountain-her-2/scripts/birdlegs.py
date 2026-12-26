# birdlegs.py: the bird man's near leg in the eight frames: the best frame of three walks of one skeleton, the portrait's colours, a whole thigh, one dark line round it
import colorsys
from nearleg import *
from dye_bird import near as nr,table,TG,TE,hue
PICK=('1222302620','841220489','841220489','1222302620','814097497','814097497','814097497','814097497')
GREY=table(('0b0d0f','16181b','1f2225','282f30','2f4c45'))
def clean(L,seed=0):
    """colours onto the portrait's steps, brown crumbs of the cut away"""
    out={}
    for v,c in L.items():
        h,s,b=hue(c); l=lum(c)
        if l<15: out[v]=K; continue
        if h>290 and l<90: out[v]=nr(GREY,l*.7); continue
        brown=h<24 or h>290
        edge=any((v[0]+a,v[1]+b_) not in L for a,b_ in N4)
        if brown and edge: continue
        if brown: out[v]=H('715327') if l>50 else K
        elif h<75 and s>.3 and l>38: out[v]=nr(TG,l*1.08)
        elif 100<h<205 and s>.42: out[v]=nr(TE,l*1.08)
        else: out[v]=nr(GREY,l)
    return out
def whole(L,upto,widen=0):
    """the thigh where hand or arm lay before it: every row from the hip to `upto` closed between its two edges, light as across the row below"""
    rows={}
    for x,y in L: rows.setdefault(y,[]).append(x)
    ref=max(y for y in rows if y<=upto); a1,b1=min(rows[ref]),max(rows[ref]); return rows,ref,a1,b1
def fill(L,y0,y1,left,right):
    """rows y0…y1 between left(y) and right(y): dark behind, the green sheen in front"""
    T=('0b0d0f','16181b','16181b','1f2225','1f2225','282f30','2f4c45','2f4c45','1f2225')
    for y in range(y0,y1+1):
        a,b=round(left(y)),round(right(y))
        for x in range(a,b+1):
            if (x,y) not in L or lum(L[x,y])<15 and a<x<b:
                u=(x-a)/max(1,b-a); L[x,y]=K if x in (a,b) else H(T[min(8,int(u*9))])
    return L
def comps(S,N):
    left=set(S); G=[]
    while left:
        s=left.pop(); g={s}; Q=[s]
        while Q:
            x,y=Q.pop()
            for a,b in N:
                v=(x+a,y+b)
                if v in left: left.remove(v); g.add(v); Q.append(v)
        G.append(g)
    return sorted(G,key=len,reverse=True)
def trim(L,least=9):
    """the soft dust that PixelLab leaves outside its own dark line goes, then the line is one pixel wide again"""
    for _ in range(2):
        col={v for v in L if lum(L[v])>=15}
        for g in comps(col,N4)[1:]:
            if len(g)<least and any((x+a,y+b) not in L for x,y in g for a,b in N8):
                for v in g: L.pop(v)
        for v in [v for v in L if lum(L[v])>=15 and sum((v[0]+a,v[1]+b) in L and lum(L[v[0]+a,v[1]+b])>=15 for a,b in N4)<=1 and sum((v[0]+a,v[1]+b) not in L for a,b in N8)>=3 and v[1]<112]: L.pop(v)
        col={v for v in L if lum(L[v])>=15}
        for v in [v for v in L if v not in col and not any((v[0]+a,v[1]+b) in col for a,b in N4) and any((v[0]+a,v[1]+b) not in L for a,b in N8)]: L.pop(v)
    g=comps(L,N8)[0]; return {v:L[v] for v in g}
def outline(L):
    """smooth contour, then one dark line round everything that has colour; dark pixels inside stay"""
    col={v:c for v,c in L.items() if lum(c)>=15}; dark={v for v in L if v not in col}
    for _ in range(2):
        for v in [v for v in col if sum((v[0]+a,v[1]+b) in col for a,b in N4)<=1]: dark.discard(v); col.pop(v)
        for v in {(x+a,y+b) for x,y in col for a,b in N4}-set(col):
            n=[col[v[0]+a,v[1]+b] for a,b in N4 if (v[0]+a,v[1]+b) in col]
            if len(n)>=3 and any((v[0]+a,v[1]+b) not in L for a,b in N8): col[v]=sorted(n,key=lum)[0]
    keep={v for v in dark if all((v[0]+a,v[1]+b) in col or (v[0]+a,v[1]+b) in dark for a,b in N4) or sum((v[0]+a,v[1]+b) in col for a,b in N4)>=2}
    out=dict(col)
    for v in keep: out[v]=K
    for x,y in col:
        for a,b in N4: out.setdefault((x+a,y+b),K)
    for v in [v for v in out if v not in col and not any((v[0]+a,v[1]+b) in col for a,b in N8)]: out.pop(v)
    return out
def legs(raw=False):
    out=[]
    for k in range(8):
        L=clean(cut(frames('skin2-bird-male-legs',PICK[k])[k],pinkish))
        if k==0: B=clean(cut(frames('skin2-bird-male-legs','841220489')[0],pinkish)); L={**{v:c for v,c in L.items() if v[1]<113},**{v:c for v,c in B.items() if v[1]>=113}}
        if k==6: L={v:c for v,c in L.items() if v[1]<=121 and not (v[1]>=119 and v[0]<61)}
        L={v:c for v,c in L.items() if not (v[1]<70 and k in (0,4,5) and v[0]<50)}
        if k==2:
            for v in [v for v in L if v[1]<87 and v[0]>67.4]: L.pop(v)
            fill(L,68,84,lambda y:54.4-(y-68)*.0+max(0,(y-78))*.12,lambda y:66.8)
        if k==6:
            for v in [v for v in L if v[1]<84 and v[0]>63.4+(v[1]-68)*.62]: L.pop(v)
            fill(L,68,82,lambda y:53.6+max(0,y-74)*.42,lambda y:63.4+(y-68)*.62)
        out.append(outline(trim(L)))
    return out
if __name__=='__main__':
    from row import row
    F=[draw(l) for l in legs()]; print(row(F,(26,64,90,126),'v1.png',4,9))
    for k,l in enumerate(legs()):
        ys=max(y for x,y in l if y>112); X=[x for x,y in l if y>=ys-1]; print(k,'sole',ys,min(X),max(X))
