# side.py <folder>: the second pattern, strictly from the side: PixelLab's figure b (3) with the new head, a belt of twisted rope with two ends, and the coat of the portrait itself (its right panel turned round): white cloth in claws, black fire with crimson edges
import os,sys; sys.path[:0]=[os.path.join(os.path.dirname(os.path.abspath(__file__)),d) for d in ('..','.')]
from lib import *
import head as hh
P=dic(os.path.join(DRAFTS,'../../round-12/smierc-1.png'))
B3=hh.B3; B0=dic('b-0.png')
def at(L,y):
    for (x0,y0),(x1,y1) in zip(L,L[1:]):
        if y0<=y<=y1: return x0+(x1-x0)*(y-y0)/(y1-y0)
    return L[0][0] if y<L[0][1] else L[-1][0]
def rope(C):
    """two twisted ropes one over the other round the waist, a knot in front, two ends with tufts"""
    T=('f0ebe5','dad7cf','a1a097','56514d')
    for x in range(53,76):
        C[x,62]=C[x,69]=K
        for j,y in enumerate((63,64,65)): C[x,y]=H(T[(x+j)%4])
        for j,y in enumerate((66,67,68)): C[x,y]=H(T[(x-j+2)%4])
        C[x,65]=H('67615c') if (x%4)==1 else C[x,65]
    C[52,63]=C[52,64]=C[52,65]=C[52,66]=C[52,67]=C[52,68]=K
    for L,n in (([(71.5,69),(70.6,75),(70.4,82)],15),([(75.0,69),(75.8,75),(77.0,80)],13)):
        for i in range(n+1):
            y=69+i; x=round(at(L,y)); w=1 if i<n-3 else (1,1,2,2)[i-n+3]
            C[x-w-1,y]=C[x+w+1,y]=K
            for d in range(-w,w+1): C[x+d,y]=H(T[(d+y)%4]) if i<n-3 else H('f0ebe5' if d%2 else 'a1a097')
        for d in range(-3,4): C.setdefault((x+d,y+1),K); C[x+d,y+1]=K if abs(d)<3 else C[x+d,y+1]
    for x in range(69,79):                          # the knot
        for y in range(60,72):
            q=math.hypot((x+.5-73.6)/3.9,(y+.5-65.8)/3.9)
            if q<=1: C[x,y]=K if q>.80 else H(T[0] if (x-y)%4<2 else T[1] if (x-y)%4==2 else T[3])
def coat():
    """white cloth from the belt, torn into claws; round and under them the black fire of the portrait (its right panel, turned round)"""
    R=cut(P,[(56,64.4),(65,64.4),(70,72),(78,80),(81,76),(92,72),(92,112),(66,110),(66,100),(63,94),(58,86),(55,76)]); S={}
    for (x,y),c in R.items():
        red=c[0]>c[1]+14 and c[0]>c[2]+14
        if y<82 and not (red and c[1]<60 or lum(c)<12 and x>=77): continue
        if lum(c)>100: continue                     # the white of the portrait goes, the cloth is laid on anew
        S[95-x+27,y+5]=c
    W=[(53.4,69),(68,69),(68.6,77),(66.4,87),(62.6,95),(58.0,103),(58.8,96),(57.4,92),(53.8,98),(49.2,102),(51.4,96),(50.4,92.6),(46,96),(41.8,97),(45.4,92),(46.4,88),(49,82),(51.4,76)]
    V=poly(W); E=[v for v in V if any((v[0]+a,v[1]+b) not in V for a,b in N4)]; out={}
    for x,y in V:                                   # long folds that follow the front edge
        u=(x-at([(53.4,69),(51.4,76),(46,88),(40,97)],y))/max(6,at([(68,69),(68.6,77),(66.4,87),(62.6,95),(58,103)],y)-at([(53.4,69),(51.4,76),(46,88),(40,97)],y))
        out[x,y]=H('999589' if u<.10 else 'c2beb1' if u<.22 else 'e5e2db' if u<.36 else 'afaa9f' if u<.42 else 'dad7cf' if u<.60 else 'e5e2db' if u<.70 else 'a1a097' if u<.76 else 'dad7cf' if u<.88 else 'f0ebe5')
    fire={}
    for x,y in poly([(47,84),(60,92),(64,92),(60,106),(54,108),(46,106),(40,104),(38,96),(42,88)]): fire[x,y]=H('050402')
    fire.update(S)
    for x,y in V:                                   # a thin crimson edge where the cloth burns
        for a,b in N4:
            v=(x+a,y+b)
            if v not in V and y>=84: fire[v]=H('872525' if (x+y)%3 else '581a1a')
            elif v not in V: fire[v]=K
    return {**fire,**out}
def build():
    C=hh.build()
    for v in poly([(50,62),(80,62),(82,86),(72,88),(66,98),(62,104),(56,108),(28,108),(28,78),(46,70)]): C.pop(v,None)
    for x,y in poly([(53,68),(74,68),(77,84),(77,100),(60,112),(44,112),(50,90)]):                      # trousers under the coat: pleats from the hip down
        if (x,y) not in C: q=(x-61)/(.55+.45*(y-60)/50); C[x,y]=K if abs(q)%5<.9 else H('212123' if int(abs(q)/5)%2==(q>0) else '121215')
    f=cut(B3,[(65,84),(78,84),(88,112),(84,117),(64,117),(63,100)]); C.update(f)
    rope(C); C.update(coat())
    R={}; rope(R); C.update({v:c for v,c in R.items() if v[0]>=68 or v[1]<=69})
    C.update(cut(B3,[(54,50),(66,50),(65,74),(69,75.4),(69,84),(59,84),(58.6,74),(56,64)],lambda c:False))
    return C
if __name__=='__main__': pic(build()).save(sys.argv[1]+'/side.png')
