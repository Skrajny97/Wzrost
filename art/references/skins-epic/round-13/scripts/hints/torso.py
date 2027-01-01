# torso.py <folder>: the figure c (2) without the near arm, as a hint for a masked drawing: his bare side with breast, ribs and back, the two strips of the robe, the whole belt, the whole upper coat
import os,sys; sys.path[:0]=[os.path.join(os.path.dirname(os.path.abspath(__file__)),d) for d in ('..','.')]
from lib import *
from side import rope,at
C2=dic('c-2.png')
SK=('4a2a22','66433c','7c4b3f','96655b','b67a69','c78c75','d0937d','dc9e84','e2ae92')
def sk(t): return H(SK[max(0,min(8,int(t*9)))])
BACK=[(56,37),(53,40),(51,44),(50,49),(50.6,53),(52,57),(53,62)]
def trunk():
    T={}
    for y in range(37,62):
        l=round(at(BACK,y)); r=74
        for x in range(l,r+1):
            u=(x-l)/24; t=.60+.22*math.sin(min(1,u*1.25)*math.pi)-.30*max(0,1-u*7)
            T[x,y]=sk(t)
    # breast: a broad plate, light above, a dark line under it that rises to the armpit
    for x,y in poly([(62,40),(70,41),(75,45),(75.4,49),(72,51),(66,50),(62,47)]): T[x,y]=sk(.86-.05*(y-41)+.02*(x-66))
    for x,y in seg([(61,46),(63,48),(66,50),(70,51),(74,50)]): T[x,y]=sk(.16); T[x,y+1]=sk(.30)
    for x,y in seg([(62,47),(64,49),(67,50.6)]): T[x,y]=sk(.05)
    # the broad back muscle, its front edge a clear line down to the waist
    for x,y in poly([(51,46),(60,45),(61.6,49),(60.4,54),(58,59),(55,62),(52,57),(50.6,52)]): T[x,y]=sk(.50+.045*(x-51)-.012*(y-46))
    for x,y in seg([(61,47),(61.6,51),(60,55),(57.6,60)]): T[x,y]=sk(.20); T[x-1,y]=sk(.88)
    # ribs: four fingers slanting forward and down, then belly
    for i,(x0,y0) in enumerate(((62.6,52),(61.8,54.4),(60.6,56.8),(59.4,59.2))):
        for x,y in seg([(x0,y0),(x0+4,y0+1.0),(x0+6,y0+2.0)]):
            T[x,y]=sk(.80 if x-x0<4 else .7); T[x,y+1]=sk(.28)
    for x,y in poly([(69,53),(73,53),(71,57),(68,60),(66,60),(68,56)]): T[x,y]=sk(.84)
    for x,y in seg([(69,53),(68,56),(66,60)]): T[x,y]=sk(.34)
    for x,y in seg([(54,43),(57,45),(59,47)])+seg([(65,43),(68,45)]): T[x,y]=sk(.30)        # two thin scars
    return T
def build():
    C=dict(C2); arm=poly([(50,38),(58,37),(61,40),(64,43),(68,46),(73,47),(72.6,54),(68.6,59),(63,61),(63.4,69),(66,73),(68.6,75),(68.6,79),(67,83),(59,83),(57,74),(56,66),(54,62),(53,58),(50,50)])
    beads={v for v in C2 if 57<=v[0]<=77 and 31<=v[1]<=48 and (lum(C2[v])>150 and C2[v][0]-C2[v][2]<30)}; beads|={(x+a,y+b) for x,y in beads for a,b in N4 if (x+a,y+b) in C2 and lum(C2[x+a,y+b])<30}
    T=trunk()
    # robe at the back: white edge from the shoulder-blade to the hip
    for y in range(48,62):
        x0=round(at([(50,48),(51.6,52),(54,57),(57,61)],y)); l=round(at(BACK,y))
        for x in range(l,x0+1): T[x,y]=H('1b1a1c')
        T[x0,y]=H('e5e2db' if y%3 else 'c2beb1'); T[l,y]=K
    for v,c in T.items():
        if v in arm or v in poly([(50,38),(66,38),(74,46),(74,52),(66,61),(52,61)]) and v not in beads:
            if v in beads: continue
            if C2.get(v) and lum(C2[v])>150 and C2[v][0]-C2[v][2]<30 and v[0]>65: continue
            if v[0]>=68 and v[1]>=55 and v in C2 and lum(C2[v])<40: continue
            C[v]=c
    for y in range(48,62):                          # the white edge in front as it is
        for x in range(64,78):
            if (x,y) in C2 and lum(C2[x,y])>190 and C2[x,y][0]-C2[x,y][2]<24: 
                C[x,y]=C2[x,y]
                for q in range(x+1,78):
                    if (q,y) in C2: C[q,y]=C2[q,y]
                break
    R={}; rope(R); R=move(R,-1,-1)
    for v,c in R.items():
        if v[0]<=66 and 61<=v[1]<=68: C[v]=c
    # the coat's upper cloth whole
    for y in range(69,86):
        l=at([(52,69),(50,75),(47,82),(44.6,87)],y); r=at([(67.6,69),(67.6,76),(66.4,82),(64.6,87)],y)
        for x in range(round(l),round(r)+1):
            if (x,y) in arm or x in (57,58,59,60,61,62,63,64,65,66,67) and y<84:
                u=(x-l)/(r-l); C[x,y]=H('999589' if u<.10 else 'c2beb1' if u<.22 else 'e5e2db' if u<.36 else 'afaa9f' if u<.42 else 'dad7cf' if u<.60 else 'e5e2db' if u<.70 else 'a1a097' if u<.76 else 'dad7cf' if u<.88 else 'f0ebe5')
        if y<83: C[round(r)+1,y]=K
    M=poly([(49.6,38),(57,36.6),(61,39.6),(64,42.6),(68.6,45.4),(74,48),(73,54),(69,59),(66,62),(69,62),(69,84),(56,86),(54,72),(50.6,70),(50.6,50)])
    M={v for v in M if v not in beads}
    return C,M
if __name__=='__main__': C,M=build(); save(pic(C),M,'torso',sys.argv[1])
