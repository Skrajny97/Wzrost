# riders.py: her two rides out of PixelLab's drawings at the riders' size. 1: the whole rider as PixelLab drew her over the pattern a; 2: the same rider, hair and coat in the wind, drawn over the patterns b and c
# by script only: the colours of the walk (skin, fire, eye), the dark line closed, no lone points on beads, belt and bandage
from where import *
from first import *
import walk as W
from calm import calm,rect
LINE=W.LINE
dic=lambda im:(lambda p:{(x,y):p[x,y] for y in range(im.height) for x in range(im.width) if p[x,y][3]})(im.load())
op=lambda n:dic(Image.open(D+'rider7-epic15-death-her-'+n+'-0.png').convert('RGBA'))
WHOLE,WIND_=op('whole-2084611212'),op('wind-1006304718')
BODY0=dic(Image.open(N+'layers/rider-body-pattern.png').convert('RGBA'))          # the rider of the pattern without hair and coat (rider_patterns.py, pattern('body')): which places are body
_h=dic(Image.open(R+'art/references/skins-epic/round-14/finals/smierc-on-jezdziec-1-gra.png').convert('RGBA')); COATV={v for v,c in _h.items() if v[0]<=42-(v[1]-60)*.45 and v[0]<44 and v[1]>=58 and not (v[1]<62 and lum(c)<58) and v in WHOLE and v not in BODY0}      # the coat hangs where his does
def img(D):
    im=Image.new('RGBA',(96,104),CL); q=im.load()
    for v,c in D.items():
        if 0<=v[0]<96 and 0<=v[1]<104: q[v]=c
    return im
def body():
    """the rider without hair and coat: what the pattern's body covers, with the line round it"""
    return {v:c for v,c in WHOLE.items() if v in BODY0}
def hairwind():
    """the hair in the wind, a pixel to the right so that the curl does not touch the edge of the picture, its lights as bright as on the first ride"""
    H={v:c for v,c in WIND_.items() if v not in BODY0 and v[1]<56 and v[0]<40}; H={v:H[v] for v in W.comps(H)[0]}; up={'2e2e33':'3e3f46','3e3f46':'4b4c52','4b4c52':'5c5e64','5c5e64':'6a6c72'}
    for _ in range(2):
        for v in [v for v in H if v[1]>=46 and 8<v[0]<31 and sum((v[0]+a,v[1]+b) in H for a,b in N4)<=1]: H.pop(v)
    return {(x+1,y):HX(up.get(H6(c),H6(c))) for (x,y),c in H.items()}
# ---------------------------------------------------------------- the colours of the walk
SKINL=sorted({h for h in SKIN.values()},key=lambda h:lum(HX(h))); REIN=lambda v:v[0]>=56 and v[1]>=54; LIPS=rect(45,36,47,38); MARK=rect(42,25,46,30)
FIREL=((38,'441013'),(54,'6b1b22'),(64,'821c28'),(999,'a01e30'))
def tint(S,fire):
    o={}
    for v,c in S.items():
        l=lum(c); r=red(c)
        if REIN(v) and r>20 and l<100: o[v]=HX('6b432f' if l>=64 else '4d2f19'); continue
        if v in fire and r>34 and c[1]<56: o[v]=HX(next(h for t,h in FIREL if l<t)); continue
        if r>24 and c[1]>42 and v not in LIPS and v not in fire and not (v in MARK and c[1]<52): o[v]=HX(min(SKINL,key=lambda h:abs(lum(HX(h))-l))); continue
        if H6(c)=='2c2927': o[v]=HX('212123'); continue
        o[v]=c
    return o
EYE={(45,32):'ed120e',(44,31):'87030d',(45,31):'560c12',(42,39):'4a2c1e'}          # the eye as in the walk; the darkest shade of the neck from the skin's table
def finish(S,fire):
    o=tint(S,fire); o.update({v:HX(h) for v,h in EYE.items()}); P=W._P(o)
    n=calm(P,rect(33,38,49,74)|rect(40,54,51,58)); o=dict(P)
    for v,c in list(o.items()):                     # the dark line closed round skin, cloth and mask, and the crimson rim round the fire
        out=[(v[0]+a,v[1]+b) for a,b in N4 if (v[0]+a,v[1]+b) not in o]
        if not out: continue
        if v in fire and not (lum(c)>58 and red(c)<26):
            if red(c)<=40 and not sum(lum(o.get((v[0]+a,v[1]+b),(0,)*4))>58 and red(o.get((v[0]+a,v[1]+b),(0,)*4))<26 for a,b in N8)>1: o[v]=HX('a01e30' if (v[0]-1,v[1]) not in o or (v[0],v[1]+1) not in o else '821c28')
        elif lum(c)>46 and not REIN(v) and red(c)<75:
            for u in out:
                if 0<=u[0]<96: o[u]=LINE
        elif 12<=lum(c)<=46 and red(c)<24: o[v]=LINE
    for g in W.comps({(x,y) for x in range(-1,97) for y in range(-1,105)}-set(o),N4)[1:]:      # pinholes
        if len(g)<=3: o.update({v:LINE for v in g})
    return o,n
FIRE1={v for v in COATV if v[1]>=72 and v[0]<=33-(v[1]-72)*.25}
def ride1(): return finish(WHOLE,FIRE1)[0]
def ride2(draft='coat-161733676'):
    C=op(draft); m=Image.open(INP+'riders/epic15-death-her-rider-coat-mask.png'); q=m.load(); C={v:c for v,c in C.items() if q[v]}; C={v:C[v] for v in W.comps(C)[0]}; B=body(); C={(x+1,y):c for (x,y),c in C.items() if (x+1,y) not in B or q[x+1,y]}; S={**hairwind(),**{v:c for v,c in B.items() if not q[v] or v not in C},**C}
    for g in W.comps({(x,y) for x in range(-1,97) for y in range(-1,105)}-set(S),N4)[1:]:      # a small light hole between the hair and the shoulder
        if len(g)<=8:
            for v in g: S[v]=HX('0b090b')
    return finish(S,{v for v in C if v[0]<=22 and v[1]>60})[0]
if __name__=='__main__':                          # riders.py [folder]
    import sys; out=sys.argv[1]+'/' if len(sys.argv)>1 else N+'finals/'; img(ride1()).save(out+'smierc-ona-jezdziec-1-gra.png',optimize=True); img(ride2()).save(out+'smierc-ona-jezdziec-2-gra.png',optimize=True); print(out)
