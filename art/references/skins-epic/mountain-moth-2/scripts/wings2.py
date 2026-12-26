# wings2.py: the second hint of the wings: the portrait's own ring with the skull and its golden patches, veins that grow out of the violet, a wavy golden line, dots along the scallops, the amber lower wing broader
from lib import *
import wings as w
P0=dic(load('src/mm-portrait.png')); G1,G2,CR=H('d8a748'),H('c08a34'),H('e9d8ad'); V=w.V; A=w.AMB
def fore():
    e=w.scallop(((11.6,107),(44,115.6)),(54,46,5),3.4,5); return [(54,45),(48.4,48),(40.4,59),(31.4,74),(20.6,91)]+e+[(48.4,101),(52,84),(54.4,66),(56,54)]
def hind():
    e=w.scallop(((39,107),(60,103)),(57,60,6),2.6,4); return [(57,58),(50,70),(44,90)]+e+[(64.4,92),(63.6,76)]
def paint(P,root,ends,under):
    S=poly(P); d={v:0 for v in S if any((v[0]+a,v[1]+b) not in S for a,b in N4)}; Q=list(d)
    for v in Q:
        for a,b in N4:
            u=(v[0]+a,v[1]+b)
            if u in S and u not in d: d[u]=d[v]+1; Q.append(u)
    R=max(math.hypot(x-root[0],y-root[1]) for x,y in S); D={}
    for x,y in S:
        q=(x+.5,y+.5); r=math.hypot(q[0]-root[0],q[1]-root[1])/R; near,_=min(w.dist(q,root,e) for e in ends); wd=.9+r*4.2; t=min(1,near/wd)
        if under: c=A[4] if t>.6 and r>.42 else A[3] if t>.34 and r>.25 else A[2] if r>.3 else A[1] if r>.16 else A[0]
        else: c=V[4] if t>.74 and r>.2 else V[3] if t>.44 else V[2] if t>.2 else V[1]
        if near<.52 and r>(.34 if under else .30): c=(G1 if r>.6 else G2) if under else H('5a4a55') if r<.42 else H('8f744e') if r<.55 else G2 if r<.7 else G1
        band=(4.2 if under else 6.4)+1.2*math.sin(math.atan2(q[0]-root[0],q[1]-root[1])*26)
        if d[x,y]<band and r>.76: c=H('231932') if d[x,y]>1 else V[0]
        D[x,y]=c
    for x,y in S:
        r=math.hypot(x-root[0],y-root[1])/R
        pass
    out={(x+a,y+b):K for x,y in S for a,b in N4 if (x+a,y+b) not in S}; return {**out,**D},S
def both():
    C,_=paint(hind(),(57,55),[(43,112),(50.4,115.6),(58,110)],True)
    for cx,cy,r in ((54.4,95,2.6),(59,83,1.8)):   # two small eyes on the lower wing
        for x in range(44,68):
            for y in range(76,104):
                q=math.hypot(x+.5-cx,(y+.5-cy)*.8)
                if q<=r+1.1 and (x,y) in C: C[x,y]=H('231932') if q>r else G1 if q>.95 else CR
    F,S=paint(fore(),(54,44),[(16.6,112),(28.6,119.6),(40.4,118)],False); C.update(F)
    # a ring like the portrait's, thin above and thick below, and the portrait's skull pixel for pixel
    cx,cy,rx,ry,rot=31.5,100.2,8.4,10.4,.36; c,s=math.cos(rot),math.sin(rot)
    for x,y in S:
        u,v=((x+.5-cx)*c+(y+.5-cy)*s),(-(x+.5-cx)*s+(y+.5-cy)*c); q=math.hypot(u/rx,v/ry); th=1.15 if v<-3 else 1.6 if v<4 else 2.3
        if q<=1: C[x,y]=(G2 if v>7 or v<-6 else G1) if (1-q)*min(rx,ry)<th else V[1] if (1-q)*min(rx,ry)<th+1 else V[3]
    for (x,y),k in P0.items():
        if 17<=x<=23 and 94<=y<=101 and k[0]>k[2]+24 and hx(k) not in ('44333c','251620','3b2f4b') and not (x==23 and y>99): C[x+11,y+2]=k
    root=(54,44)                                  # dots along the scallops: a pale one in the middle of each, a golden one on both sides
    for e,n in ((w.scallop(((11.6,107),(44,115.6)),(54,46,5),3.4,5),5),(w.scallop(((39,107),(60,103)),(57,60,6),2.6,4),4)):
        N=len(e)-1
        for i in range(n):
            for u,inset,k in ((.5,3.6,CR),(.16,2.8,G1),(.84,2.8,G1)):
                x,y=e[round((i+u)/n*N)]; L=math.hypot(root[0]-x,root[1]-y); v=(int(x+(root[0]-x)/L*inset),int(y+(root[1]-y)/L*inset))
                if v in C and C[v]!=K and (n==5 or v not in S): C[v]=k
    return C
if __name__=='__main__':
    pic(both()).save('out/wings2.png')
    import subprocess; subprocess.run(['python3','view.py','out/v1.png','11','out/wings2.png:4,40,70,126','mm-a3.png:4,40,70,126'])
