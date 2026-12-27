# nmlegs.py: the Narrator's legs: PixelLab's walk on the even skeleton (the accepted legs of Gniew Niebios, him) in the slate trousers and charcoal boots of the Narrator's own drawing
import re
from lib import *
A='../../../../art/references/skins-epic/wrath-2/'
t=open(A+'scripts/walk.py').read(); i=t.index('LEGS={'); j=t.index("green=lambda c"); exec(t[i:j])
green=lambda c:c[1]>c[0]+14 and c[1]>c[2]+10; skin_=lambda c:c[0]>c[2]+22 and c[0]>c[1]+12 and lum(c)>60
TR=[(0,'050608'),(.18,'0d0f16'),(.36,'151823'),(.55,'1f232e'),(.75,'292d38'),(1,'363b49')]          # trousers
BO=[(0,'050506'),(.16,'0d0d12'),(.32,'14131a'),(.5,'1c1a22'),(.68,'28252c'),(.86,'302e33'),(1,'3c383f')]   # boots
def legs(k,raw=False):
    p=load(f'{A}legs/e-lw4471-{k+1}.png').load(); out={}
    for n in ('near','far','heel'):
        if n not in LEGS[k]: continue
        P,d=LEGS[k][n]; S={}
        for x,y in poly(P):
            c=p[x,y]
            if not c[3]: continue
            if (green(c) or c[1]>c[0]+3 and c[1]>c[2]+3) and y>98: c=(31,29,28,255) if lum(c)>12 else K
            elif green(c) or skin_(c) and y<90: c=(14,25,48,255)
            r,g,b=c[:3]
            if y<94 and r>b+2: c=(10,19,33,255)
            elif g>r+3 and g>b+2: c=K if lum(c)<20 else (10,19,33,255) if y<94 else (31,29,28,255)
            q=max(0,min(1,(y-80)/38)); S[x+round(d*q),y]=c
        for _ in range(2):
            for v in [v for v in S if sum((v[0]+a,v[1]+b) in S for a,b in N8)<=2]: S.pop(v)
        out[n]=S
    if raw: return out
    for n,S in out.items():
        for v,c in S.items():
            l=lum(c)
            if l<9: S[v]=K; continue
            blue=c[2]>c[0]+5
            S[v]=ramp(TR,min(1,l/50)) if blue else ramp(BO,min(1,l/82))
    return out
if __name__=='__main__':
    from walklib import draw
    from row import row
    F=[]
    for k in range(8):
        L=legs(k); C={}
        for n in ('far','near'): C.update(L.get(n,{}))
        F.append(draw(C)); 
        for n,S in L.items(): ys=max(y for _,y in S); print(k,n,'sole',ys,min(x for x,y in S if y>=ys-1),max(x for x,y in S if y>=ys-1),end=' | ')
        print()
    print(row(F,(24,62,96,126),'b.png',4,6))
