# nmwalk.py: the walk of the Narrator, him: every part one drawing that only shifts, leans or swings; legs out of PixelLab's walk on the even skeleton
import sys
from fin import *
import nmlegs
from book import book
from arm3 import Arm3
OFF=(-2,1); b0=load('nm-b0.png').load(); hd=load('nm-head2.png').load(); tr=load('nm-trunk1.png').load(); ln=load('nm-lining2.png').load()
gold=lambda c:c[0]>c[2]+24 and c[0]>c[1]+4 and lum(c)>70
EDGE=[(75,45),(71,48),(67,50),(63,53),(59,57),(56,61),(53,65),(50,69),(48,72),(45,76),(42,80),(39,84),(37,87),(35,91),(33,95),(32,99),(31,103),(31,113)]
def edge(y):
    for (x0,y0),(x1,y1) in zip(EDGE,EDGE[1:]):
        if y0<=y<=y1: return x0+(x1-x0)*(y-y0)/(y1-y0)
    return 75 if y<45 else 31
def outer():
    out={}
    for y in range(40,113):
        if y<46: g=72 if y<43 else 74
        else:
            G=[x for x in range(24,78) if ln[x,y][3] and gold(ln[x,y]) and abs(x-edge(y))<4.6]; g=max(G)+1 if G else round(edge(y))+1
        for x in range(0,g+1):
            if ln[x,y][3]: out[x,y]=ln[x,y]
    for y in range(33,45):                        # goes on under the hood, its shoulder falls in one slope from the nape
        a={36:60,37:59,38:58,39:57,40:56,41:55,42:54,43:54,44:53}.get(y,61)
        for v in [v for v in out if v[1]==y and v[0]<a]: out.pop(v)
        for x in range(a,73):
            if (x,y) not in out: out[x,y]=H('121229' if x>a+3 else '161632' if x>a else '222347')
        out[a,y]=H('161632')
    return out
def lining():
    out={}
    for y in range(46,116):
        for x in range(26,80):
            if ln[x,y][3] and x>edge(y)+(1.5 if y<104 else .5) and not gold_edge(x,y): out[x,y]=ln[x,y]
    base={}
    for (x,y),c in out.items(): base.setdefault(y,[]).append(x)
    for y,X in base.items():
        a=min(X)
        for i in range(1,7):
            if y<101: out[a-i,y]=H('121229')
    out={v:c for v,c in out.items() if v[0]<=74}
    for y in range(60,116):
        X=[x for x in range(68,76) if (x,y) in out and lum(out[x,y])>12]
        if X and max(X)>=71: out[max(X),y]=H('8c744f' if y<84 else 'a28859')
    return out
def gold_edge(x,y): return gold(ln[x,y]) and abs(x-edge(y))<2.6
HOOD=poly([(54,17),(84,17),(84,46.6),(79,47),(75.4,46.4),(73.4,44.4),(71.6,42),(70,40),(64,39),(60,39),(55,38.4)])
def parts():
    P={}
    P['outer']=outer(); P['lining']=lining()
    P['head']={v:hd[v] for v in HOOD if hd[v][3]}
    for x in range(56,71):                        # one soft shadow where the hood lies on the shoulders
        Y=[y for y in range(36,43) if (x,y) in P['head']]
        if Y: P['head'][x,max(Y)]=H('0a0b16')
        if Y and lum(P['head'].get((x,max(Y)-1),(99,99,99)))<12: P['head'][x,max(Y)-1]=H('121229')
    for j,row in enumerate(('.GG.','GggG','gPEg','gbbg','.gg.')):         # the round clasp, an open eye
        for i,c in enumerate(row):
            if c!='.': P['head'][73+i,42+j]=H({'G':'ebd7a3','g':'b79b61','P':'2f1e15','E':'f9efcf','b':'8c744f'}[c])
    t={v:H('1c1a22') for v in poly([(59,46),(75,43),(77,48),(77,67),(59,67)])}
    for y in range(44,68):
        for x in range(58,80):
            c=tr[x,y]
            if c[3] and (x,y) not in P['outer'] and not (x>77 and y>52) and not (c[2]>c[0]+8 and x<62): t[x,y]=c
    for y in range(47,68): t[58,y]=K
    P['trunk']=t
    near=poly([(58,66),(75.6,66),(76.4,69),(75.4,76),(74.4,82),(73,87),(72.4,93.6),(66,93.6),(59,91.4),(52,89),(52,85),(54,78),(57,70)])
    P['near']={v:tr[v] for v in near if tr[v][3] and not (tr[v][2]>tr[v][0]+9 and lum(tr[v])<70)}
    F={}
    for v in poly([(69,66),(77.6,66),(79,74),(80.4,82),(81.6,91),(76,93.4),(69,94)]): F[v]=H('1c1a22' if v[0]>76+(v[1]-66)*.12 else '14131a')
    for x,y in list(F):
        if (x+1,y) not in F: F[x,y]=H('7e7f89' if y>68 else '28252c')
    for x in range(69,82):
        Y=[y for y in range(88,96) if (x,y) in F]
        if Y: F[x,max(Y)]=H('8d8d97' if x>75 else '6d6c76')
    P['far']=F
    A={v:b0[v] for v in poly([(56,54.6),(65.4,51),(65.4,72),(67.4,74),(70,76.6),(70,84),(67,86),(61,85),(59.6,77),(57,74),(55.6,62)]) if b0[v][3] and v not in P['outer']}
    A={v:c for v,c in A.items() if not (v[1]>73 and v[0]<61 and lum(c)<40 and v[1]>76)}
    for y in range(41,57):
        for x,c in zip(range(57,66),('050506','1c1a22','1c1a22','302e33','302e33','28252c','28252c','1c1a22','050506')): A.setdefault((x,y),H(c))
    hand={v for v,c in A.items() if c[0]>c[2]+22 and c[0]>c[1]+12 and lum(c)>84}
    for v in [v for v,c in A.items() if v[1]>74 and v not in hand]: A.pop(v)
    for x,y in hand:
        for a,b in N4:
            if (x+a,y+b) not in A and y+b>74: A[x+a,y+b]=H('150803')
    P['arm']=A
    return P
P=parts(); LEG=[nmlegs.legs(k) for k in range(8)]
skin=lambda c:c[0]>c[2]+22 and c[0]>c[1]+12 and lum(c)>50
HANDS={v for v,c in P['arm'].items() if v[1]>=75}
A=Arm3(P['arm'],(62,43.4),(60.8,60.6),(63.4,74.6),HANDS,up=18,fo=15); SH=(60,44.4)
BOOK=book(57,66)
HAND_=HANDS
TAG={}
def lined(S,on,c='050506'):
    out=dict(S)
    for x,y in S:
        for a,b in N4:
            v=(x+a,y+b)
            if v not in S and v in on and lum(S[x,y])>20: out[v]=H(c)
    return out
def frame(k,arm=True,cloak=True):
    C={}; T={}; ox,oy=OFF; dy=oy+RISE[k]; kf=(k+4)%8; back=COS(k,.35); L=LEG[k]
    def lay(S,name):
        for v,c in S.items(): C[v]=c; T[v]=name
    if kf in (3,4,5): lay(dim(A.turn(kf,(SH[0]+4,SH[1])),.66),'far-arm')
    if 'far' in L: lay(L['far'],'far-leg')
    if cloak: lay(lean(move(stretch(P['lining'],RISE[k],52,100),ox,oy),lambda y:-round(3.4*max(0,(y-52)/62)**1.25*swing(k,.35))),'lining')
    if 'far' in L: lay({v:c for v,c in L['far'].items()},'far-leg')
    lay(lean(move(stretch(P['far'],RISE[k],69,99),ox,oy),lambda y:round(-2.2*max(0,(y-69)/30)**1.1*back)),'far-panel')
    lay(L['near'],'near-leg')
    if k in (2,6):                                # the legs pass each other: the far half of the coat lies over the raised thigh
        FT=lean(move(stretch(P['far'],RISE[k],69,99),ox,oy),lambda y:round(3.2*math.sin(min(1,max(0,(y-68)/22))*math.pi/2))); lay(FT,'far-panel')
    lay(move(P['trunk'],ox,dy),'trunk')
    lay(lean(move(stretch(P['near'],RISE[k],69,100),ox,oy),lambda y:round(2.4*max(0,(y-70)/30)**1.15*back)),'near-panel')
    lay(lean(move(BOOK,ox,oy+round(.6*RISE[k])),lambda y:round(1.1*max(0,(y-66)/16)*COS(k,.7))),'book')
    if arm: lay(lined(A.turn(k,SH),set(C)),'near-arm')
    if cloak:
        s=-1.7*COS(k)
        def f(x,y): w=max(0,min(1,(73-x)/12))*max(0,min(1,(74-y)/22)); return s*w-4*max(0,(y-52)/62)**1.25*swing(k)
        lay(flowx(move(stretch(P['outer'],RISE[k],52,100),ox,oy),f),'cloak')
    lay(move(P['head'],ox,dy),'head')
    pinholes(C,T); TAG[k]=T; im=finish(C); p=im.load()
    for x in range(128):
        for y in range(123,128): p[x,y]=CL
    return im
if __name__=='__main__':
    from row import row
    F=[frame(k) for k in range(8)]
    for k,f in enumerate(F): f.save(f'w-nm-{k+1}.png')
    print(row(F,(8,14,100,126),'a.png',4,5),[f.getbbox() for f in F])
