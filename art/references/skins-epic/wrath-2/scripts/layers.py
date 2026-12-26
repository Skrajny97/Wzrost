# layers.py: the two designs cut into layers, each one drawing for all eight frames. Coordinates of the drawing; OFF brings them onto the skeleton (hip at 60)
from mend_lib import poly,load
from hint2 import lum
from arm import cut,turn,bones,SRC,K,CL,N4
import arm
OFF={'A':(-4,0),'B':(-8,-1)}
silver=lambda c:c[3] and lum(c)>118 and max(c[:3])-min(c[:3])<46 and not (c[0]>c[2]+14)
INSIDE=lambda v:(23,23,50,255) if (v[0]*3-(v[1]-69)*.5)%21<3 else (12,12,29,255)
def inside(P):
    """The dark inside of the robe between the legs, with a soft lower edge."""
    S=poly(P); return {v:K if any((v[0]+a,v[1]+b) not in S for a,b in N4) and v[1]>84 else INSIDE(v) for v in S}
def seam(p,x0,x1,y0,y1,start):
    """The silver front edge of the near panel, row by row from the belt down."""
    out={}; x=start
    for y in range(y0,y1):
        c=[u for u in range(x-7,x+(1 if y>y0 else 2)) if 0<=u<128 and silver(p[u,y])]
        if c: x=max(c); out[y]=x
        else: out[y]=x
    return out
def robe(d,cloudless=None):
    """(torso with belt and near panel; the far panel with the dark inside)"""
    f={'A':'p-a-bare-2.png','B':'p-b-bare-2.png'}[d]; p=load(f).load(); body={}
    if d=='A':
        E=seam(p,60,76,69,99,72); T=poly([(53,47),(80,47),(80,69),(53,69)])
        for v in T:
            if p[v][3] and not (p[v][0]>p[v][2]+30 and v[0]>=78): body[v]=p[v]
        for y in range(69,100):
            for x in range(53,E.get(y,60)+2):
                if p[x,y][3]: body[x,y]=p[x,y] if x<=E.get(y,60) else K
        for x in range(53,62):                    # one dark line under the silver hem
            ys=[y for y in range(94,102) if (x,y) in body and silver(body[x,y])]
            if ys:
                for y in range(max(ys)+1,103): body.pop((x,y),None)
                body[x,max(ys)+1]=K
        far=inside([(56,69),(74,69),(74.6,84),(73,95),(66,99),(57,98)])
    else:
        E=seam(p,60,82,69,119,77); T=poly([(58,50),(86,50),(83.6,69.4),(58,69.4)])
        for v in T:
            if p[v][3] and not (p[v][0]>p[v][2]+30 and v[0]>=83): body[v]=p[v]
        for y in range(69,122):
            for x in range(0,E.get(y,44)+2):
                if p[x,y][3]: body[x,y]=p[x,y] if x<=E.get(y,44) else K
        far=inside([(66,69),(79.6,69),(80.6,84),(79,98),(74,106),(66,108.6),(61,106),(62,96)])
    return body,far,E
if __name__=='__main__':
    from PIL import Image
    z=9; W=Image.new('RGB',(4*(92*z+4),84*z),(90,90,90))
    for i,(d,j) in enumerate((('A',0),('A',1),('B',0),('B',1))):
        L=robe(d); q=Image.new('RGBA',(128,128),(40,48,34,255)); t=q.load()
        for v,c in L[j].items(): t[v]=c
        W.paste(q.convert('RGB').crop((2,44,94,128)).resize((92*z,84*z),0),(i*(92*z+4),0)); print(d,j,len(L[j]),{y:L[2][y] for y in list(L[2])[::6]})
    W.save('v2.png')
