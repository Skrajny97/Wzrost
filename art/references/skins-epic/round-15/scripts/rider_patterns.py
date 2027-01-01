# rider_patterns.py: two patterns of her riding for PixelLab, at the riders' own size (96 x 104, her eye on 45, 32, the saddle on 42, 67): her own head, hair and trunk from the walk made smaller, his accepted seat (leg, boot, coat), her arm bent to the reins;
# a: hair and coat fall down behind her as in the walk; b: both stream back in the wind of the ride
import math
import walk as W
from first import *
from where import R
S=.84; EYE0,EYE=(76.0,31.0),(45.5,32.5)
def votes(D,f,box,need=.45,n=6,light=1.2):
    """D: a drawing {place: colour}; f(u, v): the point of the small picture -> the point of the drawing; every place takes the colour that fills most of it"""
    o={}
    for y in range(box[1],box[3]):
        for x in range(box[0],box[2]):
            C={}
            for i in range(n):
                for j in range(n):
                    a,b=f(x+(i+.5)/n,y+(j+.5)/n); c=D.get((math.floor(a),math.floor(b)))
                    if c: C[c]=C.get(c,0)+1
            if sum(C.values())>=need*n*n: o[x,y]=max(C,key=lambda c:C[c]*(light if lum(c)>150 else 1))
    return o
small=lambda D,s=S,box=(0,0,96,104):votes(D,lambda u,v:(EYE0[0]+(u-EYE[0])/s,EYE0[1]+(v-EYE[1])/s),box)
def turned(D,p0,p1,deg,s=S,box=(0,0,96,104)):
    """D made smaller, its point p0 laid on p1, turned by deg (to the back and up when positive)"""
    a=math.radians(deg); c,s_=math.cos(a),math.sin(a)
    def f(u,v): dx,dy=(u-p1[0])/s,(v-p1[1])/s; return p0[0]+dx*c+dy*s_,p0[1]-dx*s_+dy*c
    return votes(D,f,box)
rider=lambda n:Image.open(R+f'src/client/art/riders/skin-{n}.png').convert('RGBA')
HIS=Image.open(R+'art/references/skins-epic/round-14/finals/smierc-on-jezdziec-1-gra.png').convert('RGBA'); h=HIS.load()
def his(box,keep): return {(x,y):h[x,y] for y in range(box[1],box[3]) for x in range(box[0],box[2]) if h[x,y][3] and keep(x,y,h[x,y])}
LEG0=his((34,60,96,104),lambda x,y,c:not(lum(c)>58 and red(c)<26) and not (y<72 and x<38) and not (x<44 and y>72))
LEG=votes(LEG0,lambda u,v:(58+(u-57)/.9,93.6+(v-93.6)/(.95 if v>74 else .97)),(30,58,96,104),need=.4,light=1)            # a woman's leg, a little slimmer
TIES=his((42,61,52,72),lambda x,y,c:lum(c)>58 and red(c)<26)
COAT_=his((0,58,44,104),lambda x,y,c:x<=42-(y-60)*.45 and not (y<62 and lum(c)<58))
def limb(D,S0,E0,W0,S1,E1,W1,n=6):
    """the arm of the first frame with new joints (votes): upper arm and forearm each turned whole"""
    ang=lambda p,q:math.atan2(q[1]-p[1],q[0]-p[0]); V={}; ru,rf=ang(S1,E1)-ang(S0,E0),ang(E1,W1)-ang(E0,W0); su,sf=math.dist(S1,E1)/math.dist(S0,E0),math.dist(E1,W1)/math.dist(E0,W0)
    def rot(p,c,r,t,sl,ax):                       # along the bone by sl, across it by S
        dx,dy=p[0]-c[0],p[1]-c[1]; al=dx*math.cos(ax)+dy*math.sin(ax); ac=-dx*math.sin(ax)+dy*math.cos(ax); al*=sl; ac*=S+.04; a=ax+r; return t[0]+al*math.cos(a)-ac*math.sin(a),t[1]+al*math.sin(a)+ac*math.cos(a)
    for (x,y),c in D.items():
        for i in range(n):
            for j in range(n):
                p=(x+(i+.5)/n,y+(j+.5)/n); t=rot(p,S0,ru,S1,su,ang(S0,E0)) if p[1]<E0[1] else rot(p,E0,rf,E1,sf,ang(E0,W0)); v=(math.floor(t[0]),math.floor(t[1])); V.setdefault(v,{}); V[v][c]=V[v].get(c,0)+1
    return {v:max(H,key=H.get) for v,H in V.items() if sum(H.values())>=n*n*.34}
def arm():
    A0={v:im0[v] for v in ARMV0 if im0[v][3]}; o=limb(A0,(61.0,47),(56.6,62.5),(56.6,75.5),(33.3,46.4),(38.8,57.0),(52.4,55.9)); return {v:c for v,c in o.items() if sum((v[0]+a,v[1]+b) in o for a,b in N4)>1}
_im=first(); im0=_im.load()
ARMV0=[(x,y) for y in range(42,77) for x in range(52,67) if W.A.isskin(im0[x,y]) and (x<65 and y<56 or x<60) or 63<y<76 and 54<=x<=58 and W.bone(im0[x,y])]
ARMV0=[v for v in ARMV0 if not (v[1]>47 and v[0]>62.4-(v[1]-47)*.25)]
def fist():
    b=rider('bird-of-vyraj-female').load(); return {(x-1,y):b[x,y] for y in range(54,66) for x in range(51,68) if b[x,y][3] and x>=53 and not (b[x,y][1]>b[x,y][0]+4) and not (x<60 and y>62)}
def lay(im,*D):
    q=im.load()
    for d in D:
        for (x,y),c in d.items():
            if 0<=x<im.width and 0<=y<im.height: q[x,y]=c
    return im
def line(D):
    o=dict(D)
    for x,y in D:
        for a,b in N4: o.setdefault((x+a,y+b),K)
    return o
HEADS=small(W.HEAD); HAIRS=small({**W.HAIR0}); ROBE={v:c for v,c in W.far_arm(4).items()}; TR={**{v:c for v,c in W.TRUNK.items() if v[1]<70},**{v:c for v,c in ROBE.items()}}; TRS=small(TR)
WIND={'hair':(.70,8,24,46),'coat':(.66,10,26,46)}           # scale, turn at the root, turn at the tips (degrees, up and back), length of the drawing
def bent(D,p0,p1,s,a0,a1,L,box=(0,0,96,104)):
    """D laid in the wind: made smaller, the root p0 on p1, turned the more the farther from the root"""
    def f(u,v):
        dx,dy=(u-p1[0])/s,(v-p1[1])/s; r=math.hypot(dx,dy); a=math.radians(a0+(a1-a0)*min(1,r/L)); c,n=math.cos(a),math.sin(a); return p0[0]+dx*c+dy*n,p0[1]-dx*n+dy*c
    return votes(D,f,box)
def pattern(kind):
    im=Image.new('RGBA',(96,104),CL); AR=arm()
    if kind=='a': hair,coat=HAIRS,COAT_
    else:
        hair=bent(W.HAIR0,(66,24),(37.2,26.4),*WIND['hair']); coat=bent(W.COAT,(68,69),(35.0,62.0),*WIND['coat']); hair={v:hair[v] for v in W.comps(hair)[0]}; coat={v:coat[v] for v in W.comps(coat)[0]}; hair={**{v:c for v,c in HAIRS.items() if v[0]>=32 and v[1]<=41 and v[1]>=26+(36-v[0])*1.2},**{v:c for v,c in hair.items()}}
    if kind=='body': hair=coat={}
    lay(im,hair,coat,LEG,line(TRS),TIES,line(AR),fist(),HEADS); return im
