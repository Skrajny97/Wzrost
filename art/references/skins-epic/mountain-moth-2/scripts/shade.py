# shade.py: clear rounded shapes for hints: limbs and plates with a dark line, deep shade, one gleam
from lib import *
VIO=['010005','120c2a','1b1239','2d205a','3e2c69','514280','6b5ea2','8f84c7','a59bd4']
STEEL=['000205','0d1921','1f2e39','2a3d52','445b6f','556b7c','7896a8','9dbfcb','e3fafd']
def tone(R,t): return H(R[max(0,min(len(R)-1,int(round(t*(len(R)-1)))))])
def lit(s,light=.34,wide=.62,top=1.0): return max(0,1-abs(s-light)/ (1.0-light if s>light else (1+light)*wide+.2))**1.25*top
def tube(D,a,b,r0,r1,R=VIO,light=.3,top=1.0,line=True,cap=True,streak=None):
    (x0,y0),(x1,y1)=a,b; dx,dy=x1-x0,y1-y0; L=math.hypot(dx,dy); ux,uy=dx/L,dy/L; S={}
    for y in range(int(min(y0,y1)-max(r0,r1))-2,int(max(y0,y1)+max(r0,r1))+3):
        for x in range(int(min(x0,x1)-max(r0,r1))-2,int(max(x0,x1)+max(r0,r1))+3):
            px,py=x+.5-x0,y+.5-y0; t=(px*ux+py*uy)/L; s=(px*uy-py*ux)
            tt=max(0,min(1,t)); r=r0+(r1-r0)*tt
            if not cap and not 0<=t<=1: continue
            q=math.hypot(px-tt*dx,py-tt*dy)
            if q<=r: S[x,y]=(s/r,t,q/r)
    for v,(s,t,q) in S.items():
        g=lit(s,light)*top*(1-.35*max(0,q-abs(s)) if cap else 1); g*=(.72+.28*math.sin(math.pi*max(0,min(1,t)))); D[v]=tone(R,g)
        if streak and abs(s-light)<.24 and streak[0]<t<streak[1]: D[v]=H(R[-1] if abs(s-light)<.12 else R[-2])
    if line:
        for x,y in S:
            if any((x+a_,y+b_) not in S for a_,b_ in N4): D[x,y]=H(R[0])
    return set(S)
def plate(D,P,R=VIO,light=.4,top=1.0,line=True,hem=None):
    """a plate: shaded across every row, lighter above, dark below"""
    S=poly(P); rows={}
    for x,y in S: rows.setdefault(y,[]).append(x)
    y0,y1=min(rows),max(rows)
    for y,X in rows.items():
        a,b=min(X),max(X); m=(a+b)/2; w=max(1,(b-a)/2)
        for x in X: s=(x-m)/w; v=(y-y0)/max(1,y1-y0); D[x,y]=tone(R,lit(s,light)*top*(1-.55*v))
    if line:
        for x,y in S:
            if any((x+a,y+b) not in S for a,b in N4): D[x,y]=H(R[0])
    if hem:                                       # a golden line just inside the lower edge
        for x,y in S:
            if (x,y+1) in S and (x,y+2) not in S and (x-1,y) in S and (x+1,y) in S: D[x,y]=H(hem)
    return S
