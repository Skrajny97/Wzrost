# mount_m_water.py <body.png>: the mountain man's waterfall built at the rider's own size: a few clear streams over the croup, the deep sheet behind them, small torn foam where they strike the horse's flank
from headlib import *
import mount_m as DM
def ip(T,y):
    if y<=T[0][0]: return T[0][1]
    for (a,p),(b,q) in zip(T,T[1:]):
        if y<=b: return p+(q-p)*(y-a)/(b-a)
    return T[-1][1]
LF=[(45,21.4),(56,19.4),(66,16.4),(76,12.8),(86,9.0)]; RF=[(45,28.8),(56,27.2),(66,25.2),(76,23.0),(86,21.0)]; DR=[(45,33.4),(60,34),(78,33.4),(82,31.6),(87,29.6)]
# streams across the bright sheet: share of the width, then the shades along the stream (length, colour)
ST=[(.00,.115,[(99,'2c5d83')]),(.115,.33,[(9,'80bed8'),(6,'93ccdf'),(8,'65a8c4'),(7,'a1d8eb'),(20,'80bed8')]),(.33,.43,[(12,'346c93'),(9,'447d9d'),(20,'2c5d83')]),(.43,.62,[(7,'a9e5f7'),(9,'cef7fd'),(6,'93ccdf'),(9,'b6edfb'),(20,'a1d8eb')]),(.62,.72,[(8,'447d9d'),(7,'5396b5'),(9,'346c93'),(20,'4b88a7')]),(.72,1.01,[(6,'b6edfb'),(8,'e3fafd'),(5,'cef7fd'),(30,'f2fbfc')])]
DEEP=[(.0,.50,[(99,'244d70')]),(.50,.78,[(16,'244d70'),(9,'2c5d83'),(12,'447d9d'),(20,'346c93')]),(.78,1.01,[(24,'234866'),(9,'2c5d83'),(20,'244d70')])]
def shade(T,v,d):
    for a,b,L in T:
        if a<=v<b:
            for n,c in L:
                if d<n: return H(c)
                d-=n
            return H(L[-1][1])
def water():
    C={}; T={}
    for y in range(45,88):
        a,b,e=ip(LF,y+.5),ip(RF,y+.5),ip(DR,y+.5)
        for x in range(0,38):
            c=x+.5
            if a<=c<b: C[x,y]=shade(ST,(c-a)/(b-a),y-45); T[x,y]='fall'
            elif b<=c<e:
                v=(c-b)/(e-b); low=87.4-3.6*v-(1.6 if int(v*7)%2 else 0)
                if y<low: C[x,y]=shade(DEEP,v,y-45); T[x,y]='deep'
    # the foam of his walk, small: dense where the bright sheet strikes, torn and thin towards the tail
    F=DM.mv(DM.P['foam'],DM.ox,DM.oy); X=[x for x,_ in F]; Y=[y for _,y in F]; fo=scaled(F,.545,(max(X),max(Y)),(25.4,90.6),sy=.50,need=.42,like=lambda c:1.3 if lum(c)>205 else 1.15 if lum(c)<90 else 1.0)
    for v,c in fo.items(): C[v]=c; T[v]='foam'
    return C,T
def clear(p):
    """the resized water goes: everything blue or white below the ledge that is not ledge, icicle or man"""
    man=poly96([(29.6,46),(36,44),(60,44),(60,96),(48,96),(48,78.6),(33,78.6),(30.4,74),(30,66),(31.6,64),(31.6,60),(30.4,56)]); ice=poly96([(7,36),(34,36),(34,47.6),(28,47),(20.4,47.4),(20,53.6),(7,53.6)])
    for y in range(44,98):
        for x in range(0,40):
            if (x,y) in man or (x,y) in ice: continue
            p[x,y]=CL
    return man,ice
def lay(im):
    p=im.load(); man,ice=clear(p); C,T=water(); M=set()
    for v,c in C.items():
        if 0<=v[0]<96 and 0<=v[1]<104 and v not in ice and (not p[v][3]) : p[v]=c; M.add(v)
    return im,M
if __name__=='__main__':
    im,M=lay(hard(sys.argv[1])); p=im.load(); fr={v for v in grow(M,1) if 0<=v[0]<96 and 0<=v[1]<104 and not p[v][3] and v[1]>54 and v[0]<34}; store(im,M|fr,'epic-dm-water','mk.png'); print(len(M|fr),grid(['epic-dm-water.png','mk.png',sys.argv[1]],(0,8,70,98),10,'v1.png',3))
