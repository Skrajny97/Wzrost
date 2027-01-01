# fore.py: her bandage in the five pictures of the swing: PixelLab's own forearm shape, its strips laid as on the first frame (one drawing); on the two slanted forearms PixelLab's own strips, drawn in a mask over the pattern slanted()
import math
from arms import *
P0=first().load(); PAINTED=True
ROWS={64:(54,57),65:(54,58),66:(54,58),67:(54,58),68:(54,58),69:(55,57),70:(55,57),71:(55,57),72:(55,57),73:(55,57),74:(55,57),75:(56,57)}
AX={4:((66.6,64.0),(72.0,72.8)),5:((70.0,64.4),(75.2,72.6))}       # elbow and wrist of the two slanted forearms
def slanted(n,b):
    """the forearm swung forward: the strips go round it on a slant (two pixels along, one up), a grey line after every two light rows, the lower back edge in shade"""
    o={}; (ex,ey),(wx,wy)=AX[n]; L=math.dist((ex,ey),(wx,wy)); ux,uy=(wx-ex)/L,(wy-ey)/L; lo=min(2*y+x for x,y in b)
    S={v:((v[0]+.5-ex)*uy-(v[1]+.5-ey)*ux) for v in b}; a,c=min(S.values()),max(S.values())
    for x,y in b:
        t=(2*y+x-lo)//2; s=(S[x,y]-a)/(c-a); o[x,y]=HX(('726d63' if s<.45 else '807c71') if t%3==2 else 'a1a097' if s<.2 else 'dad7cf' if s<.4 else 'e5e2db' if s<.86 else 'd2ccbf')
    return o
W_RISE={4:0,5:0}
BONE=[(130,'807c71'),(186,'8f8b81'),(198,'c2beb1'),(218,'d2ccbf'),(999,'e5e2db')]
from where import D as _D
DRAWN={4:_D+'epic15-death-her-strips-4-1035774116-0.png',5:_D+'epic15-death-her-strips-5-1511873640-0.png'}
def drawn(n,b):
    q=Image.open(DRAWN[n]).convert('RGBA').load(); guide=slanted(n,b); o={}; dy=W_RISE[n]
    for v in b:
        c=q[v]; l=lum(c); o[v]=next(HX(h) for t,h in BONE if l<t) if c[3] and red(c)<40 and l>60 else guide[v]
    return o
def strips(n,b):
    """every place of the forearm takes the shade of the same place on the first frame's bandage"""
    if n>3: return drawn(n,b) if PAINTED and n in DRAWN else slanted(n,b)
    T={}; o={}
    for x,y in b: T.setdefault(y,[]).append(x)
    lo,hi=min(T),max(T)
    for x,y in b:
        l,r=min(T[y]),max(T[y]); row=min(75,64+y-lo); L,R=ROWS[row]; s=(x-l)/(r-l) if r>l else .5; c=P0[L+round(s*(R-L)),row]; o[x,y]=c if bone(c) else HX('a1a097')
    return o
