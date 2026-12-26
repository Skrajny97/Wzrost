# glasswwalk.py: the walk of Żywy Witraż, her: slim boots from PixelLab's walk, the gown in three pieces (over-gown with its golden edge and the folds behind it, violet under-skirt in front, the strip of glass), his cloak of blades, slimmer; everything above one drawing for each part
import math,sys
from walklib import *
import glasswlayers,glasswparts,blades,skirt
from birdwalk import finish,islands,swing
P=glasswlayers.parts(); LEG=glasswparts.legs(); D=(4,2,-1,-2,-1,0,0,2)
rise=lambda t:-1+math.cos(math.pi*t/2)
# ---- the cloak: his nine blades, a little shorter and slimmer
LEN=dict(g4=.875,g5=.85,g6=.88); BL={n:blades.blade(a,l*LEN.get(n,.93),w*.90,t) for n,a,l,w,t in blades.FAN}; ORDER=[n for n,*_ in blades.FAN]; TIP={n:blades.curve(a,l*LEN.get(n,.93))[2] for n,a,l,_,_ in blades.FAN}; BO=(-1,1)      # the front ones end behind the gown
AMP=dict(g8=.9,g9=2.7,g7=2.0,g1=3.1,g6=1.4,g2=2.7,g5=1.7,g3=2.4,g4=2.1); LAG=dict(g8=0,g9=.8,g7=.4,g1=1.0,g6=.05,g2=.75,g5=.15,g3=.5,g4=.3)
def blade(n,k):
    a,E=BL[n]; S={**E,**a}; ty=TIP[n][1]; dy=RISE[int(k-round(LAG[n]*.7))%8]; return move(lean(S,lambda y:-round(AMP[n]*max(0,(y-52)/(ty-52))*swing(k,LAG[n]))),BO[0],BO[1]+dy)
# ---- legs: only the boots look out under the hem
def near_leg(k): t=lambda y:max(0,min(1,(y-80)/38)); return lean({v:c for v,c in LEG[k%8].items() if v[1]>=(106 if v[0]<44 else 100)},lambda y:round(D[k%8]*t(y)))
def far(c): return c if lum(c)<9 else (int(c[0]*.56+3),int(c[1]*.5+1),int(c[2]*.62+8),255)
def far_leg(k): return move({v:far(c) for v,c in near_leg(k+4).items()},1,0)
# ---- the gown
KNEE=(0,-1.4,-.4,1.2); HEM=(0,-4.6,-7.4,-2.6); BACK=(-1.4,.4,2.4,.6); LIFT=(4.6,1.8,.4,4.0); STRIP=(.6,-1.6,-2.4,.8)
def smooth(a,b,t): t=max(0,min(1,t)); t=t*t*(3-2*t); return a+(b-a)*t
def front(y,k): k%=4; return smooth(0,KNEE[k],(y-66)/24) if y<=90 else smooth(KNEE[k],HEM[k],(y-90)/28)
def back(y,k): return BACK[k%4]*max(0,(y-68)/50)**1.25
VIOL=('320f34','41184a','471b4d','592263','612471','6a2b8b','7b34a5','823ba8')
# the under-skirt: PixelLab's folds between five valley lines; the lines move, every fold keeps its own light between them, and the valley itself is always one whole dark line
VAL=[([(72,70),(69.0,86),(67.6,93),(65.0,99),(62.6,104),(60.6,109),(58.4,113),(56.4,117),(54.6,120)],.20),([(72.4,70),(69.0,86),(67.0,92),(66.5,98),(65.5,103),(64.5,108),(63.3,112),(62.3,116),(60.5,120)],.34),([(73,70),(71.5,88),(71.5,98),(70.5,104),(69.6,109),(69.5,120)],.52),([(73.6,70),(73.2,90),(74.5,98),(74.5,112),(75.5,116),(76.5,120)],.70),([(74.6,70),(75.5,92),(77.5,100),(78.5,105),(79.5,109.5),(80.5,113),(81.5,116),(82.5,119)],.86),([(76.6,70),(78.6,90),(81.4,100),(82.7,104),(84.4,109),(86.0,113),(87.4,116),(88.5,119)],1.0)]
def at(L,y):
    if y<=L[0][1]: return L[0][0]
    for (x0,y0),(x1,y1) in zip(L,L[1:]):
        if y<=y1: return x0+(x1-x0)*(y-y0)/(y1-y0)
    return L[-1][0]
PV=sorted((lum(H(h)),H(h)) for h in VIOL)
_T={}
def tone(i,u,y):
    """the light of fold i at u (0…1 across) and row y in PixelLab's drawing, the middle value of seven rows, so that every streak runs on without specks"""
    q=(i,round(u*9),y)
    if q not in _T:
        S=P['under']; L=[]
        for r in range(max(92,y-3),min(118,y+3)+1):
            x0,x1=at(VAL[i][0],r+.5),at(VAL[i+1][0],r+.5); m=1.0/max(1.5,x1-x0); x=math.floor(x0+(m+(1-m)*q[1]/9.3)*(x1-x0)); c=S.get((x,r))
            if c and lum(c)>=26: L.append(lum(c))
        L.sort(); _T[q]=L[len(L)//2] if L else None
    return _T[q]
def under(k):
    out={}; dark=H('2a0c33')
    for y in range(78,120):
        q=y+.5; T_=[at(L,q)+front(q,k)*w for L,w in VAL]
        for x in range(math.floor(T_[0]),math.floor(T_[-1])+1):
            c=x+.5; i=max([j for j in range(5) if T_[j]<=c] or [0])
            if any(math.floor(T_[j])==x for j in range(1,5)): out[x,y]=dark; continue
            u=max(0,min(.999,(c-T_[i])/max(.01,T_[i+1]-T_[i]))); g=tone(i,u,max(y,94)) or tone(i,u,100) or 45
            if y<98: g*=.55+.45*max(0,(y-78)/20)                          # dark under the strip
            out[x,y]=min(PV,key=lambda t:abs(t[0]-g))[1]
    X0,X1=at(VAL[1][0],116)+HEM[k%4]*VAL[1][1],at(VAL[-1][0],116)+HEM[k%4]
    out={(x,y):c for (x,y),c in out.items() if y<=117-LIFT[k%4]*max(0,min(1,(x-X0)/(X1-X0)))**1.3}
    E={}
    for x,y in out:
        for a_,b_ in ((1,0),(0,1)):
            if (x+a_,y+b_) not in out: E[x+a_,y+b_]=H('14051a')
    return {**E,**out}
import glasslayers
CLOAKIN=move(glasslayers.parts()['lining'],-1,2)                  # the inside of the cloak between arm and back, the same as his
LINING={}
for n,(A_,E_) in skirt.fan().items():
    for v,c in {**E_,**A_}.items(): LINING[v]=(int(c[0]*.5),int(c[1]*.5),int(c[2]*.56),255)
def lift(S,k,y0=100,bottom=117):
    """the hem: every fold ends a little higher where the shin lifts it; the lowest pixels go, the contour is drawn again"""
    X=[x for x,y in S if y>y0+6]; x0,x1=min(X),max(X); out={}
    for (x,y),c in S.items():
        n=LIFT[k%4]*max(0,min(1,(x-(x0+(x1-x0)*.30))/((x1-x0)*.7)))**1.2
        if y<=bottom-n: out[x,y]=c
    return out
def hem(S):
    """one dark line under the folds"""
    out=dict(S)
    for x,y in S:
        if (x,y+1) not in S and y>96: out[x,y+1]=H('14051a')
    return out
ARM=Arm(P['arm'],glasswlayers.S,glasswlayers.E,glasswlayers.W,back=(-21,-13),mid=(-3,9),front=(16,33)); ARM.UP=14.6; ARM.FO=14.4
FARARM=Arm(P['arm'],glasswlayers.S,glasswlayers.E,glasswlayers.W,back=(-21,-13),mid=(-2,14),front=(20,43)); FARARM.UP=14.6; FARARM.FO=14.4
SH=glasswlayers.S
def hair(k):
    def f(x,y):
        u=max(0,min(1.0,((61-x)*.80+(y-30)*.55)/52)); late=rise(k-1.7*u)*(1-.15*u)-RISE[k]; w=3.0*u**1.15*math.sin(2*math.pi*k/8-3.9*u+.6); return 1.3*u**1.4*math.cos(2*math.pi*k/8-3.0*u),late+w
    return tidy(flow(P['hair'],f))
MODE='code'; TAG={}
def frame(k,cloak=True):
    C={}; T={}; dy=RISE[k]; kf=(k+4)%8
    def lay(S,name):
        for v,c in S.items(): C[v]=c; T[v]=name
    if cloak: 
        lay(move(lean(CLOAKIN,lambda y:-round(1.3*max(0,(y-52)/56)*swing(k,.1))),0,dy),'cloak-lining')
        for n in ORDER: lay(blade(n,k),'cloak-blade-'+n[1])
    if kf in (3,4,5): lay(dim(FARARM.turn(kf,(SH[0]+6,SH[1])),.58,1.05),'far-arm')
    lay(far_leg(k),'far-leg'); lay(near_leg(k),'near-leg')
    U=move(under(k),0,dy) if MODE=='code' else hem(lift(lean(move(P['under'],0,dy),lambda y:round(front(y,k))),k)); O=hem({v:c for v,c in lean(move(P['over'],0,dy),lambda y:round(back(y,k))).items() if v[1]<=117})
    lay({v:c for v,c in move(lean(LINING,lambda y:round(front(y,k)*.6)),0,dy).items() if v[1]<=(115 if 52<=v[0]<64 else 110 if v[0]<76 else 104)},'gown-inside')
    lay(U,'gown-under-skirt'); lay(lean(move(P['strip'],0,dy),lambda y:round(STRIP[k%4]*max(0,(y-68)/30)**1.1+front(y,k)*.25)),'gown-strip'); lay(O,'gown')
    H_=move(hair(k),0,dy)
    lay(move({v:c for v,c in P['trunk'].items() if v not in P['breast']},0,dy),'trunk'); lay(move(P['breast'],0,dy),'breast'); lay(H_,'hair'); lay(move(P['neck'],0,dy),'neck')
    lay(ARM.turn(k,SH),'near-arm'); PA=move(P['paul'],-round(1.4*COS(k)),dy); lay(PA,'pauldron')
    CR=move(P['crown'],0,dy+1); lay(CR,'crown'); lay(move(P['head'],0,dy),'head')
    TAG[k]=T; im=finish(C,{v for v in H_ if T.get(v)=='hair'}|set(CR)|{v for v,c in PA.items() if lum(c)<44},'0a0306'); islands(im,T,size=7); holes(im); return im
def holes(im,most=14):
    """small gaps between arm, back and cloak that open on no side: the dark inside of the cloak"""
    p=im.load(); seen={(0,0)}; Q=[(0,0)]
    while Q:
        x,y=Q.pop()
        for a,b in N4:
            v=(x+a,y+b)
            if 0<=v[0]<128 and 0<=v[1]<128 and v not in seen and not p[v][3]: seen.add(v); Q.append(v)
    left={(x,y) for y in range(128) for x in range(128) if not p[x,y][3]}-seen
    while left:
        q=left.pop(); g=[q]
        for x,y in g:
            for a,b in N4:
                u=(x+a,y+b)
                if u in left: left.remove(u); g.append(u)
        if len(g)<=most:
            for v in g: p[v]=H('030d2c' if v[1]<75 else '14051a')
if __name__=='__main__':
    from row import row
    F=[frame(k) for k in range(8)]
    for k,f in enumerate(F): f.save(f'w-gf-{k+1}.png')
    print(row(F,(0,0,100,126),'v1.png',4,6),[f.getbbox() for f in F])
WHOLE={**{f'cloak-blade-{n[1]}':{**BL[n][1],**BL[n][0]} for n in ORDER},'gown-inside':LINING,'near-arm':ARM.src}
