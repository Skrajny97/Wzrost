# fore.py: bandage and fist in the five pictures of the swing: PixelLab's own forearm shape, its strips laid as on the first frame (one drawing), and the fist of the first frame as one piece
import math
import arms as A
from dark import *
from parts import p,ARM,poly,N4,N8,K
from where import D as DR
LINE=HX('030304'); PAINTED=True      # False: the pattern PixelLab got
ROWS={62:(49,56),63:(49,56),64:(49,56),65:(49,56),66:(50,56),67:(50,56),68:(51,56),69:(51,56),70:(52,56),71:(52,57),72:(52,57)}
FISTBOX=poly([(51.6,73),(62,73),(63,76),(63,80),(61,82),(53,82),(51.6,79)])
FIST={v:p[v] for v in FISTBOX if A.isskin(p[v]) or v in ARM and v[1]>=74}
FIST={v:c for v,c in FIST.items() if A.isskin(c) or 1.15*lum(c)<60}
AT={1:(-15,-1),2:(-8,-1),3:(3,-1),4:(14,-4),5:(19,-6)}
AX={4:((63.4,59.8),(69.4,70.2)),5:((66.0,59.6),(74.0,68.6))}      # elbow and wrist of the two slanted forearms
def slanted(n,b):
    """the forearm swung forward: the strips go round it on a slant (two pixels along, one up), a grey line after every two light rows, the lower back edge in shade"""
    o={}; (ex,ey),(wx,wy)=AX[n]; L=math.dist((ex,ey),(wx,wy)); ux,uy=(wx-ex)/L,(wy-ey)/L; lo=min(2*y+x for x,y in b)
    S={v:((v[0]+.5-ex)*uy-(v[1]+.5-ey)*ux) for v in b}; a,c=min(S.values()),max(S.values())
    for x,y in b:
        t=(2*y+x-lo)//2; s=(S[x,y]-a)/(c-a); o[x,y]=HX(('726d63' if s<.45 else '807c71') if t%3==2 else 'a1a097' if s<.16 else 'dad7cf' if s<.35 else 'e5e2db' if s<.86 else 'd2ccbf')
    return o
# PixelLab's own strips on those two forearms (masks epic14-death-strips-4 and -5, drawn over slanted()); their shades in the bone table of the first frame
DRAWN={4:'epic14-death-strips-4-426776281-0.png',5:'epic14-death-strips-5-1945344045-0.png'}
BONE=[(130,'807c71'),(186,'8f8b81'),(198,'c2beb1'),(218,'d2ccbf'),(999,'e5e2db')]
def drawn(n,b):
    q=Image.open(DR+DRAWN[n]).convert('RGBA').load(); guide=slanted(n,b); o={}
    for v in b:
        l=lum(q[v]); o[v]=next(HX(h) for t,h in BONE if l<t) if q[v][3] and red(q[v])<40 else guide[v]
    return o
def strips(n,b):
    """every place of the forearm takes the shade of the same place on the first frame's bandage"""
    o={}
    if n>3: return (drawn if PAINTED else slanted)(n,b)
    key=lambda x,y:y
    T={}
    for x,y in b: T.setdefault(key(x,y),[]).append(x)
    lo,hi=min(T),max(T)
    for x,y in b:
        t=key(x,y); l,r=min(T[t]),max(T[t]); row=62+round((t-lo)*10/max(1,hi-lo)); L,R=ROWS[row]; s=(x-l)/(r-l) if r>l else .5; o[x,y]=p[L+round(s*(R-L)),row]
    return o
