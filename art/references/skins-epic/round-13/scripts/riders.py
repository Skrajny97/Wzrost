# riders.py <folder>: the two riders, 96 x 104 (rider-1.png: the near hand on the reins; rider-2.png: the near hand on the thigh, the far one on the reins): the ground is PixelLab's seated figure at this size (its own /resize, seat-small-1 and -2); what needs whole pixels of its own is typed here: mask, beads, arms, rope, leg, the fire's rims
import sys
from seat import *
from grid import PAL
PAL.update({'1':'916d53','2':'7d5846','3':'693d2a','4':'432d23','5':'372318'})      # the far fist, in the shade
# ---- mask and fire, typed
BO=dict(K='030304',W='f0ebe5',L='e5e2db',w='dad7cf',g='c2beb1',h='a1a097',G='8f8b81',d='67615c',n='121215',r='581a1a',R='872525',E='d8323a',F='ff6a52')
MASK=(".KWK.........",
      ".KWwK........",
      "..KwwKKKKKK..",
      "..KgwWWrWWWK.",
      "...KgwWrrWWK.",
      "...KgwwWrrWWK",
      "...KgwKwwrrWK",
      "...KGKKKKwrwK",
      "...KGKRFEKKwK",
      "...KGgKKKKwK.",
      "...KGgwgwwwK.",
      "....KGgwWwwKK",
      "....KdgwwWwwK",
      ".....KnWnWnWK",
      ".....KnKKKKKK",
      ".....KGWnWnWK",
      ".....KdgwgwK.",
      "......KKKKK..")
FIRE={67:".........b.................",68:"....b....bm................",69:"....bm..bkm................",70:"...bkm..bkm................",71:"...bkm.bkkm................",
72:"...bkkmbkkm................",73:".b.bkkkmkkk................",74:".bm.bkkvkkkk...............",75:"bkm.bkkkvkkkkk.............",76:"bkkmbkkkvkkkkkkkkkkkkkkk...",
77:".bkkkkkkvkkkkkkkkkkkkkkkk..",78:"..bkkkkkkkkkkkkkkkkkkkkkm..",79:"..bkkkkkkkkkkkkkkkkkkkkkm..",80:".bkkkkkkkkkkkkkkkkkkkkkkm..",81:"bkkmbkkkkkvkkkkkvkkkkkkm...",
82:"bkm.bkkkkkvkkkkkvkkkkvkm...",83:"bm..bkkkvkkm.bkkmbkkkvkm...",84:"b...bkkkvkm..bkkmbkkkvm....",85:".....bkkkm...bkm.bkkkkm....",86:".....bkkkm....bm..bkkm.....",
87:"......bkm.....b...bkkm.....",88:"......bkm..........bkm.....",89:".......b...........bm......"}
INK=dict(b='b92b3a',m='701a25',v='3a1016',k='050102')
def fire_(): return {(17+i,y):H(INK[c]) for y,r in FIRE.items() for i,c in enumerate(r) if c!='.'}
# ---- PixelLab's colours on those of the walk
SKIN5=[(66,'5a3a28'),(92,'6d4939'),(116,'aa6344'),(135,'b27460'),(162,'cb8e71'),(999,'eab087')]
FARS=[(40,'372318'),(70,'432d23'),(90,'693d2a'),(112,'7d5846'),(999,'916d53')]
BONE=['faf7f2','f0ebe5','e5e2db','dad7cf','c2beb1','a1a097','8f8b81','77736e','67615c']
def near(c,R): return H(min(R,key=lambda h:sum((a-b)**2 for a,b in zip(c[:3],H(h)[:3]))))
def brown(c): return c[0]>c[2]+22 and c[0]>c[1]+13 and c[1]>=c[2]+9 and not c[0]>2.3*c[1] and lum(c)>34
def dye(D,far=lambda v:False,head=lambda v:v[1]<40):
    out={}
    for v,c in D.items():
        if HX(c)=='893540' and 40<v[1]<76 and v[0]>48: c=H('7d5846') if far(v) else H('8f5544')      # two lines of the muscles and the fingers were drawn in crimson
        if brown(c): R=FARS if far(v) else SKIN5; out[v]=H(next(h for m,h in R if lum(c)<m))
        elif co.red(c) and c[0]>c[1]+14: out[v]=(H('872525') if lum(c)>44 else H('581a1a')) if head(v) and lum(c)>24 else co.dye(c)
        elif max(c[:3])-min(c[:3])<30 and lum(c)>92: out[v]=near(c,BONE)
        elif lum(c)<9: out[v]=K if c[0]-c[2]<4 else H('050102')
        else: out[v]=c
    return out
# ---- the parts
def put(D,x0,y0,R):
    """typed rows over the picture: a dot leaves what is there, a blank takes it away"""
    for j,r in enumerate(R):
        for i,c in enumerate(r):
            if c==' ': D.pop((x0+i,y0+j),None)
            elif c!='.': D[x0+i,y0+j]=H(PAL[c])
def bead(D,x,y):
    """one bead: 3 x 3 with a light and a dark side, a dark line round it"""
    for j,r in enumerate((".KKK.","KWLwK","KLwgK","KwgGK",".KKK.")):
        for i,c in enumerate(r):
            if c!='.': D[x-2+i,y-2+j]=H(PAL[c])
def mask_(D):
    for j,r in enumerate(MASK):
        for i,c in enumerate(r):
            if c!='.': D[38+i,24+j]=H(BO[c])
def rows_gone(D,Y): return {(x,y-sum(g<y for g in Y)):c for (x,y),c in D.items() if y not in Y}
BEADS=((37,39),(39,43),(42,45),(46,46),(49,48))
def crown(D):
    """the hair over the crown and behind the jaw, the neck"""
    put(D,31,22,("...KKKKKKKK........",
                 ".KKKKKoooKKKK......",
                 "KKKKxooonK..nKKKKK.",
                 "KKKnnnnnnK...onnKKK",
                 "KKKKKKKKKKK........",))
    put(D,37,27,("KKK","KKKK","KzKK","zKKK","KKKK","KKKK","KKKKK","KKKKK","KKeeKK","KKecKK","KKecKKK","KKKceKK","KKKcbeK","KKKebbK","KKKKcbbKKKKKK","KKKKKcbbccceK","KKKKKKKKbbbccK","KKKKKKKKKKKbcK","KKKKKKKKKKKKLK"))
def belt(D,x0,x1):
    for x in range(x0,x1):
        for y,c in ((60,'K'),(61,'WLhWLh'[x%6]),(62,'wGWwGW'[x%6]),(63,'K'),(64,'hWLhWL'[x%6]),(65,'WwGWwG'[x%6]),(66,'K')): D[x,y]=H(PAL[c])
def knot(D,x,y): put(D,x,y,(".KKKK.","KWLwKK","KLwwgK","KwwggK","KwggGK",".KKKK."))
def leg(D):
    """one leg, strictly from the side: the pleats run along the thigh, turn at the knee and hang straight down; one whole boot"""
    put(D,40,65,(
      "..........KKKK.......",
      "........KKoopKKK.....",
      "KKKKKKKKKnoopppKKK...",
      "KnnnnnnnnnKKKoppoKK..",
      "KnnnnooooooopKKoppKK.",
      "KKnnnnnooooopppKoppK.",
      "KKKKKKKnnnnooopnKoppK",
      "KyxxxxxKKKKKnooonKopK",
      "KyyyxxxxxxxxKKnoonKpK",
      "KzyyyyyyxxxxxxKnooKpK",
      "KzzzyyyyyyyyyxxKnoKpK",
      "KKzzzzzzyyyyyyxKnoKpK",
      "..KKKKKKKKKKyxxKnoKpK",
      "...........KyxKnoKpK.",
      "...........KyxKnoKpK.",
      "...........KyxKnoKpK.",
      "...........KyxKnoKpK.",
      "...........KyxKnoKpK.",
      "...........KyxKnoKpK.",
      "...........KyxKnoKpK.",
      "...........KyxKnoKpK.",
      "..........KyxxKnooKpK",
      "..........KKKKKKKKKKK"))
    put(D,51,88,("KyyyxnnnKK","KyyyyxnooonKK","KyyyyyynoopponK","KyyyyyyyxxnnnnK","KKKKKKKKKKKKKKK"))
def band(D,E,W_,r,step=2.5,end=(-1.6,.2),off=0):
    """a bandaged forearm from E to W_: strips of cloth across it, a thin grey gap between them, the lower side in the shade"""
    L=math.dist(E,W_); ux,uy=(W_[0]-E[0])/L,(W_[1]-E[1])/L; S={}
    for x in range(int(min(E[0],W_[0])-6),int(max(E[0],W_[0])+7)):
        for y in range(int(min(E[1],W_[1])-6),int(max(E[1],W_[1])+7)):
            q=(x+.5-E[0],y+.5-E[1]); t=q[0]*ux+q[1]*uy; s=-q[0]*uy+q[1]*ux
            if end[0]<t<L+end[1] and abs(s)<r:
                g=(t+off)%step<.85; S[x,y]=('h' if s<-r+1.4 else 'G' if s<r-1.6 else 'm') if g else ('W' if s<-r+2.2 else 'L' if s<0 else 'w' if s<r-1.5 else 'g')
    for x,y in S:
        for a,b in N4:
            if (x+a,y+b) not in S: D[x+a,y+b]=K
    for v,c in S.items(): D[v]=H(PAL[c])
def reins(D,x,y):
    """two short ends of the reins, from the fist to the bridle, as with all riders"""
    for i,(dx,dy) in enumerate(((0,0),(1,0),(2,1),(3,1),(4,2),(5,2))): D[x+dx,y+dy]=H('6b4430' if i%2==0 else '4a2d1f'); D[x+dx,y+dy+3]=H('4a2d1f' if i%2==0 else '6b4430')
def mane_(G):
    """the mane alone, small gaps between its locks closed"""
    M={v:c for v,c in G.items() if v[0]<37 and v[1]<62 and lum(c)<70 and not p.warm(c) and not co.red(c)}
    free={(x,y) for x in range(0,40) for y in range(15,66)}-set(M)
    for g in comps(free,N4)[1:]:
        if len(g)<6: M.update({v:K for v in g})
    for g in comps(M)[1:]:
        for v in g: M.pop(v)
    X=(12,16,20,24,28); M={(x+sum(g>x for g in X),y):c for (x,y),c in M.items() if x not in X}      # /resize drew it longer than in the walk: five whole columns less
    LIGHT={'43403e':'4c4c52','3b3a3c':'4c4c52','32302f':'3b3a3c','2c2927':'322f2f'}; M={v:H(LIGHT.get(HX(c),HX(c))) for v,c in M.items()}      # the lights of the walk's mane
    return M
def claws(G,C):
    """the glowing edge of the coat's claws: crimson next to the white cloth"""
    return {v:co.dye(c) for v,c in G.items() if v not in C and co.red(c) and lum(c)>40 and 70<v[1]<86 and v[0]>25 and any((v[0]+a,v[1]+b) in C for a,b in N8)}
def fire2(dx): return move(fire_(),dx,0)
def two():
    G=rows_gone(dye(move(dic('seat-small-2.png'),3,18),far=lambda v:v[0]>=52 and 50<v[1]<64,head=lambda v:v[1]<42),(82,))
    M=mane_(G)
    C={v:c for v,c in G.items() if 64<v[1]<84 and v[0]<40 and lum(c)>75 and c[0]<1.8*c[1] and c[2]<c[0]+9}; C={v:(H(PAL['P']) if p.warm(c) and not c[0]>2*c[1] else c) for v,c in C.items()}
    D={}; D.update(fire2(-2)); leg(D); red=claws(G,C)
    for v in C:
        for a,b in N4: D.setdefault((v[0]+a,v[1]+b),K)
    D.update(C); D.update(red); D.update(M)
    for y in range(44,66):
        for x in range(30,33): D.setdefault((x,y),K)
    put(D,48,50,(                                     # the far arm in the wide sleeve of the robe, its bandaged wrist and its fist in the shade
      "LKK.............",
      "xKKK............",
      "xKnKK...........",
      "xKnnKK..KKKK....",
      "xKonnKKKK2112K..",
      "xKonxhGm321412K.",
      "yKonxhhG214111K.",
      "KKnnxGhm215443K.",
      "KKnnyhhG224112K.",
      "KKnxyGhm325444K.",
      "KKnxKmGm434223K.",
      "KKxxKKKKKKKKKK..",
      "KKxxhK..........",
      "KKxxhK..........",
      "KKyxGK..........",
      "KKKyGK.........."))
    crown(D)
    belt(D,39,48)
    put(D,30,43,(                                     # shoulder, upper arm, breast with its scars, the white edge of the robe
      "KKKKKcb",
      "KKKKcbaK",
      "KKKcbaaaK",
      "KKKbaaeaaaK",
      "KKcaaabcaabK",
      "KKcaaabacaaabaaK",
      "KKcbaabcbaebaaaaaK",
      "KKcaabeccbdecaaaabK",
      "KKcabebabcKcddebacLK",
      "KKcacbaaacKbabdddeLyK",
      "KKcbcbaaacKaaaabbLwxK",
      "KKebcbaaacKcbebacLxxK",
      "KKebebaabeKaabaeLwxxK",
      "KKcabebacdKbeabeLxxyK",
      "KecaabecdKKabaeLwxxyK",
      "KecaaabeKKcabeLwxxyyK",
      "KecaaaabeKecKLwxxyyyK"))
    put(D,30,60,(                                     # elbow
      "KKebaabedKKK",
      "KwKcabcK",
      "KwKecceK",
      "KKKKeeK",
      "KLKKKK",
      "KLKKK"))
    band(D,(37.0,62.0),(42.6,67.2),2.9,end=(-1.5,.2),off=.3)
    put(D,31,59,("ecaaaabeK","KebaabeK","wKcaae","wKebc","KKKee","LKKKK"))
    put(D,38,67,(                                     # the fist resting on the thigh
      "..KecaabK",
      ".KcaaaabK",
      ".KcaaaaacK",
      ".KebaabebK",
      "..KcbeaceK",
      "..KecbebK",
      "...KdecK",
      "....KKK"))
    for v in ((39,60),(36,66),(39,67)): D[v]=K
    knot(D,44,60)
    put(D,49,64,("WwK","KWgK",".KLGK",".KWgK","..KwGK","..KWgK","...KLgK","...KWwGK","....KLwGK",".....KKK"))
    for (x,y) in BEADS: bead(D,x,y)
    mask_(D); D[42,24]=D[43,25]=D[35,41]=K; D=done(D); reins(D,63,56); return D
def done(D):
    """no crumbs, no pinholes, one dark line wherever a light pixel would touch the land"""
    rein={H('6b4430'),H('4a2d1f')}; soft={v for v,c in D.items() if c in rein}|{v for v,c in D.items() if v[1]>65 and v[0]<44}
    for v in [v for v in D if v not in soft and sum((v[0]+a,v[1]+b) in D for a,b in N8)<=1]: D.pop(v)
    free={(x,y) for x in range(-1,W_+1) for y in range(-1,H_+1)}-set(D)
    for g in comps(free,N4)[1:]:
        if len(g)<=3:
            for v in g: D[v]=K
    for v in [v for v in D if v not in soft and lum(D[v])>26]:
        for a,b in N4: D.setdefault((v[0]+a,v[1]+b),K)
    return D
def one():
    G=dye(move(dic('seat-small-1.png'),3,18)); M=mane_(rows_gone(dye(move(dic('seat-small-2.png'),3,18)),(82,)))
    C={v:c for v,c in G.items() if 65<v[1]<85 and v[0]<44 and lum(c)>75 and c[0]<1.8*c[1] and c[2]<c[0]+9}; C={v:(H(PAL['P']) if p.warm(c) and not c[0]>2*c[1] else c) for v,c in C.items()}
    D={}; D.update(fire2(0)); leg(D); red=claws(G,C)
    for v in C:
        for a,b in N4: D.setdefault((v[0]+a,v[1]+b),K)
    D.update(C); D.update(red); D.update(M)
    for y in range(44,66):
        for x in range(31,34): D.setdefault((x,y),K)
    put(D,48,49,("KKKK","xnxK","wxnK","wxnK","xxnK","xxyK")+("KKKK",)*9+("KKK",))
    crown(D); belt(D,31,49)
    for y in range(60,67): D[30,y]=K
    put(D,30,41,(                                     # shoulder and upper arm; breast, the back with the edge of the robe
      "....KKKKK",
      "....KKKKK",
      "KKKKKcb",
      "KKKKcbaK",
      "KKKcbaaaK",
      "KKKcaaabaaK",
      "KKKcaaaabaabK",
      "KKKebaaaacbcbaaaK",
      "KKKecbbbccceabaaaaK",
      "KKKKeebbcceckbaaaabK",
      "KKKcKcbaabcabKcbdacL",
      "KKKcKcaaaacaabKbadeL",
      "KKecKebaaabcaaKabcLw",
      "KKecKKcbaaacbakccbLw",
      "KKwekKcbaaaacabb",
      "KxwekKecbaaabcaa",
      "KxxwekKecbaaabca",
      "KxxKwekKecbaaabb",
      "KxxxwwekKecbbbcc",
      "KKKKKKKKKKeeccce",
      "..........KKKKKK"))
    put(D,44,53,(                                     # the forearm wrapped in cloth, a little slimmer at the wrist
      "KKKKKKKKK.",
      "KWWGWWGKKK",
      "KWWGWLGLLK",
      "KLLGLLGLwg",
      "KLGLwGLwgG",
      "KwGwwGwwGg",
      "KwGwgGwgGK",
      "KmgggmggmK",
      "KKKKKKKKKK"))
    put(D,53,52,(
      "..KKKKK",
      ".Kcaaab K".replace(' ',''),
      "KcaaaacbK",
      "KbaaaeaaK",
      "caaaaddeK",
      "caaabeabK",
      "cbaabddeK",
      "KcbacebcK",
      ".KeccdeK",
      "..KKKKK"))
    knot(D,45,61)
    put(D,45,66,("KWwK","KwgK","KLGK","KWgK","KwGK","KWgK","KLgK","KWwGK","KLwGK",".KKK"))
    put(D,50,65,("WwK","KWgK",".KLGK",".KWgK","..KwGK","..KWgK","...KLgK","...KWwGK","....KLwGK",".....KKK"))
    for (x,y) in BEADS: bead(D,x,y)
    mask_(D); D[42,24]=D[43,25]=K; D=done(D); reins(D,62,55); return D
if __name__=='__main__':
    for n,f in ((1,one),(2,two)): im=pic(f(),W_,H_); im.save(f'{sys.argv[1]}/rider-{n}.png',optimize=True); print(n,im.size,im.getbbox(),len(im.getcolors(9999)),'colours')
