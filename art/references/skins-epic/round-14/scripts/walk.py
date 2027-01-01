# walk.py: the walk of the god of death put together. Legs, near arm and far arm are PixelLab's own pictures of the walk (even skeleton, skel.py); head, trunk with beads, robe and rope, the coat with its fire,
# the mane and the rope ends are one drawing each, cut from the first frame, that only shifts, leans or sways
import math
import layers as L, arms as A, legs as G, fore as E
from dark import *
from parts import poly,K,CL,N4,N8,p as P0
from legs import comps,even,LINE,RISE
COS=lambda k,l=0:math.cos(math.pi*(k-l)/4); AWAY=lambda k,l=0:.5+.5*math.cos(math.pi*(k-l)/2)
FARS='walk-coded-2-1277050251'; PIC=(1,2,3,4,5,4,3,2)       # there and back the arms pass the same five pictures
def move(S,dx,dy): return {(x+dx,y+dy):c for (x,y),c in S.items()}
def lined(S,stop=()):
    """one dark line round a drawing, only where it has none of its own"""
    o=dict(S)
    for x,y in S:
        if lum(S[x,y])<12: continue
        for a,b in N4:
            v=(x+a,y+b)
            if v not in S and v not in stop: o.setdefault(v,LINE)
    return o
def flow(S,f):
    """every place takes the pixel carried there, f(x, y) -> (dx, dy): first whole rows, then whole columns, so that no line tears"""
    X=[x for x,_ in S]; Y=[y for _,y in S]; a={}
    for y in range(min(Y),max(Y)+1):
        for x in range(min(X)-6,max(X)+7):
            v=(x-round(f(x,y)[0]),y)
            if v in S: a[x,y]=S[v]
    X=[x for x,_ in a]; out={}
    for x in range(min(X),max(X)+1):
        for y in range(min(Y)-6,max(Y)+7):
            v=(x,y-round(f(x,y)[1]))
            if v in a: out[x,y]=a[v]
    return out
# ---------------------------------------------------------------- near arm
def trim(n,S,b):
    """PixelLab's fist goes (the one of the first frame comes in its place), the edges of the bandage without bumps"""
    top={1:72,2:72,3:70,4:68,5:66}[n]; S={v:c for v,c in S.items() if not (v[1]>=top and v[0]>=(0 if n<4 else 66))}
    if n<4:
        Y=sorted({y for _,y in b}); l={y:min(x for x,yy in b if yy==y) for y in Y}; r={y:max(x for x,yy in b if yy==y) for y in Y}; med=lambda D,y:sorted(D[q] for q in range(min(max(y-2,Y[0]),Y[-1]-4),min(max(y-2,Y[0]),Y[-1]-4)+5))[2]      # the middle of five rows, also at both ends
        b={(x,y):b.get((x,y),HX('afaa9f')) for y in Y for x in range(med(l,y),med(r,y)+1) if (x,y) not in S}
    else: b={v:c for v,c in b.items() if sum((v[0]+a,v[1]+c_) in b or (v[0]+a,v[1]+c_) in S for a,c_ in N4)>=2}
    return S,b
def near_arm(k):
    n=PIC[k]; S,b=trim(n,*A.near(n)); edge={v for v in S if H6(S[v]) in ('5c3629','4a2c1e') and any((v[0]+a,v[1]+c) not in S and (v[0]+a,v[1]+c) not in b for a,c in N4)}
    S={v:c for v,c in S.items() if v not in edge}; im=frame(A.ARMS,n).load(); stop=set()
    for x,y in S:                               # towards the breast there is no line: skin meets skin
        for a,c in N4:
            v=(x+a,y+c)
            if v not in S and v not in b and (A.green(im[v]) or (v[1]<46 and im[v][3] and lum(im[v])>50)): stop.add(v)
    o=dict(S); o.update(E.strips(n,b)); o=lined(o,stop); dx,dy=E.AT[n]
    for (x,y),c in E.FIST.items(): o[x+dx,y+dy]=c
    return o
# ---------------------------------------------------------------- far arm
FAR={1:[(80,34),(87,36),(108,62),(108,82),(94,82),(88,70),(84,67),(79.6,58)],2:[(80,33),(86,35),(98,58),(101,82),(87,82),(83,67),(80,66.6)],3:[(80,32),(84.6,34),(85,50),(88,58),(87.6,66),(90,82),(85,82),(81.6,70),(80,65)]}
SHOULDER={**{y:80 for y in range(38,54)},**{y:81 for y in range(41,47)}}      # swung back the far arm is hidden, only the far shoulder stands out in front of the breast: its dark line, as in PixelLab's pictures 4 to 6
def far_arm(k):
    n=PIC[k]
    if n not in FAR:
        p=frame(FARS,k+1).load(); dy=RISE[k]; o={}
        for y,e in SHOULDER.items():
            if e>80: c=p[80,y+dy]; o[80,y+dy]=c if c[3] and lum(c)<45 and c[2]<=c[0]+3 else HX('1b1a1c')
            o[e,y+dy]=LINE
        return o
    p=frame(FARS,n).load(); o={}
    for v in poly(FAR[n]):
        c=p[v]
        if not c[3]: continue
        if v[1]>=66 and c[2]>c[0]+3 and lum(c)>24: continue
        o[v]=c
    for _ in range(2):                            # the halo outside the dark line
        for v in [v for v in o if not H6(o[v]) in A.SK and lum(o[v])>36 and any((v[0]+a,v[1]+b) not in o and not p[v[0]+a,v[1]+b][3] for a,b in N4)]: o.pop(v)
    o={v:o[v] for v in comps(o)[0]}
    for v,c in list(o.items()):
        if H6(c) in A.SK: continue
        if c[2]>c[0]+3: o[v]=cloth(c) if lum(c)<60 else HX('090909')
    o=even(o)
    for v in [v for v in o if any((v[0]+a,v[1]+b) not in o and not p[v[0]+a,v[1]+b][3] for a,b in N4) and lum(o[v])<50]: o[v]=LINE
    return lined(o,{v for v in [(x,y) for x in range(128) for y in range(128)] if p[v][3]})
# ---------------------------------------------------------------- one drawing each
MANE=dict(L.M); COAT=L.cloth(); ENDS=L.hanging(); TRUNK=L.trunk(); HEAD=dict(L.HEAD)
for y in range(41,70):                            # the front edge of the robe and of the rope: one dark line (behind it comes the far sleeve)
    if (80,y) in TRUNK: TRUNK[80,y]=LINE
for v,c in (((62,40),'eab087'),((61,35),'1d0f0f'),((79,65),'030304')): TRUNK[v]=HX(c)      # two pinholes of the drawing; the left end of the sleeve's hem
STRAND={v:c for v,c in ENDS.items() if v[0]>=79 and not (v[0]>=81 and v[1]<=72)}; TAIL1={v:c for v,c in ENDS.items() if 66<=v[0]<74}; TAIL2={v:c for v,c in ENDS.items() if 74<=v[0]<79}
ROOT=(66,24)
def under(M):
    """the mane goes on a little behind the shoulder and the neck, so that no light shows between them when it waves"""
    o=dict(M); B={v for v in L.TR}|set(L.ARM)|set(HEAD)
    for _ in range(4):
        for v in [(x+a,y+b) for x,y in o for a,b in N4]:
            if v in B and v not in o and v[1]<58: o[v]=HX('060101')
    return o
def mane(k):
    def f(x,y):
        dx,dy=x-ROOT[0],y-ROOT[1]; r=math.hypot(dx,dy)
        if r<8: return 0,0
        u=min(1,(r-8)/34); a=3.0*u**1.2*math.sin(math.pi*k/4-u*2.6+.9); return -dy/r*a*.55,dx/r*a
    o=flow(MANE2,f)
    for g in comps(o)[1:]:                       # no hair that has lost its strand
        for v in g: o.pop(v)
    return o
HIP=(64,69)
def coat(k):
    def f(x,y):
        dx,dy=x-HIP[0],y-HIP[1]; r=math.hypot(dx,dy)
        if r<5: return 0,0
        u=min(1,r/55); t=.105*(AWAY(k,.6*u)-.5); w=1.2*max(0,(u-.35)/.65)**1.3*math.sin(math.pi*k/4-2.4*u)       # away when the legs are apart, back when they pass; the fire follows a little later and breathes once a cycle
        return -t*max(0,dy)-w*.5,t*min(0,dx)+w
    return flow(COAT,f)
R0={y:max(x for x,yy in STRAND if yy==y) for y in range(69,87)}
def hang(k,leg):
    """how far the strand and the two rope ends lean in this picture: they lie on the front of the trousers and go with its edge"""
    e=lambda y:(lambda X:sum(X)/len(X))([max([x for x,yy in leg if yy==q+RISE[k]] or [80]) for q in range(y-1,y+2)]); D=[e(y)-(y>72)-(R0[min(86,y)]) for y in (71,78,85)]
    def f(y): t=max(0,min(1.99,(y-71)/7)); i=int(t); return D[i]+(D[i+1]-D[i])*(t-i)
    return f
def ends(k,leg):
    """the strand first, then the two rope ends, each with a dark gap to the next"""
    f=hang(k,leg); w=lambda y:max(0,min(1,(y-67)/5)); E_={y:max([x for x,yy in leg if yy==y+RISE[k]] or [80]) for y in range(66,90)}; out={(x+min(round(f(y)),E_[y]-(y>72)-R0[min(86,y)]),y):c for (x,y),c in STRAND.items()}; left={}
    for x,y in out: left[y]=min(left.get(y,99),x)
    for S,a,gap in ((TAIL2,.55,3),(TAIL1,.3,2)):
        R={}
        for x,y in S: R[y]=max(R.get(y,0),x)
        g=min([a*f(85)]+[left[y]-gap-R[y] for y in R if y in left and y>=73]); o={(x+round(g*w(y)),y):c for (x,y),c in S.items()}
        for x,y in o: left[y]=min(left.get(y,99),x)
        out={**o,**out}
    return out
def frame14(k,out=None):
    dy=RISE[k]; C={}
    def lay(n,S):
        if out is not None: out[n]=S
        for v,c in S.items():
            if 0<=v[0]<128 and 0<=v[1]<128 and c[3]: C[v]=c
    lay('mane',move(mane(k),0,dy)); lay('far arm',far_arm(k)); leg=G.legs(k); lay('legs',leg); lay('coat',move(coat(k),0,dy)); lay('ends',move(ends(k,leg),0,dy)); lay('trunk',move(TRUNK,0,dy)); lay('near arm',near_arm(k)); lay('head',move(HEAD,0,dy))
    for v in [v for v in C if A.isskin(C[v]) and 33<=v[1]-dy<=42 and 57<=v[0]<=63]:        # no lone dark point where the shoulder meets the breast
        N=[C[v[0]+a,v[1]+b] for a,b in N8 if (v[0]+a,v[1]+b) in C and A.isskin(C[v[0]+a,v[1]+b])]
        if len(N)>=5 and sum(lum(n)>lum(C[v])+12 for n in N)>=len(N)-1: C[v]=sorted(N,key=lum)[len(N)//2]
    fire=lambda c:red(c)>24
    for x,y in [v for v in C if v[1]-dy>36 and (lum(C[v])>50 or lum(C[v])>26 and v[0]>=70) and not (fire(C[v]) and v[0]<62 and v[1]>76 and C[v][1]<60)]:       # cloth, rope and skin on the outer edge stand on the dark line
        for a,b in N4:
            if (x+a,y+b) not in C and 0<=x+a<128: C[x+a,y+b]=LINE
    for g in comps({(x,y) for x in range(-1,129) for y in range(-1,129)}-set(C),N4)[1:]:          # pinholes between the layers
        if len(g)<=3:
            for v in g: C[v]=sorted([C[v[0]+a,v[1]+b] for a,b in N4 if (v[0]+a,v[1]+b) in C],key=lum)[0]
    im=Image.new('RGBA',(128,128),CL); q=im.load()
    for v,c in C.items(): q[v]=c
    return im
L.TR=TRUNK; MANE2=under(MANE)
LAYERS=('mane','far arm','legs','coat','ends','trunk','near arm','head')
if __name__=='__main__':                          # walk.py [folder]: the sheet of the game and every layer whole, also where another one covers it
    import sys; from where import N
    def sheet(F,f): o=Image.new('RGBA',(1024,128),CL); [o.paste(x,(128*k,0)) for k,x in enumerate(F)]; o.save(f,optimize=True); print(f)
    out=sys.argv[1]+'/' if len(sys.argv)>1 else ''; O=[{} for _ in range(8)]; sheet([frame14(k,O[k]) for k in range(8)],(out or N+'finals/')+'smierc-on-chod-gra.png')
    for n in LAYERS:
        F=[]
        for k in range(8):
            im=Image.new('RGBA',(128,128),CL); q=im.load()
            for v,c in O[k][n].items():
                if 0<=v[0]<128 and 0<=v[1]<128: q[v]=c
            F.append(im)
        sheet(F,(out or N+'layers/')+n.replace(' ','-')+'-8.png')
    from parts import im as first; first.save((out or N+'layers/')+'start.png',optimize=True)      # the first frame in its final colours
