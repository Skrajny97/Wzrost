# glass_hint.py: patterns for the glass man: shards along curves, curved panes, a breast of panes round the heart; colours of the portrait
import math
from lib import *
from feather import bez
BLUE=[(0,'00031e'),(.12,'041445'),(.3,'1a2863'),(.46,'25367f'),(.6,'295ba8'),(.72,'3788ce'),(.84,'3a99de'),(.93,'48b7ec'),(1,'70dcf7')]
AMB=[(0,'512f22'),(.2,'8e4923'),(.4,'d6541d'),(.55,'f07845'),(.68,'f7a231'),(.8,'fdd046'),(.9,'ffea91'),(1,'fefbe1')]
RUBY=[(0,'240506'),(.2,'520810'),(.4,'7a172b'),(.58,'a21b28'),(.74,'cb1a38'),(.86,'e03138'),(.94,'e85f6d'),(1,'f9b0b4')]
VIO=[(0,'130206'),(.25,'391939'),(.5,'571c55'),(.7,'6f2d9c'),(.85,'8c2d97'),(1,'bb5aab')]
def shard(P,w,R=BLUE,lo=0,hi=1,edge='000113',clip=None,peak=.66,neck=.5,facet=.13,glint=True,power=1.0):
    """a long blade of glass along the curve P (root, bend, tip): two facets, the light growing towards the tip"""
    N=240; C=[bez(P,i/N) for i in range(N+1)]; L=[0]
    for a,b in zip(C,C[1:]): L.append(L[-1]+math.dist(a,b))
    xs=[c[0] for c in C]; ys=[c[1] for c in C]; out={}
    for y in range(max(0,int(min(ys)-w-2)),min(128,int(max(ys)+w+3))):
        for x in range(max(0,int(min(xs)-w-2)),min(128,int(max(xs)+w+3))):
            if clip and (x,y) not in clip: continue
            px,py=x+.5,y+.5; i=min(range(N+1),key=lambda i:(C[i][0]-px)**2+(C[i][1]-py)**2); u=L[i]/L[-1]; j=min(N-1,i); tx,ty=C[j+1][0]-C[j][0],C[j+1][1]-C[j][1]; n=math.hypot(tx,ty) or 1
            d=((px-C[i][0])*(-ty)+(py-C[i][1])*tx)/n; dist=math.hypot(px-C[i][0],py-C[i][1]); hw=w*(neck+(1-neck)*min(1,u/peak)) if u<=peak else w*max(0,1-((u-peak)/(1-peak))**1.1)
            hw=max(hw,.5)
            if dist<=hw+.12:
                t=lo+(hi-lo)*u**power; v=d/hw if hw else 0; t+=facet if v>.12 else -facet*.9 if v<-.35 else 0
                if glint and u>.55 and abs(v-.35)<.22: t+=.1
                out[x,y]=ramp(R,t)
    for v in {(x+a,y+b) for x,y in out for a,b in N4}-set(out):
        if 0<=v[0]<128 and 0<=v[1]<128 and (not clip or v in clip): out[v]=H(edge)
    return out
FAN=[(-3,57,3.0,.6),(34,50,3.0,.62),(21,60,3.0,.66),(37,56,3.6,.9),(3,66,3.7,.88),(30.4,64,3.8,.97),(9.4,71,3.9,.94),(24,71,4.0,1.0),(16.4,74,4.1,1.03)]
def cloak(p,R=(49.6,50),fan=FAN,scale=1.0,only=None):
    S=set()
    for a,l,w,h in fan:
        r=math.radians(a); m=math.radians(a*.72); l*=scale; tip=(R[0]-l*math.sin(r),R[1]+l*math.cos(r)); mid=(R[0]-l*.5*math.sin(m),R[1]+l*.5*math.cos(m)); q=(R[0]-a*.05,R[1])
        for v,c in shard((q,mid,tip),w,hi=h,lo=0 if h>.7 else -.06,clip=only,power=1.12,peak=.8,neck=.42).items(): p[v]=c; S.add(v)
    return S
def crown(p,dx=0,dy=0):
    """six shards standing on the brow band: two ruby ones leaning back, amber, white gold; the front but one is the tallest"""
    S=set()
    for b,t,w,R,lo,hi,e in (((61.6,29),(54.4,18.6),2.1,RUBY,.4,.92,'240506'),((63.6,26.6),(57.4,11.4),2.4,RUBY,.45,1.0,'2b0b10'),((77,25.6),(78.6,14),1.7,AMB,.5,.95,'43241c'),((66.6,25.6),(63.4,8),2.3,AMB,.3,.88,'43241c'),((69.8,25.4),(68.6,5.4),2.4,AMB,.42,.95,'43241c'),((73.7,25.4),(74.4,1.8),2.8,AMB,.56,1.0,'43241c')):
        m=((b[0]+t[0])/2+(t[0]-b[0])*.04,(b[1]+t[1])/2)
        for v,c in shard((b,m,t),w,R,lo,hi,e,peak=.42,neck=.95,facet=.12).items():
            if v[1]<=27 or R is RUBY: p[v]=c; S.add(v)
    return {(x+dx,y+dy) for x,y in S}
def lames(p):
    """four curved ruby panes, one over the other like the scales of a wing case, from the neck down over the upper arm, a bronze lead line between them"""
    L=[[(64.4,46),(63,51.6),(58.6,53.6),(52,53.4),(48.4,52),(48.4,47)],[(66,42),(65.4,47),(61,49.8),(54,49.8),(48.4,48.6),(49,43)],[(67,38),(66.6,42.6),(62.4,45.8),(55,45.8),(49.4,44.6),(51,39.4),(56,37)],[(65.6,34.6),(67,38.6),(63,41.6),(57,41.8),(51.4,40.4),(53.6,36.6),(58.6,33.8)]]
    S=set()
    for i,P in enumerate(L):
        A=poly(P); y1={}; y0={}
        for x,y in A: y1[x]=max(y1.get(x,0),y); y0[x]=min(y0.get(x,999),y)
        for x,y in A:
            u=(x-48)/19; d=y1[x]-y; p[x,y]=H('240506') if d==0 else ramp(RUBY,max(.12,.80-.085*(5-d if d<5 else 0)-abs(u-.42)*.62-(3-i)*.05+(.26 if i==3 and .3<u<.6 and y<38 else .12 if .3<u<.56 and d>2 else 0)))
        for x in y1:
            if (x,y1[x]+1) not in S and i<3: pass
        S|=A
    for x,y in S:
        if any((x+a,y+b) not in S for a,b in ((-1,0),(0,1))): p[x,y]=H('240506')
    return S
SEEDS=[(68.4,45.4),(74.8,45.6),(65,51),(70.6,52),(76.8,51.4),(66.4,56.6),(73.6,58.2),(63.6,61.6),(69.4,62.6),(75.4,63.6)]
def breast(p,A=None,heart=(72.6,49.6)):
    """irregular flat panes of amber glass, lit from the heart: white gold there, amber, orange and ruby farther off"""
    A=A or poly([(66,42.6),(71,42),(76,43.4),(78,46),(78.4,51),(77.4,57),(76.2,62),(75.6,65.4),(63.4,65.4),(62,60),(62.6,53),(65.4,47)]); cell={}
    for x,y in A: cell[x,y]=min(range(len(SEEDS)),key=lambda i:math.hypot(x+.5-SEEDS[i][0],(y+.5-SEEDS[i][1])*1.05))
    for v in A:
        i=cell[v]; sx,sy=SEEDS[i]; D=math.hypot(sx-heart[0],(sy-heart[1])*.9); d=math.hypot(v[0]+.5-heart[0],(v[1]+.5-heart[1])*.9); t=1.02-.030*D-.024*d+(.05 if (v[0]-sx)+(v[1]-sy)<-1.5 else -.05 if (v[0]-sx)+(v[1]-sy)>2.5 else 0)
        lead=any((v[0]+a,v[1]+b) in A and cell[v[0]+a,v[1]+b]>i for a,b in ((1,0),(0,1),(-1,0),(0,-1)))
        p[v]=(H('8e4923') if D<5 else H('733b15') if D<9 else H('43241c')) if lead else ramp(AMB if t>.36 else RUBY,max(.2,t) if t>.36 else .5)
    for x,y in A:
        if any((x+a,y+b) not in A for a,b in N4) and x<70: p[x,y]=H('2b0b10')
    return A
def face(p,src=None):
    """the lower half of the accepted face (Gniew A) as the pattern of jaw, mouth and neck; over it the half-mask that closes round the back of the head"""
    g=Image.open('gniewA.png').convert('RGBA').load(); J=poly([(65.4,33),(77,33),(77,41),(72.4,44.6),(65.4,38.6)])
    for v in J:
        c=g[v]
        if c[3] and c[0]>c[2]+14 and not (c[0]>225 and c[1]>190): p[v]=c
        elif c[3] and v[0]<76 and v[1]<40: p[v]=H('c98a66')
    B=poly([(61.4,27),(67,26),(67.6,33),(66.4,38),(63.4,38.4),(61.6,34)])
    for x,y in B: p[x,y]=ramp(RUBY,.62-(y-27)*.035-(.2 if (x+y*2)%7==0 else 0)+(.12 if x in (63,64) else 0))
    M=poly([(64.6,25.6),(77.4,25.6),(77.8,30),(78.4,33.4),(75,35),(70,34.4),(66,33.4)])
    for x,y in M: t=.8-abs(x-72)*.05-(y-26)*.02; p[x,y]=ramp(AMB if (x-64)%5>2 and y<30 or x>75 else RUBY,t)
    for v in seg([(65,29),(70,28),(74,29.4),(77,28.6)])+seg([(66,34),(70,35),(74.6,35)])+[(69,31),(75,31)]: p[v]=H('240506')
    for v,h in {(70,30):'43241c',(71,30):'ffffff',(72,30):'ffffff',(73,30):'ffffff',(74,30):'fefbe1',(71,31):'fefbe1',(72,31):'fdd046',(73,31):'f7a231'}.items(): p[v]=H(h)
    for v in poly([(66,40),(70,42.4),(75,42),(75.4,44),(68,44),(64,42)]): p[v]=H('221417')
    return J|B|M
