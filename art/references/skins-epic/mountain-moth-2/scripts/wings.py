# wings.py: moth wings painted in the portrait's palette as a hint for PixelLab: golden veins from the shoulder to the scallops, a ring with the skull, a dark band with golden dots along the scalloped edge, the amber wing beneath
from lib import *
P0=dic(load('src/mm-portrait.png'))
V=[H(h) for h in ('1b1331','241729','2d2343','3d335e','443c63','5a4f86')]; AMB=[H(h) for h in ('472e26','6f482f','865b2a','936934','c08a34','d8a748')]
GOLD,GOLD2,CREAM=H('d8a748'),H('c08a34'),H('fff2bc'); DARK=H('231932')
def scallop(P,k,depth,n):
    """points along a row of n scallops between P[0] and P[1], bulging by depth away from k"""
    (x0,y0),(x1,y1)=P; out=[]
    for i in range(n*8+1):
        u=i/(n*8); x,y=x0+(x1-x0)*u,y0+(y1-y0)*u; nx,ny=(y1-y0),-(x1-x0); L=math.hypot(nx,ny) or 1
        if (x+nx-k[0])**2+(y+ny-k[1])**2<(x-nx-k[0])**2+(y-ny-k[1])**2: nx,ny=-nx,-ny
        b=math.sin(math.pi*u)*k[2]+depth*abs(math.sin(math.pi*n*u)); out.append((x+nx/L*b,y+ny/L*b))
    return out
def dist(p,a,b):
    (x,y),(x0,y0),(x1,y1)=p,a,b; dx,dy=x1-x0,y1-y0; t=max(0,min(1,((x-x0)*dx+(y-y0)*dy)/(dx*dx+dy*dy))); return math.hypot(x-x0-t*dx,y-y0-t*dy),t
def wing(P,root,ends,under=False,ring=None,band=6):
    S=poly(P); E={v:0 for v in S}; D={}
    # distance to the edge, in steps
    edge=[v for v in S if any((v[0]+a,v[1]+b) not in S for a,b in N4)]; d={v:0 for v in edge}; Q=list(edge)
    for v in Q:
        for a,b in N4:
            u=(v[0]+a,v[1]+b)
            if u in S and u not in d: d[u]=d[v]+1; Q.append(u)
    low=max(y for _,y in S); R=max(math.hypot(x-root[0],y-root[1]) for x,y in S)
    for v in S:
        x,y=v; q=(x+.5,y+.5); r=math.hypot(q[0]-root[0],q[1]-root[1])/R; m=min(dist(q,root,e)+(i,) for i,e in enumerate(ends)); near=m[0]; w=1.2+r*4.6; t=min(1,near/w)
        if under: c=AMB[4] if t>.62 and r>.35 else AMB[3] if t>.4 else AMB[2] if r>.3 else AMB[1]
        else: c=V[4] if t>.72 and r>.25 else V[3] if t>.42 else V[2] if t>.2 else V[1]
        if near<.56 and r>(.30 if under else .40): c=(GOLD if under else GOLD2 if r<.75 else GOLD)
        far=min(math.hypot(q[0]-e[0],q[1]-e[1]) for e in ends)
        if d[v]<band and r>.78: c=DARK if d[v]>0 else V[0]
        D[v]=c
    for v in S:                                   # golden dots a little inside the scalloped edge
        x,y=v; r=math.hypot(x-root[0],y-root[1])/R
        if d[v]==2 and r>.80 and (x*5+y*3)%4==0: D[v]=GOLD if (x+y)%3 else H('e9d8ad')
    if ring:
        cx,cy,rx,ry,rot=ring; c,s=math.cos(rot),math.sin(rot)
        for x,y in S:
            u,w=((x+.5-cx)*c+(y+.5-cy)*s)/rx,(-(x+.5-cx)*s+(y+.5-cy)*c)/ry; q=math.hypot(u,w)
            if q<=1: D[x,y]=GOLD if q>.80 else V[2] if q>.66 else V[3]
        sk={(x,y):P0[x,y] for x in range(16,24) for y in range(94,103) if (x,y) in P0 and P0[x,y][0]>P0[x,y][2]+18 and hx(P0[x,y]) not in ('44333c','251620')}
        ax=sum(x for x,_ in sk)/len(sk); ay=sum(y for _,y in sk)/len(sk)
        for (x,y),k in sk.items(): D[round(x-ax+cx-.5),round(y-ay+cy-.5)]=k
    out={}
    for x,y in S:
        for a,b in N4:
            if (x+a,y+b) not in S: out[x+a,y+b]=K
    return {**out,**D}
def fore(root=(54,46),dx=0):
    e=scallop(((12,108),(43,115)),(root[0],root[1],5),2.6,5); return [root,(48,49),(40.6,60),(32,74),(22,90)]+e+[(47.4,101),(51,84),(53.6,66),(55.6,55)]
def hind(root=(57,60)):
    e=scallop(((40,108),(58,105)),(root[0],root[1],6),2.6,4); return [root,(50,70),(44,90)]+e+[(63,94),(63,78)]
def both():
    C={}; F=fore(); C.update(wing(hind(),(57,56),[(44,113),(49.6,116),(56,112)],under=True,band=4))
    for cx,cy,r in ((53.6,97,2.3),(56.4,84,1.6)):
        for x in range(44,64):
            for y in range(78,104):
                q=math.hypot(x+.5-cx,(y+.5-cy)*.8)
                if q<=r+1 and (x,y) in C: C[x,y]=DARK if q>r else GOLD if q>.9 else CREAM
    C.update(wing(F,(54,45),[(17,113),(29,120),(39.6,118)],ring=(31,101,9.4,10.6,.42))); return C
if __name__=='__main__':
    pic(both()).save('out/wings.png')
    import subprocess; subprocess.run(['python3','view.py','out/v1.png','10','out/wings.png:4,36,70,128','src/mm-portrait.png:0,36,96,128'])
