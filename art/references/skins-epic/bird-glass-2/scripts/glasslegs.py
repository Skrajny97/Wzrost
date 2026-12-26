# glasslegs.py: the glass man's near leg in the eight frames, ruby glass, one dark line round it
from nearleg import *
from birdlegs import trim,outline,comps,hue
PICK=('376809336',)*8
RED=[(0,'1e0101'),(.14,'35040f'),(.28,'520810'),(.44,'7a172b'),(.58,'9a142d'),(.70,'bc1930'),(.82,'e03138'),(.92,'e85f6d'),(1,'f9b0b4')]
def clean(L):
    out={}
    for v,c in L.items():
        h,s,b=hue(c); l=lum(c)
        if l<13: out[v]=H('0f0101'); continue
        edge=any((v[0]+a,v[1]+b_) not in L for a,b_ in N4)
        if 12<h<330:                              # brown and green dust of the rest of the figure
            if edge: continue
            out[v]=H('35040f'); continue
        out[v]=ramp(RED,min(.76 if v[1]>88 and v[1]<106 else .84,(l/106)**.86))
    return out
def fill(L,y0,y1,left,right):
    T=('1e0101','35040f','520810','7a172b','9a142d','9a142d','7a172b','520810','35040f')
    for y in range(y0,y1+1):
        a,b=round(left(y)),round(right(y))
        for x in range(a,b+1):
            if (x,y) not in L or lum(L[x,y])<13 and a<x<b: u=(x-a)/max(1,b-a); L[x,y]=K if x in (a,b) else H(T[min(8,int(u*9))])
    return L
def legs():
    out=[]
    for k in range(8):
        L=clean(cut(frames('skin2-glass-male-legs',PICK[k])[k],greenish)); L={v:c for v,c in L.items() if not (v[1]<70 and v[0]<50)}
        if k==2: fill(L,68,82,lambda y:54.4,lambda y:67.4)
        if k==6:
            L={v:c for v,c in L.items() if v[1]<=120 and not (v[1]>=116 and (v[0]<60 or v[0]>66)) and not (v[1]<82 and v[0]>64+(v[1]-68)*.55)}
            fill(L,68,82,lambda y:53.6+max(0,y-74)*.42,lambda y:64+(y-68)*.55)
        out.append(outline(trim(L)))
    return out
if __name__=='__main__':
    from row import row
    G=legs(); print(row([draw(l) for l in G],(26,64,90,126),'v1.png',4,9))
    for k,l in enumerate(G):
        ys=max(y for x,y in l if y>112); X=[x for x,y in l if y>=ys-1]; print(k,'sole',ys,min(X),max(X))
