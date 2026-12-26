# birdwlegs.py: the bird woman's near leg in the eight frames: slim, near-black behind, an emerald plate in front, golden rims, one dark line round it
from birdlegs import *
PICKW=('110864221','110864221','1616489652','110864221','110864221','110864221','1233723772','110864221')
EM=[(0,'0b1a16'),(.16,'0f302a'),(.32,'11463e'),(.48,'175c4b'),(.62,'1c7a5e'),(.76,'1c8c6c'),(.88,'2ba66b'),(1,'74c178')]
GO=[(0,'4a3a18'),(.4,'8a6a30'),(.7,'c9a84f'),(1,'eee29b')]
def cleanw(L):
    out={}
    for v,c in L.items():
        h,s,b=hue(c); l=lum(c); edge=any((v[0]+a,v[1]+b_) not in L for a,b_ in N4)
        if l<15: out[v]=K; continue
        if (h>285 or h<20) and s>.25:              # pink or brown crumbs of the rest of the figure
            if edge: continue
            out[v]=K if l<40 else H('282f30'); continue
        if h<75 and s>.28 and l>40: out[v]=ramp(GO,(l-40)/150)
        elif 95<h<205 and s>.34: out[v]=ramp(EM,(l/138)**.9)
        else: out[v]=nr(GREY,l)
    return out
def one(k,seed=None): return cleanw(cut(frames('skin2-bird-female-legs',seed or PICKW[k])[k],pinkish))
PICKW=('1233723772','110864221','1616489652','1616489652','1233723772','110864221','1233723772','110864221')
TN=('16181b','1f2225','1f2225','1f2225','11463e','175c4b','1a7558','1c8c6c','2ba66b','74c178','2ba66b','175c4b')
def limb(L,P0,P1,w0,w1,upto):
    """the thigh where an arm or a hand lay before it: a round plate along the bone from hip to knee, dark behind, the light stripe in front; below `upto` PixelLab's own pixels stay"""
    dx,dy=P1[0]-P0[0],P1[1]-P0[1]; n=math.hypot(dx,dy); nx,ny=dy/n,-dx/n; S={}
    for y in range(60,100):
        for x in range(40,96):
            q=(x+.5-P0[0],y+.5-P0[1]); t=(q[0]*dx+q[1]*dy)/n/n; d=q[0]*nx+q[1]*ny; w=w0+(w1-w0)*max(0,min(1,t))
            if -.12<=t<=1.02 and abs(d)<=w: S[x,y]=H(TN[max(0,min(11,int((d/w+1)/2*12)))])
    out={v:c for v,c in L.items() if v[1]>upto}
    for v,c in S.items():
        if v[1]<=upto or v not in out and (v[0]-1,v[1]) in out and (v[0]+1,v[1]) in out: out[v]=c
    return out
def legsw(seeds=None):
    out=[]
    for k in range(8):
        L=one(k,(seeds or PICKW)[k])
        for v in [v for v,c in L.items() if c[0]>c[2]+30 and lum(c)>25 and any((v[0]+a,v[1]+b) not in L for a,b in N4)]: L.pop(v)      # gold on the very edge is dust
        if k==2: L=limb(L,(61.4,66),(62.9,90),6.5,4.9,82)
        if k==6: L=limb(L,(60.6,67),(73.6,88.4),6.5,4.9,85)
        L=outline(trim(L))
        for y in (66,67,68,69):                                             # no dark lid on top: the hip plate lies there
            for v in [v for v in L if v[1]==y and lum(L[v])<15 and (v[0],y+1) in L and lum(L[v[0],y+1])>=15]: L[v]=L[v[0],y+1]
        out.append(L)
    return out
if __name__=='__main__':
    from row import row
    G=legsw()
    for k,l in enumerate(G): ys=max(y for x,y in l if y>100); X=[x for x,y in l if y>=ys-1]; print(k,ys,min(X),max(X),end=' | ')
    print(row([draw(g) for g in G],(26,62,96,126),'v1.png',4,9))
