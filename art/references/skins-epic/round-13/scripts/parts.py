# parts.py: the god of death taken apart: one drawing for each layer, in the coordinates of PixelLab's figure (c2.png), all of them PixelLab's own pixels; only what lay hidden under another layer is filled in
from lib import *
from motion import tag
C2=dic('c-2.png'); BARE=dic('bare-1.png'); BARE2=dic('bare-2.png'); A0=dic('a-0.png'); A2=dic('a-2.png'); FAR=dic('far-2.png')
# the game's own skin, as in all the older scripts; PixelLab's eight browns step by step onto its six
SKIN={'e2ae92':'eab087','dc9e84':'eab087','d0937d':'eab087','c78c75':'cb8e71','c4836d':'cb8e71','c19581':'cb8e71','b67a69':'cb8e71','b27f6b':'cb8e71','ad7160':'b27460','a87062':'b27460','a66c58':'b27460','a56b5b':'b27460','96655b':'b27460','9b6b54':'b27460','976f62':'b27460','926c63':'b27460','975e4e':'aa6344','865a52':'aa6344','875345':'aa6344','764e47':'6d4939','7c4b3f':'6d4939','6f453f':'6d4939','744238':'6d4939','6d4a38':'6d4939','66433c':'6d4939','60392f':'5a3a28','5c3d37':'5a3a28','5e3427':'5a3a28','502f27':'5a3a28','492925':'5a3a28'}
STEP=[(66,'5a3a28'),(90,'6d4939'),(112,'aa6344'),(134,'b27460'),(160,'cb8e71'),(999,'eab087')]
warm=lambda c:c[0]>c[2]+18 and c[0]>c[1]+13 and lum(c)>30
bone=lambda c:max(c[:3])-min(c[:3])<34 and lum(c)>70
dark=lambda c:max(c[:3])-min(c[:3])<16 and lum(c)<70
def skin(D,more={}):
    out=dict(D)
    for v,c in D.items():
        if warm(c) and not c[0]>2.1*c[1] and c[1]>=c[2]-4: h=HX(c); out[v]=H(more.get(h) or SKIN.get(h) or next(q for m,q in STEP if lum(c)<m))
    return out
def at(L,y):
    for (x0,y0),(x1,y1) in zip(L,L[1:]):
        if y0<=y<=y1: return x0+(x1-x0)*(y-y0)/(y1-y0)
    return L[0][0] if y<L[0][1] else L[-1][0]
# ---- the mask
MASKP=[(60.4,13.4),(63,13.4),(64.2,16.4),(74,16.4),(76.4,20),(76.4,24.4),(74.6,26),(76.4,29),(75.6,34),(73.4,36.9),(67,36.9),(65.4,31.4),(64,29.6),(62.6,24),(62.6,18),(60.4,15.4)]
def mask():
    M=cut(C2,MASKP); M={v:c for v,c in M.items() if not warm(c) or c[0]>2*c[1] or v[1]<30}
    for v,h in {(68,23):'d8323a',(69,23):'ff6a52',(67,23):'5a1216',(70,23):'5a1216',(68,24):'5a1216',(69,24):'5a1216'}.items(): M[v]=H(h)      # the eye burns
    return M
# ---- neck, beads
def neck():
    N=cut(C2,[(60,28),(65.6,28),(67,36),(72,36.6),(75.4,40),(75,46),(60,46),(58,38)]); N={v:c for v,c in N.items() if warm(c) and v[1]<42 and v[0]>=61}
    for x,y in poly([(61,29),(64,29),(68,38),(75,40),(75.4,46),(66,45),(62,41),(61,36)]):
        if (x,y) not in N: n=[N[x+a,y+b] for a,b in N8 if (x+a,y+b) in N]; N[x,y]=H('96655b') if y<38 else H('b67a69')
    return skin(N)
BEADS=[(59.6,34.2),(62.9,38.0),(66.7,41.2),(71.1,43.0),(75.4,46.0)]
def beads():
    """five big beads, each a small drawing of its own"""
    out=[]
    near=lambda v:min(range(5),key=lambda i:(v[0]+.5-BEADS[i][0])**2+(v[1]+.5-BEADS[i][1])**2)
    for i,(cx,cy) in enumerate(BEADS):
        B={v:c for v,c in C2.items() if bone(c) and near(v)==i and math.hypot(v[0]+.5-cx,v[1]+.5-cy)<=3.1 and not (i==4 and v[1]>47) and not (i==4 and v[1]<43) and not v in poly(MASKP)}
        E={(x+a,y+b):K for x,y in B for a,b in N4 if (x+a,y+b) not in B}; out.append({**E,**B})
    return out
# ---- trunk with the strips of the robe and the belt
def trunk():
    T=cut(BARE,[(50,36),(60,36),(64,40),(70,44),(73,44),(73,40),(80,40),(80,62),(78,69),(50,69)])
    T={v:c for v,c in T.items() if not (v[0]<51 and v[1]<49)}
    bead=lambda v:any(math.hypot(v[0]+.5-x,v[1]+.5-y)<3.7 for x,y in BEADS)
    for x,y in poly([(53,37),(60,36),(66,37),(72,39),(75,42),(77,44),(77,49),(74,50),(70,48),(60,46)]):
        if (x,y) not in T or bead((x,y)) and y<50: T[x,y]=H('d0937d') if x<74 else H('1b1a1c')
    for y in range(42,50): T[78 if y>43 else 77,y]=K
    for y in range(41,49):                           # the white edge of the robe goes on up under the last bead
        T[75,y]=H('e5e2db' if y%3 else 'd2ccbf'); T[74,y]=K if y>46 else T.get((74,y),K)
        for x in range(76,78 if y>43 else 77): T[x,y]=H('1b1a1c')
    ribs=cut(A2,[(61,49.4),(75,49.4),(75.6,53),(73,57),(68.6,60.8),(60,61)],lambda c:not warm(c) or c[0]>2.1*c[1]); T.update({(x-2,y+1):c for (x,y),c in ribs.items() if (x-2,y+1) in T and warm(T[x-2,y+1])})
    T=skin(T)
    for v in [v for v in T if v[0]+v[1]*1.2<108 and v[0]<63]: T.pop(v)
    for y in range(62,68):                           # the belt in two turns, as in the second drawing
        for x in range(50,70):
            if (x,y) in BARE2: T[x,y]=BARE2[x,y]
    return T
# ---- knot and rope ends
def tassels():
    k=cut(C2,[(68.6,61),(77,61),(77,68.6),(68.6,68.6)]); a=cut(C2,[(67.6,68.6),(72.6,68.6),(72.6,80),(72.6,85),(67.6,85)]); b=cut(C2,[(73,67.6),(78,67.6),(80.4,82),(80.4,84),(73,84)])
    a={v:c for v,c in a.items() if not warm(c)}; a={v:c for v,c in a.items() if not (v[0]<68.5 and v[1]<79)}
    for D,x1 in ((a,72),(b,79)):
        for v in [v for v in D if dark(D[v]) and not any((v[0]+i,v[1]+j) in D and bone(D[v[0]+i,v[1]+j]) for i,j in N4)]: D.pop(v)
    return k,a,b
# ---- the coat: white cloth, the fire behind it, the fire under it
def coat():
    V=poly([(51,68.6),(69.4,68.6),(69.4,78),(67.6,84),(66,89),(62,96),(59.4,103),(56.4,103),(55,95),(50.6,102),(47,102),(47,96),(42,98),(39,97),(43,89),(47,80),(50,74)])
    W={v:BARE[v] for v in V if v in BARE and v[1]<86}; W.update({v:C2[v] for v in V if v in C2 and v[1]>=86})
    W={v:c for v,c in W.items() if bone(c) or warm(c) or c[0]>1.6*c[1] and lum(c)>24 or v[1]<84 and dark(c) and v[0]<60}
    for y in range(69,86):
        for x in range(66,70):
            if (x,y) in W and dark(W[x,y]): W.pop((x,y))
    return W
def fire():
    V=poly([(30,78),(46,78),(47,84),(44,90),(41,96),(47,98),(54,98),(60,99),(64,92),(64,114),(36,114),(30,108)]); W=coat()
    return {v:C2[v] for v in V if v in C2 and v not in W and not (max(C2[v][:3])-min(C2[v][:3])<7 and lum(C2[v])>16)}
# ---- the mane
def mane():
    M=cut(C2,[(26,10),(74.4,10),(75.4,17.4),(64,17.4),(63,29),(61,33),(57.4,37.4),(53,39),(50.4,43),(50.4,56),(47,62),(26,62)],lambda c:not dark(c))
    for v in poly([(55,15),(64,15),(65,29),(62,36),(60,41),(57,45),(55,49),(53,54),(49,57),(47,44),(50,30)]): M.setdefault(v,H('060505'))
    LIGHT={'3d3d3e':'4c4c52','32302f':'3b3a3c','2c2927':'322f2f','55544c':'5c5b5a'}      # the lights on the locks a step higher, so that the mane does not drown in a dark land
    M={v:H(LIGHT.get(HX(c),HX(c))) for v,c in M.items()}
    return M
# ---- the near arm
ARMP=[(52,37),(54,36),(57,35),(60,34),(62,36),(63,39),(62.6,43),(61,45),(60.6,46),(60.6,52),(59,55),(58,57),(58,72),(61,73),(61.6,75),(61.6,80),(61,82),(53,82),(51.6,80),(52,73),(49,66),(47,62),(47,54),(48.6,46),(50,41)]
def arm():
    A=cut(A0,ARMP); A={v:c for v,c in A.items() if not (v[1]<44 and c[0]-c[2]<30 and lum(c)>40)}
    A={v:c for v,c in A.items() if not dark(c) or lum(c)>40 or any((v[0]+a,v[1]+b) in A and not dark(A[v[0]+a,v[1]+b]) for a,b in N4)}
    for v in [v for v in A if v[1]>=73 and bone(A[v]) and (v[0]<53 or v[0]>59 or v[1]>79)]: A.pop(v)
    for v in [v for v in A if v[1]<36 and v[0]>57 or v[1]<37 and v[0]>60]: A.pop(v)
    for v,c in list(A.items()):                      # the front edge of the shoulder: a brown line where skin lies on skin
        if warm(c) and v[1]<46 and any((v[0]+a,v[1]+b) not in A for a,b in ((1,0),(0,-1),(0,1))): A[v]=H('764e47' if v[1]>37 else '975e4e')
    A=skin(A,{'d0937d':'cb8e71','c78c75':'cb8e71','b67a69':'b27460'}); return tag(A,{v for v,c in A.items() if 60<v[1]<76 and max(c[:3])-min(c[:3])<34 and lum(c)>36})
def far_arm():
    """the sleeve of the masked drawing; its bell hangs straight down from the forearm; the near fist turned into the forearm's line"""
    import sprite
    F=skin(move(cut(FAR,[(93,39),(127,39),(127,88),(93,88)]),-34,0)); fist=sprite.turn({v:c for v,c in arm().items() if v[1]>=72},(55.6,72),30,(85.5,72.0))
    band={v:c for v,c in F.items() if v[0]>=79 and 64<=v[1]<=74 and bone(c)}; S={}
    for (x,y),c in F.items():
        if (x,y) in band or warm(c) and x>=81 or x>=79 and y>=62 or bone(c): continue
        S[x+round(2.6*max(0,(y-60)/24)**1.1),y]=c
    edge=[(81.0,61.4),(79.8,66),(78.8,72),(77.6,78),(75.8,85)]; back=[(82.4,62.6),(83.2,67),(82.8,73),(81.2,79),(77.4,85)]; A={}
    arm_={**move(band,1,1),**move(band,2,1)}; arm_=tag(arm_,set(arm_))
    for x,y in list(arm_):
        for a,b in N4: arm_.setdefault((x+a,y+b),K)
    for y in range(62,86):                           # the opening: dark inside, its farther edge in the shade
        x0,x1=round(at(edge,y)),round(at(back,y))
        for x in range(x0,x1): A[x,y]=H('0a0506')
        A[x1,y]=H('726d63' if y>74 else '030304'); A[x1+1,y]=K
    A.update(arm_); A.update(fist)
    for y in range(41,87):
        X=[x for x,yy in S if yy==y]
        if X:
            r=round(at(edge,y))-1 if y>=61 else max(X)
            for x in range(min(X),r+1): A[x,y]=S.get((x,y)) if (x,y) in S and not (y>=61 and x>r-3 and lum(S[x,y])<9) else H('1b1a1c')
    for y in range(61,86):                           # the white edge, one unbroken line
        x=round(at(edge,y)); A[x,y]=H('8f8b82' if y<80 else '77736e'); A[x-1,y]=A.get((x-1,y),H('1b1a1c')) if lum(A.get((x-1,y),K))>9 else H('1b1a1c')
    for x in range(74,78): A[x,86]=K
    A[81,60]=A[82,61]=K
    return A
