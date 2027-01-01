# walk.py: the walk of the god of death put together: from back to front the far arm in its sleeve, the crimson inside of the coat, far leg, fire, near leg, the white coat, trunk, rope ends, mane, near arm, beads, neck, mask; every layer one drawing that only shifts, leans, turns or waves
import sys
from lib import *
from motion import *
import parts as p, legs as l, coat as co
from farshade import shade
LOW=2                                             # the head sits a little deeper between the shoulders than in the drawing
OFF=(0,2)                                         # the drawing stands two pixels too high
P=dict(mask=p.mask(),neck=p.neck(),beads=p.beads(),trunk=p.trunk(),tassels=p.tassels(),coat=co.cloth(),fire=co.fire(),mane=p.mane(),arm=p.arm(),far=p.far_arm())
ARM=Arm(P['arm'],(56,41),(53.6,59),(55.6,72),[v for v in P['arm'] if v[1]>=73],back=(-25,-9),mid=(-4,12),front=(23,44)); SH=(59.5+OFF[0],44+OFF[1])
FAR=Arm(P['far'],(64,45),(71.6,61),(84.4,72.4),[v for v in P['far'] if v[0]>=83 and v[1]>=71],back=(-25,-9),mid=(-4,12),front=(25.4,48.3))
NEAR,FARB=span(ARM)[0],span(FAR)[0]                # where the bandages begin
def coat_sway(y,k): return -3.2*max(0,(y-72)/38)**1.2*AWAY(k,.25)
def fire_sway(y,k): return coat_sway(y,k)+1.2*max(0,(y-82)/26)*math.sin(2*math.pi*k/8-(y-82)/10)
LEAST=dict(trunk=(14,K),coat=(7,None),**{'near-leg':(7,K),'far-leg':(9,K),'near-rope-end':(16,None),'far-rope-end':(44,None),'far-arm':(10,None),'fire':(6,None),'neck':(6,K),'mane':(5,K),'near-arm':(9,K)})
def compose(L):
    """the layers over each other; a scrap of a lower one that looks out between two others says nothing: it goes, or turns into the dark line"""
    drop={}; paint={}
    for turn in range(3):
        C={}; T={}
        for name,S in L:
            for v,c in S.items():
                if v in drop.get(name,()): continue
                C[v]=paint.get((name,v),c); T[v]=name
        if turn==2: break
        for name,(least,to) in LEAST.items():
            for g in comps([v for v in C if T[v]==name and (name,v) not in paint and (name!='trunk' or lum(C[v])>20)],N8 if name=='trunk' else N4):
                if len(g)<least and (to is None or any(lum(C[v])>20 for v in g)):
                    for v in g:
                        if to is None: drop.setdefault(name,set()).add(v)
                        else: paint[name,v]=to
    return C,T
def frame(k,tone=None,out=None):
    ox,oy=OFF; dy=oy+RISE[k]; L=[]; kf=(k+4)%8; lay=lambda S,name:L.append((name,S))
    if kf in (3,4,5): s_=(64+ox,45+oy); _,E,W=FAR.bones(min(kf,8-kf),s_); lay(shade(wrap(FAR.turn(kf,s_),E,W,FARB)),'far-arm')
    lay(l.far(k),'far-leg'); lay(l.near(k,tone),'near-leg')
    lay(lean(move(stretch(P['fire'],RISE[k],70,84),ox,oy),lambda y:fire_sway(y-oy,k)),'fire')
    lay(lean(move(stretch(P['coat'],RISE[k],70,84),ox,oy),lambda y:coat_sway(y-oy,k)),'coat')
    lay(move(P['trunk'],ox,dy),'trunk'); kn,a,b=P['tassels']; s=COS(k,.25)
    lay(lean(move(b,ox,dy),lambda y:-1.5*max(0,(y-dy-69)/14)*s),'far-rope-end'); lay(lean(move(a,ox,dy),lambda y:1.9*max(0,(y-dy-69)/14)*s),'near-rope-end'); lay(move(kn,ox,dy),'knot')
    def w(x,y):
        u=max(0,min(1.05,((62-x)*.80+(y-24)*.46)/46)); return 1.1*u**1.4*math.cos(2*math.pi*k/8-3.0*u),2.5*u**1.2*math.sin(2*math.pi*k/8-3.6*u+.6)
    lay(move(tidy(flow(P['mane'],w)),ox,dy+LOW),'mane')
    _,E,W=ARM.bones(min(k%8,8-k%8),SH); A=wrap(ARM.turn(k,SH),E,W,NEAR); lay(A,'near-arm'); lay({v:c for v,c in move(P['neck'],ox,dy).items() if v not in A},'neck')
    c=-COS(k)
    for i,(B,g,d) in enumerate(zip(P['beads'],(0,.5,.8,.5,.3),(1,2,1,1,1))): lay(move(B,ox-(i==1)+round(1.3*g*c),dy+d),'bead-%d'%(i+1))
    lay(move(P['mask'],ox,dy+LOW),'mask')
    if out is not None:
        for n,S in L: out.setdefault(n,{}).update(S)
    C,T=compose(L); return finish(C,{v for v in C if T.get(v) in ('mane','fire','mask')}),T
def sheet(F):
    o=Image.new('RGBA',(1024,128),CL); [o.paste(f,(128*k,0)) for k,f in enumerate(F)]; return o
if __name__=='__main__':                             # walk.py <folder>: the eight pictures w1.png … w8.png and the game's own sheet walk.png
    to=sys.argv[1]+'/'; F=[pic(frame(k)[0]) for k in range(8)]; [f.save(f'{to}w{k+1}.png',optimize=True) for k,f in enumerate(F)]; o=sheet(F); o.save(to+'walk.png',optimize=True); print(o.size,len(o.getcolors(99999)),'colours')
