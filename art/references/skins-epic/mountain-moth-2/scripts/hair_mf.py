# hair_mf.py: her hair made to be read on a dark road: two clear violet gleams run along the backs of the locks, two steps lighter, the tips stay light; one lock lies over the upper half of the ear
from lib import *
STEP=['0a0614','120b2a','191228','231839','2d2343','3a2d5f','4a3c75','5e4c8b','6b5ea2','7a6cb4','8f84c7','a59bd4']
lev=[lum(H(c)) for c in STEP]
def up(c,n):
    """n steps lighter on her own violet ramp"""
    i=min(range(len(STEP)),key=lambda j:abs(lev[j]-lum(c))); return H(STEP[max(0,min(len(STEP)-1,i+n))])
def spline(P,n=16):
    Q=[]
    for i in range(len(P)-1):
        p=[P[max(0,i-1)],P[i],P[i+1],P[min(len(P)-1,i+2)]]
        for j in range(n):
            t=j/n; f=lambda a,b,c,d:.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t**3); Q.append((f(*[q[0] for q in p]),f(*[q[1] for q in p])))
    return Q+[P[-1]]
LOCKS=dict(
 A=[(64,18.4),(58,19),(54,20.6),(49,22.4),(44,21.6),(40,20.2),(35,20.2),(31,22),(27.6,23.6),(24,23.6),(22.6,21.6)],
 B=[(61,24.6),(55,26.4),(52,28),(48,29.6),(44,30),(40,29),(36,27.8),(33,27.6),(30,29),(26,31.6),(21.6,31.8),(19.6,30.6)],
 C=[(53,31),(50,33.4),(47,35.2),(43,36.2),(36,36.4),(33,37.6),(30,40.6),(27,42.8),(22,42.8)],
 D=[(47,45.4),(42,47.4),(39,49.4),(36,53),(33.4,56.4),(29,58),(24.6,57)])
def gleam(H_,path,a,b,strong,wide=1):
    """from the share a to the share b of the way: the core `strong` steps lighter, thinning out at both ends; a softer pixel under it"""
    Q=spline(LOCKS[path]); n=len(Q); done=set()
    for i in range(int(a*n),min(n,int(b*n))):
        t=(i-a*n)/((b-a)*n); w=math.sin(math.pi*max(0,min(1,t)))**.5; x,y=math.floor(Q[i][0]),math.floor(Q[i][1])
        if (x,y) in H_ and lum(H_[x,y])>12 and (x,y) not in done: H_[x,y]=H(STEP[round(4+(strong-4)*w)]) if lum(H(STEP[round(4+(strong-4)*w)]))>lum(H_[x,y]) else H_[x,y]; done.add((x,y))
    for (x,y) in list(done):
        for d in range(1,wide+1):
            v=(x,y+d)
            if v in H_ and v not in done and lum(H_[v])>12: H_[v]=up(H_[v],1)
def light(hair):
    h=dict(hair)
    for v,c in hair.items():                      # the whole mass of the locks one breath lighter, not the head
        if v[0]<56 and 14<lum(c)<60: h[v]=up(c,1)
    gleam(h,'A',.02,.38,9); gleam(h,'A',.42,.84,9); gleam(h,'B',.05,.50,9); gleam(h,'B',.55,.92,9); gleam(h,'C',.10,.80,8); gleam(h,'D',.05,.75,8)
    for x,y in ((46,29),(45,29),(44,30),(36,20),(37,20),(38,20),(57,19),(58,19)):                  # the crest of the light, a few points only
        if (x,y) in h: h[x,y]=H('8f84c7')
    for p in LOCKS:                               # the tips
        Q=spline(LOCKS[p]); 
        for x,y in Q[int(.84*len(Q)):]:
            v=(math.floor(x),math.floor(y))
            if v in h and lum(h[v])<70: h[v]=H('5e4c8b')
    return h
def head():
    """her head from layers_mf with the coordinator's two mends"""
    import layers_mf as m
    face,hair,fn,ff=m.head(); hair=light(hair)
    for D in (face,hair):                         # the dark sticks where the drawn antennae stood
        for v in [v for v in D if v[1]<22 and v[0]>=73 or v[1]<16]: D.pop(v)
    # a lock comes from under the circlet and lies over the upper half of the ear; the lobe stays, a step darker
    for v,c in {(62,26):'3a2d5f',(61,27):'4a3c75',(62,27):'2d2343',(60,28):'4a3c75',(61,28):'3a2d5f',(62,28):'231839',(59,29):'4a3c75',(60,29):'3a2d5f',(61,29):'2d2343',(59,30):'3a2d5f',(60,30):'2d2343',(61,30):'191228',(58,31):'3a2d5f',(59,31):'231839',(60,31):'b5654f',(61,31):'db8465',(61,32):'c9785c'}.items():
        for D in (face,hair):
            if v in D: D[v]=H(c)
        if v not in face and v not in hair: hair[v]=H(c)
    return face,hair,fn,ff
if __name__=='__main__':
    import layers_mf as m, subprocess
    face,hair,fn,ff=m.head(); a={**hair,**ff,**face,**fn}; face,hair,fn,ff=head(); b={**hair,**ff,**face,**fn}
    pic(a).save('out/p1.png'); pic(b).save('out/p2.png'); subprocess.run(['python3','view.py','out/v1.png','12','out/p1.png:14,12,86,62','out/p2.png:14,12,86,62'])
