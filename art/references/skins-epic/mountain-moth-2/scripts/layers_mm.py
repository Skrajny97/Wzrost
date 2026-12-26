# layers_mm.py: Zmierzchnica, him, taken apart: one drawing per layer for all eight frames. Coordinates of the drawing (mm-fin.png)
import collections
from lib import *
from final_mm import final,FURP,furry,HAND,hand
import wings2
from ridge import ring
W3=dic(load('mm-w3.png')); T1=dic(load('mm-t1.png')); HD=dic(load('mm-h2.png'))
FIN=load('mm-fin.png'); P=dic(FIN)
cut=lambda D,pts:{v:D[v] for v in poly(pts) if v in D}
mv=lambda D,dx,dy=0:{(x+dx,y+dy):c for (x,y),c in D.items()}
amber=lambda c:c[0]>c[2]+30 and c[0]>60
# ---- the upper wing: everything left of its right edge; the top goes on under the fur and behind the arm
UPP=[(57,46),(57,54),(55.4,66),(53.4,80),(50.8,96),(48.4,108),(47,112),(48.4,114),(45,124),(4,124),(4,100),(40,50),(46,46)]
def right_edge(y):                                # the black line between the two wings, row by row
    r=[x for x in range(42,60) if (x,y) in W3 and lum(W3[x,y])<9]
    return r
def upper():
    U={v:c for v,c in W3.items() if v in poly(UPP) and v[1]>=52 and not amber_wing(v)}
    top=poly([(45,46),(57.4,46),(56.4,53),(41,53)])
    for x,y in top: 
        if (x,y) not in U: U[x,y]=H('231932') if (x-y//4)%4 else H('2d2343')
    for v in [v for v,c in U.items() if amber(c) and v[1]>84 and v[0]>40 and any((v[0]+i,v[1]) not in U for i in (1,2,3))]: U[v]=K if any((v[0]+i,v[1]) not in U for i in (1,2)) else H('1b1331')
    # behind the arm the velvet goes on to the edge
    for y in range(52,70):
        xs=[x for x,yy in U if yy==y and x<=56]; m=max(xs)
        lim=57 if y<56 else 56 if y<62 else 55
        for x in range(m,lim+1): U[x,y]=H('1b1331') if x<lim else K
    out={}
    for x,y in U:
        for a,b in N4:
            v=(x+a,y+b)
            if v not in U and y>52: out[v]=K
    return {**out,**U}
def amber_wing(v):
    """is this place part of the lower wing (right of the black line between them)?"""
    x,y=v
    if y<64: return False
    e={64:56.4,70:55.6,76:54.6,82:53.4,88:52.2,94:51.2,100:50.0,106:48.8,112:47.6,118:46.4}
    ks=sorted(e); 
    for a,b in zip(ks,ks[1:]):
        if a<=y<=b: return x>e[a]+(e[b]-e[a])*(y-a)/(b-a)
    return x>46.4
def lower():
    L={v:c for v,c in W3.items() if amber_wing(v) and v[0]<66 and v[1]<=119 and (amber(c) or c[2]>=c[0]-4 and lum(c)<40)}
    # the trunk's and legs' own pixels do not belong to it
    L={v:c for v,c in L.items() if amber(c) or v[0]<56 and v[1]>98 or lum(c)<10 and v[0]<52}
    L={v:c for v,c in L.items() if not ((lum(c)>150 or c[0]-c[2]<75 and lum(c)>90) and math.hypot(v[0]-54.4,v[1]-95)>4.5)}
    vis={v for v,c in L.items() if amber(c)}
    full,S=wings2.paint(wings2.hind(),(57,55),[(43,112),(50.4,115.6),(58,110)],True)
    for cx,cy,r in ((54.4,95,2.6),):
        for x in range(44,68):
            for y in range(76,104):
                q=math.hypot(x+.5-cx,(y+.5-cy)*.8)
                if q<=r+1.1 and (x,y) in full: full[x,y]=H('231932') if q>r else H('d8a748') if q>.95 else H('fff2bc')
    # colours of the painted rest on PixelLab's own scale of ambers
    A=sorted((c for v,c in L.items() if amber(c) and lum(c)<150 and c[0]-c[2]>70 and math.hypot(v[0]-54.4,v[1]-95)>5),key=lum); R={}
    for v,c in full.items():
        if amber(c): t=max(0,min(1,(lum(c)-55)/110)); R[v]=A[min(len(A)-1,int((.20+.80*t)*len(A)))]
        else: R[v]=c
    out={v:c for v,c in R.items() if v not in vis}
    for v in vis:
        if v in S: out[v]=L[v]
    import wings as w
    e=w.scallop(((39,107),(60,103)),(57,60,6),2.6,4); N=len(e)-1        # dots along its own scallops
    for i in range(4):
        for u,inset,k in ((.5,3.4,H('e9d8ad')),(.16,2.6,H('d8a748')),(.84,2.6,H('d8a748'))):
            x,y=e[round((i+u)/4*N)]; q=math.hypot(57-x,56-y); v=(int(x+(57-x)/q*inset),int(y+(56-y)/q*inset))
            if v in out and out[v]!=K: out[v]=k
    # the scalloped dark edge of version 3 where it shows
    for v,c in W3.items():
        if amber_wing(v) and v[1]>=104 and v[0]<56 and not (abs(c[0]-c[2])<16 and lum(c)<60 and lum(c)>9 and c[0]>=c[2]-4): out[v]=c
    return out
def ringp(U):
    """ring and skull: they move as one stiff piece"""
    cx,cy,rx,ry,rot=31.5,100.2,9.6,11.6,.30; c,s=math.cos(rot),math.sin(rot)
    S={(x,y) for x,y in U if math.hypot(((x+.5-cx)*c+(y+.5-cy)*s)/rx,(-(x+.5-cx)*s+(y+.5-cy)*c)/ry)<=1}
    return {v:U[v] for v in S}
def trunk():
    """breast, belly, belt; near hip plate; middle and far hip plate (each on its own, they go with the thighs)"""
    B={**T1}; body=cut(B,[(56,48),(80,48),(80.4,56),(77,62),(77,70.6),(57,70.6),(56,60)])
    for v,c in list(body.items()):
        if v[0]<=57 and v[1]<69 and (amber(c) or c[2]>c[0]+10 and lum(c)>30 and v[0]<56): body.pop(v)
    for v in [v for v,c in body.items() if v[0]<60 and c[0]>c[2]+10 and not 67<=v[1]<=70 or v[0]<58 and c[0]>c[2]+10]: body[v]=K if v[0]<58 else H('1b1239')
    near=cut(B,[(57,70),(69.4,70),(69.4,75),(66.6,80),(62.4,84.6),(58.8,85.6),(57,82)]); mid=cut(B,[(66,70),(77,70),(76,78),(73,82),(69,83),(66,80)]); far=cut(B,[(74,69),(80,72),(81,84),(78,85),(75.6,78)])
    for v in [v for v,c in near.items() if c[0]>c[2]+20 and (v[0]<59 or v[1]<83 and v[0]<62)]: near.pop(v)
    return body,near,mid,far
def armp():
    A=cut(P,[(55,50),(64.6,50),(64.8,60),(64,65.6),(60,67),(55,68.4),(55,60)]); A={v:(H('2d205a') if v[1]<54 and c[0]>c[2]+10 else c) for v,c in A.items()}
    F=cut(P,[(57,65),(65,64.4),(66.4,75),(66.4,78),(70,80),(70,88),(59,88),(59,78)])
    h=set()
    for j,row in enumerate(HAND):
        for i,ch in enumerate(row):
            if ch!='.': h.add((60+i,78+j))
    F={v:c for v,c in F.items() if v[1]<78 or v in h}
    return A,F
def fur():
    N={v:c for v,c in cut(P,FURP).items() if not (55<=v[0]<=66 and v[1]>=51)}; N={v:c for v,c in N.items() if (furry(c) or lum(c)<32 and c[0]>=c[2]) }
    near={v:c for v,c in N.items() if v[0]<=73 and not (v[0]>=66 and v[1]<44)}; far={v:c for v,c in N.items() if v[0]>=74 and not (v[1]>=49 and lum(c)>150)}
    return near,far
def head():
    h=cut(P,[(53,40),(54,30),(57,22),(62,17),(71,17),(78,22),(78,36),(76,40),(77,49),(66,50),(58,46)]); near,far=fur()
    h={v:c for v,c in h.items() if not (c[0]>150 and c[0]>c[2]+20 and (v[1]<19 and v[0]<70 or v[0]==74 and v[1]<22 or (v[0],v[1]) in ((66,19),(66,20),(67,20),(67,21))))}
    return {v:c for v,c in h.items() if v not in near and v not in far}
NEAR=[(48,10),(50,9),(57,10),(61,12),(64,14.6),(66,17.6),(67.4,20.6)]; FAR=[(63,5),(67,6),(70,7),(72,9.4),(73.6,13),(74,18),(74,21)]
def show():
    import subprocess
    U=upper(); L=lower(); body,near,mid,far=trunk(); A,F=armp(); fn,ff=fur(); hd=head()
    S=[('upper',U),('lower',L),('trunk',{**body,**far,**mid,**near}),('arm',{**F,**A}),('fur',{**fn,**ff}),('head',hd),('ring',ringp(U))]
    for n,d in S: pic(d).save(f'out/l-{n}.png'); print(n,len(d))
    subprocess.run(['python3','view.py','out/v1.png','7','out/l-upper.png:2,40,66,126','out/l-lower.png:34,50,74,126','out/l-trunk.png:50,44,84,92','out/l-arm.png:50,46,74,92','out/l-fur.png:34,26,86,56','out/l-head.png:50,14,82,52','out/l-ring.png:16,84,46,116'])
if __name__=='__main__': show()
