# walk.py: the walk of the goddess of death put together as his: legs, near arm and far arm are PixelLab's own pictures of one walk (even skeleton, skel.py); head, trunk with beads, bandages, robe and rope, the coat with its fire,
# the long hair and the rope ends are one drawing each, cut from the first frame, that only shifts, leans or sways
import math
import layers as L, arms as A, legs as G, fore as E
from arms import *
from legs import comps,even
from calm import calm,rect
COS=lambda k,l=0:math.cos(math.pi*(k-l)/4); AWAY=lambda k,l=0:.5+.5*math.cos(math.pi*(k-l)/2)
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
        for x in range(min(X)-7,max(X)+8):
            v=(x-round(f(x,y)[0]),y)
            if v in S: a[x,y]=S[v]
    X=[x for x,_ in a]; out={}
    for x in range(min(X),max(X)+1):
        for y in range(min(Y)-7,max(Y)+8):
            v=(x,y-round(f(x,y)[1]))
            if v in a: out[x,y]=a[v]
    return out
# ---------------------------------------------------------------- near arm
def near_arm(k):
    n=PIC[k]; S,b=A.near(n); lo=max(y for _,y in b); Y=sorted({y for _,y in b})
    if n<4:                                       # the edges of the bandage without bumps: the middle of five rows
        l={y:min(x for x,yy in b if yy==y) for y in Y}; r={y:max(x for x,yy in b if yy==y) for y in Y}; med=lambda D,y:sorted(D[q] for q in range(min(max(y-2,Y[0]),Y[-1]-4),min(max(y-2,Y[0]),Y[-1]-4)+5))[2]
        b={(x,y):b.get((x,y),HX('afaa9f')) for y in Y for x in range(med(l,y),med(r,y)+1) if (x,y) not in S or y>Y[0]+1}
    else: b={v:c for v,c in b.items() if sum((v[0]+a,v[1]+c_) in b or (v[0]+a,v[1]+c_) in S for a,c_ in N4)>=2}
    S={v:c for v,c in S.items() if v not in b and v[1]<=Y[0]+1}
    edge={v for v in S if H6(S[v]) in ('5c3629','4a2c1e','6d4a38') and any((v[0]+a,v[1]+c) not in S and (v[0]+a,v[1]+c) not in b for a,c in N4)}
    G_=comps(set(S)-edge|set(b),N4)[0]; S={v:c for v,c in S.items() if v in G_}; im=frame(A.ARMS,n).load(); stop=set()
    Y=sorted({y for _,y in S}); R={y:max(x for x,yy in S if yy==y) for y in Y}; Q={y:min(x for x,yy in S if yy==y) for y in Y}       # the outer edges of the arm without bumps lower than three rows
    op=lambda D,a,b:(lambda e:{y:b(e[q] for q in (y-2,y-1,y) if q in e) for y in D})({y:a(D[q] for q in (y,y+1,y+2) if q in D) for y in D}); R1=op(R,min,max); Q1=op(Q,max,min)
    for x,y in list(S):
        if x>R1[y] and y>48 or x<Q1[y]: S.pop((x,y))
    for x,y in S:                               # towards the breast there is no line: skin meets skin
        for a,c in N4:
            v=(x+a,y+c)
            if v not in S and v not in b and (A.green(im[v]) and y<=47 or (v[1]<48 and x>=60 and im[v][3] and lum(im[v])>50)): stop.add(v)
    o=dict(S); o.update(E.strips(n,b)); o=lined(o,stop); dx,dy=A.AT[n]
    for (x,y),c in A.HAND.items(): o[x+dx,y+dy]=c
    return o
# ---------------------------------------------------------------- far arm (pictures 1 and 2) and the front line of the robe (all)
FAR={1:[(80,40),(87,46),(99,70),(99,84),(90,84),(87,73),(82,68.6),(80,62)],2:[(80,39),(86,46),(92,62),(96,72),(96,84),(86,84),(84,70.6),(81.6,67),(80,62)],3:[(80,38),(86,44),(86,54),(82,58),(81.6,62),(80,62)],4:[(80,39),(86,45),(86,55),(82,59),(81.6,63),(80,63)],5:[(80,40),(86,46),(86,56),(82,60),(81.6,64),(80,64)]}
def far_arm(k):
    n=PIC[k]; p=frame(A.ARMS,n).load(); o={}
    for v in poly(FAR[n]):
        c=p[v]
        if not c[3]: continue
        if v[1]>=66 and c[2]>c[0]+3 and lum(c)>24: continue
        o[v]=c
    for _ in range(2):                            # the halo outside the dark line
        for v in [v for v in o if not H6(o[v]) in SK and lum(o[v])>36 and any((v[0]+a,v[1]+b) not in o and not p[v[0]+a,v[1]+b][3] for a,b in N4)]: o.pop(v)
    o={v:o[v] for v in comps(o)[0]}
    for v,c in list(o.items()):
        if H6(c)=='905b53': o[v]=HX('88624d')
        if H6(c) in SK or H6(c)=='905b53': continue
        if c[2]>c[0]+3: o[v]=cloth(c) if lum(c)<60 else HX('090909')
        elif red(c)>16 and lum(c)<60: o[v]=HX('4a2c1e')          # crimson specks in the shade of the hand
    o=even(o)
    for v in [v for v in o if any((v[0]+a,v[1]+b) not in o and not p[v[0]+a,v[1]+b][3] for a,b in N4) and lum(o[v])<50]: o[v]=LINE
    return lined(o,{v for v in [(x,y) for x in range(128) for y in range(128)] if p[v][3]})
# ---------------------------------------------------------------- one drawing each
def pure(S):
    """no skin colour in the coat: the few brownish points between cloth and fire go to one of the two"""
    o=dict(S)
    for (x,y),c in S.items():
        if red(c)>24 and c[1]>52: n=sum(red(S.get((x+a,y+b),(0,)*4))>40 and S.get((x+a,y+b),(0,)*4)[1]<50 for a,b in N8); o[x,y]=HX('821c28' if n>=2 else '999589')
    return o
HAIR0=dict(L.HAIR); COAT={v:L.COAT[v] for v in comps(L.COAT)[0]}; COAT=pure(COAT); TRUNK=dict(L.TRUNK); HEAD=dict(L.HEAD); ENDS=dict(L.ENDS)
TAIL={v:c for v,c in ENDS.items() if v[0]<=75 and not (v[0]<=71 and v[1]<=76)}; PAIR={(152-x,y-1):c for (x,y),c in TAIL.items()}      # the rope's two ends: the one PixelLab drew under the knot, and the same one turned over at the front edge, where the drawing had only two thin lines
TRUNK[79,65]=LINE; TRUNK[79,64]=HX('212123')
class _P(dict):
    __missing__=lambda s,v:(0,0,0,0)
_t=_P(TRUNK); calm(_t,rect(60,62,80,72)); calm(_t,rect(60,38,80,50)); TRUNK=dict(_t); _t=_P(TAIL); calm(_t,set(TAIL)); TAIL=dict(_t); PAIR={(152-x,y-1):c for (x,y),c in TAIL.items()}
CAP={v for v in TRUNK if v[0]<61 and v[1]<54 or v[0]<63 and v[1]<44}; [TRUNK.pop(v) for v in CAP]      # the back of the shoulder's cap: the arm brings its own
for v in [v for v in TRUNK if v[0]<=67 and 52<v[1]<63 and TRUNK[v][2]>TRUNK[v][0]+1 and lum(TRUNK[v])<125]: TRUNK[v]=HX('0c0a0d')      # a strand's light beside the waist
def under(M):
    """the hair goes on a little behind the shoulder, the neck and the breast, so that no light shows between them when it waves"""
    o=dict(M); B=set(TRUNK)|set(HEAD)|CAP
    for _ in range(5):
        for v in [(x+a,y+b) for x,y in o for a,b in N4]:
            if v in B and v not in o and v[1]<62: o[v]=HX('0c0a0d')
    return o
HAIR=under(HAIR0)
def hair(k):
    """the long hair in one slow wave from the crown to the tips: whole rows, the lower the more and the later; the curl at the end rises and falls a little"""
    def f(x,y):
        s=max(0,min(1.06,(y-26)/48)); dx=2.7*s**1.25*math.sin(math.pi*k/4-2.5*s+.7); u=max(0,min(1,(52-x)/24))*s; return dx,1.3*u*math.sin(math.pi*k/4-3.4*s+.2)
    o=flow(HAIR,f)
    for g in comps(o,N4)[1:]:                      # what hangs on by a corner only
        if len(g)<=2 or not any((x+a,y+b) in o and (x+a,y+b) not in g for x,y in g for a,b in N8):
            for v in g: o.pop(v)
    return o
HIP=(66,70)
def rim(S):
    """the fire of the coat in one piece, and its tongues with their crimson rim all along"""
    S={v:S[v] for v in comps(S)[0]}; cloth_=lambda v:lum(S.get(v,(0,)*4))>58 and red(S.get(v,(0,)*4))<26
    for v in [(x,y) for (x,y),c in S.items() if y<92 and lum(c)<12 and (x,y-1) not in S and not any(cloth_((x+a,y+b)) for a,b in N8)]: S.pop(v)
    for x,y in [(x,y-1) for x,y in S if y<100 and x<50 and not any((x,y-j) in S for j in (1,2,3)) and (x-1,y-1) in S and (x+1,y-1) in S]: S[x,y]=HX('821c28') if red(S[x,y+1])>40 else LINE
    out=dict(S)
    for (x,y),c in S.items():
        if y<=82 or x>=62-(y-82)*.2 or red(c)>40 or lum(c)>58: continue
        if all((x+a,y+b) in S for a,b in N4): continue
        if sum(lum(S.get((x+a,y+b),(0,)*4))>58 and red(S.get((x+a,y+b),(0,)*4))<26 for a,b in N8)>1: continue
        out[x,y]=HX('a01e30' if (x-1,y) not in S or (x,y+1) not in S else '821c28')
    return out
def coat(k):
    def f(x,y):
        dx,dy=x-HIP[0],y-HIP[1]; r=math.hypot(dx,dy)
        if r<5: return 0,0
        u=min(1,r/55); t=.105*(AWAY(k,.6*u)-.5); w=1.2*max(0,(u-.35)/.65)**1.3*math.sin(math.pi*k/4-2.4*u)       # away when the legs are apart, back when they pass; the fire follows a little later and breathes once a cycle
        return -t*max(0,dy)-w*.5,t*min(0,dx)+w
    return rim(flow(COAT,f))
R0={y:max([x for x,yy in PAIR if yy==y] or [82]) for y in range(66,92)}
def ends(k,leg):
    """the rope ends lie on the front of the trousers and go with its edge, each as one piece that leans from the knot"""
    E_={y:max([x for x,yy in leg if yy==y+RISE[k]] or [81]) for y in range(66,92)}; w=lambda y:max(0,min(1,(y-69)/9)); g=min(E_[y]-1-R0[y] for y in range(78,84))-(2 if k==7 else 0); top=min(0,min(E_[y]-R0[y] for y in range(69,74)))
    f=lambda y:min(round(top+(g-top)*w(y)),E_[y]-(y>73)-R0[y]); out={(x+f(y),y):c for (x,y),c in PAIR.items()}; out.update({(x+round(max(-2,min(2,.35*g))*w(y)),y):c for (x,y),c in TAIL.items()}); return out
v_in=lambda v,P: v in poly(P)
def boots_shared(S,k):
    """the far foot comes down on its heel in the same drawing as the near one four pictures before; where the near foot passes the far one, each is the clear drawing of the picture beside it, moved as one piece"""
    if k==4:
        a=G.legs(0); A0={v:c for v,c in a.items() if v in poly([(81,116.6),(90,115.6),(93,117),(99,117.6),(99,124),(81,124)])}; S={v:c for v,c in S.items() if not (v[1]>=116 and v[0]>=77)}; S.update({(x-2,y):c for (x,y),c in A0.items()}); return S
    if k==6:
        P3={(x-2,y):c for (x,y),c in G.legs(2).items() if y>=116 and v_in((x,y),[(57,115.6),(68,115.6),(70,118.6),(74,120),(74,124),(57,124)])}; P8={(x-12,y-3):c for (x,y),c in G.legs(7).items() if v_in((x,y),G.BOOTS[8][1]) and (y>=112 or x<79)}
        S={v:c for v,c in S.items() if not (v[1]>=113 and v[0]<=72 and not (v[0]>=67 and v[1]<=114))}
        for y in range(111,117):                   # the ankle of the standing foot, in the shade of the near one
            for x in range(58,66): S.setdefault((x,y),HX('0e0e10')) if x>58 else S.setdefault((x,y),LINE)
        S.update(P3); S.update(P8)
        return S
    return S
def frame_(k,out=None):
    dy=RISE[k]; C={}
    def lay(n,S):
        if out is not None: out[n]=S
        for v,c in S.items():
            if 0<=v[0]<128 and 0<=v[1]<128 and c[3]: C[v]=c
    leg=boots_shared(G.legs(k),k)
    lay('hair',move(hair(k),0,dy)); lay('far arm',far_arm(k)); lay('legs',leg); lay('coat',move(coat(k),0,dy)); lay('ends',move({v:c for v,c in ends(k,leg).items() if not (PIC[k]>3 and v[0]<=76 and v[1]>74)},0,dy)); lay('trunk',move(TRUNK,0,dy)); lay('near arm',near_arm(k)); lay('head',move(HEAD,0,dy))
    hairs=set(out['hair']) if out else set(move(hair(k),0,dy)); fire=lambda v,c:red(c)>24 and v[0]<62 and v[1]>78 and c[1]<60
    for x,y in [v for v in C if v[1]-dy>40 and (lum(C[v])>50 or lum(C[v])>26 and v[0]>=70) and not fire(v,C[v]) and not (v in hairs and v[0]<62 and abs(C[v][0]-C[v][2])<12 and lum(C[v])<126)]:       # cloth, rope and skin on the outer edge stand on the dark line
        for a,b in N4:
            if (x+a,y+b) not in C and 0<=x+a<128: C[x+a,y+b]=LINE
    for v in [v for v in C if 12<=lum(C[v])<46 and red(C[v])<24 and any((v[0]+a,v[1]+b) not in C for a,b in N4)]: C[v]=HX('060607') if v in hairs or v[1]-dy<40 else LINE      # the line closed all round
    for g in comps({(x,y) for x in range(-1,129) for y in range(-1,129)}-set(C),N4)[1:]:          # pinholes between the layers
        if len(g)<=3:
            for v in g: C[v]=sorted([C[v[0]+a,v[1]+b] for a,b in N4 if (v[0]+a,v[1]+b) in C],key=lum)[0]
    im=Image.new('RGBA',(128,128),CL); q=im.load()
    for v,c in C.items(): q[v]=c
    return im
LAYERS=('hair','far arm','legs','coat','ends','trunk','near arm','head')
if __name__=='__main__':                          # walk.py [folder]: the sheet of the game and every layer whole, also where another one covers it
    import sys; from where import N; from first import first
    def sheet(F,f): o=Image.new('RGBA',(1024,128),CL); [o.paste(x,(128*k,0)) for k,x in enumerate(F)]; o.save(f,optimize=True); print(f)
    out=sys.argv[1]+'/' if len(sys.argv)>1 else ''; O=[{} for _ in range(8)]; sheet([frame_(k,O[k]) for k in range(8)],(out or N+'finals/')+'smierc-ona-chod-gra.png')
    for n in LAYERS:
        F=[]
        for k in range(8):
            im=Image.new('RGBA',(128,128),CL); q=im.load()
            for v,c in O[k][n].items():
                if 0<=v[0]<128 and 0<=v[1]<128: q[v]=c
            F.append(im)
        sheet(F,(out or N+'layers/')+n.replace(' ','-')+'-8.png')
    first().save((out or N+'layers/')+'start.png',optimize=True)      # the first frame in its final colours
