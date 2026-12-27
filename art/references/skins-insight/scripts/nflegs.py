# nflegs.py: the Narrator's legs, hers: the accepted slim legs of Zmierzchnica (walk_mf.legs) in the slate trousers and charcoal cuffed boots of the portrait
import json
from lib import *
from nmlegs import TR,BO
L0=[{n:{(x,y):H(c) for x,y,c in S} for n,S in l.items()} for l in json.load(open('moth-her-legs.json'))]
def legs(k):
    out={}
    for n,S in L0[k].items():
        T={}
        for v,c in S.items():
            l=lum(c)
            if l<9: T[v]=K; continue
            violet=c[2]>c[0]+14 and c[2]>c[1]+18 and v[1]<104
            T[v]=ramp(TR,min(1,(l/140)**.68)) if violet else ramp(BO,min(1,(l/60)**.8))
        out[n]=T
    return out
if __name__=='__main__':
    from walklib import draw
    from row import row
    F=[]
    for k in range(8):
        L=legs(k); C={}
        for n in ('far','near'): C.update(L.get(n,{}))
        F.append(draw(C))
        for n,S in L.items(): ys=max(y for _,y in S); print(k,n,'sole',ys,min(x for x,y in S if y>=ys-1),max(x for x,y in S if y>=ys-1),end=' | ')
        print()
    print(row(F,(24,62,96,126),'b.png',4,6))
