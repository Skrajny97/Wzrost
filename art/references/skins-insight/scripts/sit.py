# sit.py: the four figures seated from the layers of their walks, at the walk's full size; thigh, boot and closed hand come later from accepted riders in this skin's colours
import math,sys
from fin import *
SEAT=(64.7,77.9)
def ik(S,W,a,b):
    """the elbow of an arm of lengths a and b between shoulder and wrist, bent downwards"""
    dx,dy=W[0]-S[0],W[1]-S[1]; d=min(math.hypot(dx,dy),a+b-.2); t=(a*a-b*b+d*d)/(2*d); h=math.sqrt(max(0,a*a-t*t)); ux,uy=dx/math.hypot(dx,dy),dy/math.hypot(dx,dy); E=(S[0]+ux*t-uy*h,S[1]+uy*t+ux*h); F=(S[0]+ux*t+uy*h,S[1]+uy*t-ux*h); return E if E[1]>F[1] else F
def about(S,s,a,b,sy=None,like=lambda c:1.25 if lum(c)>150 else 1.1 if lum(c)<10 else 1):
    """a layer at another size, its point a laid on b"""
    x0,y0=min(x for x,_ in S)-1,min(y for _,y in S)-1; T=scaled({(x-x0,y-y0):c for (x,y),c in S.items()},s,like=like,sy=sy); sy=sy or s; return {(x+round(b[0]+(x0-a[0])*s),y+round(b[1]+(y0-a[1])*sy)):c for (x,y),c in T.items()}
def rows(S,man,her):
    from nw1 import warp
    return warp(S,man,her,0,127)
def hang(S,x0,x1,y0=74,y1=112,torn=False):
    """what falls from the back lies behind the saddle: nothing of it hangs in front of the leg"""
    lim=lambda y:x0+(x1-x0)*max(0,min(1,(y-y0)/(y1-y0)))-max(0,y-96)**1.5*.28-(1.6*math.sin(y*1.1) if torn and y>84 else 0); return {v:c for v,c in S.items() if v[1]<y0 or v[0]<=lim(v[1])}
class Fig:
    def __init__(s): s.C={}; s.T={}; s.layers=[]
    def lay(s,n,S):
        s.layers.append((n,dict(S)))
        for v,c in S.items():
            if 0<=v[0]<128 and 0<=v[1]<128: s.C[v]=c; s.T[v]=n
def turned(A,S,E,W,keep):
    """the arm with these bones; keep: which of its pixels come along"""
    src,H_=A.src,A.H; A.src={v:c for v,c in src.items() if keep(v)}
    try: return A.turn(0,S,bones=(S,E,W))
    finally: A.src=src
def system(her=False,U=5,cape=.86,wingd=(0,0),part='full'):
    if her: import swwalk as w
    else: import smwalk as w
    P=w.P; ox,oy=w.OFF; F=Fig(); D=oy+U; R=(54+ox,46+oy)
    F.lay('far-wing',{v:c for v,c in move(w.FW,ox+w.FAR[0]+wingd[0],D+w.FAR[1]+wingd[1]).items() if v[1]>40})
    F.lay('cape',hang(about(move(P['cape'],ox,oy),cape,R,(R[0],R[1]+U)),58,52,torn=True))
    F.lay('wing',move(P['wing'],ox+wingd[0],D+wingd[1]))
    F.lay('trunk',move(P['trunk'],ox,D))
    if 'collar' in P: F.lay('trunk',move(P['collar'],ox,D))
    F.lay('hip',{(x-1+round(max(0,(y-74))*-.12),y+1-round(max(0,(y-74))*.2)):c for (x,y),c in move(P['hip'],ox,oy).items()})
    if her: F.lay('hair',move(w.hair(0),ox,D))
    S=(w.SH[0]+1,w.SH[1]+U); W=(77.5,67.5) if not her else (76.5,65); E=ik(S,W,w.A.UP,w.A.FO); F.arm=(S,E,W)
    F.lay('arm',w.lined(turned(w.A,S,E,W,lambda v:part=='full' or v[1]<=61),set(F.C)))
    F.lay('head',move(P['head'],ox,D)); F.lay('shoulder',w.lined(move(P['shoulder'],ox+1,D),set(F.C)))
    F.im=finish(F.C,{v for v in F.C if F.T[v]=='wing' and lum(F.C[v])>62}); return F
def narrator(her=False,U=3,cape=.86,part='full'):
    if her: import nwwalk as w
    else: import nmwalk as w
    P=w.P; ox,oy=w.OFF; F=Fig(); D=oy+U; R=(58+ox,46+oy)
    F.lay('lining',hang(about(move(P['lining'],ox,oy),cape,R,(R[0],R[1]+U)),58,53))
    F.lay('trunk',move(P['trunk'],ox,D))
    sk=move(P['skirt' if her else 'near'],ox,oy); a=58+ox if not her else 57+ox; b=75+ox if not her else 70+ox
    y0,y1=min(y for _,y in sk),max(y for _,y in sk); lo=lambda y:min(x for x,yy in sk if yy==y); hi=lambda y:max(x for x,yy in sk if yy==y); man=[(y,lo(y),hi(y)) for y in range(y0,y1+1)]
    top=(lo(y0),hi(y0)); H_=y1-y0; her_=[(y0,top[0],top[1]+1),(y0+H_*.3,top[0]-3,top[1]-2),(y0+H_*.65,top[0]-6,top[1]-9),(y1,top[0]-9,top[1]-17)]
    F.lay('skirt',rows(sk,man,her_))
    S=(w.SH[0]+1,w.SH[1]+U); W=(77.5,67.5) if not her else (76.5,64.6); E=ik(S,W,w.A.UP,w.A.FO); F.arm=(S,E,W)
    F.lay('book',move(w.BOOK,ox-4,oy+3))
    F.lay('arm',w.lined(turned(w.A,S,E,W,lambda v:part=='full' or v not in w.HAND_),set(F.C)))
    F.lay('cloak',about(move(P['outer'],ox,oy),cape,R,(R[0],R[1]+U)))
    if her:
        F.lay('throat',move(P['throat'],ox,D)); F.lay('lock',move(P['lock'],ox,D)); F.lay('head',move(P['head'],ox,D)); face=set(move({v:1 for v in w.nwparts.FACE},ox,D)); F.lay('hair',{v:c for v,c in move(w.hair(0),ox,D).items() if v not in face or v[0]<=66})
    else: F.lay('head',move(P['head'],ox,D))
    F.im=finish(F.C,{v for v in F.C if F.T[v] in ('hair','lock')}); return F
if __name__=='__main__':
    from row import row
    G=[system(),system(True),narrator(),narrator(True)]
    for n,g in zip(('sm','sw','nm','nw'),G): g.im.save(f'g-{n}.png'); print(n,g.im.getbbox(),g.arm)
    print(row([g.im for g in G],(0,8,100,122),'b.png',4,5))
