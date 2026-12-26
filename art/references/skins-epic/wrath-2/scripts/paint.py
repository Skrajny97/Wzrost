# paint.py: rough shapes for PixelLab's patterns: billows of storm cloud and a mass of hair that parts into strands
import math
from hint import H,CL
K=(0,1,6,255)
CLOUD=('e2dff8','c3c0e6','9b98c4','716e98','4c4970','312f4c','1c1a30')
HAIR=('f1f3f8','d3d6e2','a9adbf','7d8197','565a72','363950')
N4=((1,0),(-1,0),(0,1),(0,-1))
def billows(p,C,shade=0.0,only=None,line=True):
    """Circles (cx,cy,r), later ones in front: light on the upper left of each, dark beneath, a dark line round all."""
    S={}
    for i,(cx,cy,r) in enumerate(C):
        for y in range(int(cy-r)-1,int(cy+r)+2):
            for x in range(int(cx-r)-1,int(cx+r)+2):
                dx,dy=(x+.5-cx)/r,(y+.5-cy)/r
                if dx*dx+dy*dy<=1 and 0<=x<128 and 0<=y<128 and (only is None or (x,y) in only): S[x,y]=(dy*.86-dx*(-.30)+.12*(dx*dx+dy*dy)+shade,dx*dx+dy*dy)
    for (x,y),(t,d) in S.items():
        k=0 if t<-.62 else 1 if t<-.36 else 2 if t<-.06 else 3 if t<.26 else 4 if t<.56 else 5 if t<.82 else 6
        if d>.86 and t>-.1: k=min(6,k+1)
        p[x,y]=H(CLOUD[k])
    if line:
        for x,y in S:
            if any((x+a,y+b) not in S and not p[x+a,y+b][3] for a,b in N4 if 0<=x+a<128 and 0<=y+b<128): p[x,y]=K
    return set(S)
def bez(P,u):
    a,b,c=P; v=1-u; return (a[0]*v*v+2*b[0]*u*v+c[0]*u*u, a[1]*v*v+2*b[1]*u*v+c[1]*u*u)
def hair(p,L,clip=None):
    """Strands (root, middle, tip, width at the root): together one mass near the head, apart only towards the tips."""
    S={}
    for (r,m,t,w) in L:
        for i in range(241):
            u=i/240; cx,cy=bez((r,m,t),u); ww=w*(1 if u<.45 else max(.12,1-((u-.45)/.55)**1.15*.9)); n=max(1,int(ww*4))
            for j in range(-n,n+1):
                v=j/n; x,y=int(cx),int(cy+v*ww/2)
                if clip and (x,y) not in clip: continue
                S[x,y]=(v,u)
    for (x,y),(v,u) in S.items():
        g=math.sin(v*5.2+u*3)*.32; t=v*.75+g+.1; k=0 if t<-.62 else 1 if t<-.2 else 2 if t<.18 else 3 if t<.5 else 4 if t<.8 else 5
        p[x,y]=H(HAIR[k])
    E=[(x+a,y+b) for x,y in S for a,b in N4 if (x+a,y+b) not in S and 0<=x+a<128 and 0<=y+b<128 and not p[x+a,y+b][3]]
    for v in E: p[v]=H('1a1c30')
    return set(S)|set(E)
