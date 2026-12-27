# syst.py: the walks of the System, him and her, each out of ONE whole drawing by PixelLab (sm.png, sw.png): its parts only shift, lean and swing; what lay hidden goes on in the colours beside it; the legs are the accepted ones in the armour's own colours
import os,sys
HERE=os.path.dirname(os.path.abspath(__file__)); os.chdir(os.path.join(HERE,'..','scripts')); sys.path[:0]=[os.getcwd(),HERE]
from fin import *
from arm3 import Arm3
import smlegs
from sysdye import gold,skin
GR=[(0,'010506'),(.12,'0d151a'),(.22,'101e25'),(.34,'1a252b'),(.46,'1b3437'),(.56,'253c42'),(.68,'33464c'),(.79,'43595f'),(.9,'4d6065'),(1,'617982')]
TQ=[(0,'0d2c2d'),(.2,'264c4d'),(.4,'356665'),(.58,'418984'),(.74,'42a097'),(.88,'48c1af'),(1,'62dcc1')]
def snap(c,R): return min((H(h) for _,h in R),key=lambda q:sum((q[i]-c[i])**2 for i in range(3)))
def dye(c,up): return c if lum(c)<13 or skin(c) else snap(ramp(TQ,lum(c)/215),TQ) if gold(c) else snap(ramp(GR,min(1,lum(c)/150*up)),GR)
light=lambda c:c[1]>c[0]+34 and lum(c)>62
teal=lambda c:c[1]>c[0]+13
def shade(c,f=.56): return c if lum(c)<9 else (int(c[0]*f),int(c[1]*f+3),int(c[2]*f+4),255)
CFG={
 'sm':dict(img='sm.png',off=(-2,0),back_edge={44:57,45:57,46:56,47:55,48:55,49:54,50:53,51:53,52:52,53:52,54:51,55:51,56:50,57:50,58:49,59:49,60:49,61:48,62:48},
  wing=[(20,11),(60.4,11),(60.4,33.6),(57,35.4),(56,36.4),(54,37.2),(54,42),(53.9,47),(53,50.4),(52,55),(50,59.6),(48,61.5),(44.4,62.6),(44,67),(43.4,70),(39,79),(34,85),(26,85),(20,60)],root=('2e6f70','225659',60),
  cape=[(47.4,62),(52,62),(52,65),(53,67),(54,70),(54,74),(55,75),(55,87.4),(61.6,87.4),(62.6,91),(60,93.8),(56,98.6),(53,102),(50.6,103.4),(46,104),(43.4,107.4),(36,106.4),(33,102.4),(32.4,108),(31.4,115),(27,115),(20.4,104),(20.4,96),(36,82),(46.6,66)],leg=None,
  stray=[(37,101),(37,100),(38,100),(38,101),(39,99),(39,100),(39,101),(38,99)],strayout=0,neck=[(62,28),(72,30),(74,38),(72,43),(62,43)],under=[(50,46),(62,46),(66,70),(67,97),(60,100),(46,101),(48,92),(51,75),(51,60)],inside=('101e25','0d181e','192c30'),folds=((60,.16),(53,.22)),
  hem={33:101,34:102,35:103,36:104,37:105,38:106,46:104,47:103,48:102,49:102,50:103,51:104,52:105,53:104,54:102,55:103,56:104,57:102,58:100,59:101,60:103,61:102,62:99,63:98,64:100,65:98,66:96},
  back=[(38,56),(50,56),(52,57),(70,57)],trunk=lambda x,y:x>=(70 if y<50 else 63 if y<56 else 62),tright=lambda y:80 if y<56 else 77,
  hidden=('101e25','1a252b','192c30'),belt={63:'000205',64:'0d242a',65:'1b3437',66:'0d242a',67:'000205',68:'0d242a',69:'1a252b'},
  hip=[(60.6,69),(72,69),(72,75),(71,78),(70,81),(69,83),(67,85),(65,87),(57,87),(55.4,86),(55.4,80),(57,74)],hidehip=lambda x,y:x<=65 and y<84 or x<=61,hipc=('1a252b','253c42','33464c'),hipx=(55,11),farhip=(8,-1,69,79),
  arm=[(52.8,47.4),(61.6,47.4),(62,52),(61.8,57),(61,60),(62,64),(62,74),(65.9,75),(65.9,82),(64.6,84),(55,84),(55,74),(54,71),(53,68),(52,65),(51.6,63),(50,62),(50,57),(51,53.4)],sleeve=(53,('010506','1a252b','253c42','33464c','43595f','33464c','253c42','1a252b','010506')),
  fist=[(56,75),(63.9,75),(65,77),(65,80),(64,80.1),(64,82),(63,83),(57,83),(56,80)],S=(59.4,42.6),E=(55.4,60),Wr=(57.6,74.4),hand=75,fore=62,SH=(57.8,43),up=17.4,fo=15,swing=dict(back=(-26,-9),mid=(-3,13),front=(24,47)),sway=1.6,
  shoulder=[(54,37.6),(56,36),(58,33.9),(60,33),(65.6,33),(67,34),(68,35),(69,37),(70,39),(70,42),(72,42.8),(72,47),(70,49),(69,50),(62,50),(59,48.2),(56,47),(53.9,45.4),(53,45),(53,42),(54,41)],
  head=[(59.6,16),(80,16),(80,36.9),(73,36.9),(73,36),(70,36),(69,34.4),(66,34.6),(64,33.2),(60,32.6)]),
 'sw':dict(img='sw.png',off=(-2,0),
  wing=[(20,11),(60.4,11),(60.4,16),(58.2,20),(58.2,30),(59.4,31),(59.4,34.9),(58,35),(57,36),(57,38),(55.9,38),(55.9,39),(55,39),(54,40),(54,42),(53,42),(53,43),(52,43),(52,45),(51,45),(51,47),(50,47),(50,54),(49,54),(49,55),(48,57),(46,61),(43,66),(42,69.4),(37.4,70),(37.4,78),(32.4,80),(32.4,85),(26,85),(20,60)],root=('2b7671','285e5c',58),
  cape=[(49,62),(52,62),(52,66),(53,68),(54,74),(54,84),(55,88),(58,88),(62,88.6),(69.6,89),(70,93),(69,97),(67,101),(64,105),(62.6,109.4),(60,109.4),(55,107),(48,107),(40,108),(31,107),(30.6,115),(28,115),(22,106),(20.6,102.6),(18.4,106),(16,106),(16,98),(24,88),(34,85.4),(42,77),(47,69)],
  leg=[(62,88),(66,90),(62,97),(60,100),(54,101.4),(50,104),(47,107),(42,111),(39.4,113.4),(39,122),(33,122),(30.8,114),(30.8,106),(36,103.4),(42,96.6),(46,92.6),(51,91.6),(54,92)],
  stray=[(40,81)],strayout=1,neck=[(62,31),(72,33),(74,38),(72,43),(62,43)],under=[(52,46),(64,46),(68,70),(69,90),(66,98),(60,104),(50,105),(32,106),(38,100),(46,88),(51,75),(52,60)],inside=('101a20','0b151d','1c252b'),folds=((62,.12),(54,.30)),
  hem={31:109,32:107,33:106,34:106,35:107,36:108,37:107,38:106,39:105,40:106,41:107,42:106,43:105,44:104,45:105,46:106,47:105,48:104,49:105,50:106,51:105,52:104,53:104,54:105,55:106,56:106,57:107,58:108,59:109,60:109,61:109,62:108,63:106,64:105,65:103,66:101,67:99,68:97,69:95},
  back=[(38,58),(46,58),(50,59),(54,60.4),(60,61),(65,60.4),(70,60)],trunk=lambda x,y:x>=(71 if y<50 else 64 if y<57 else 62),tright=lambda y:81 if y<54 else 79 if y<55 else 78 if y<57 else 77 if y<60 else 76,
  hidden=('101a20','161a20','1c252b'),belt={64:'000205',65:'161a20',66:'29353c',67:'161a20',68:'000205',69:'161a20',70:'1c252b'},
  hip=[(60.6,69.6),(73,69.6),(73,75),(72,78),(71,81),(70,83),(69,84),(67,86),(64,88),(61,88),(59,85.4),(58.6,80),(59,74)],hidehip=lambda x,y:x<=63 and y<83 or x<=60 and y<84,hipc=('1c252b','253c42','29353c'),hipx=(58,12),farhip=(8,-1,70,79),
  arm=[(54,49.4),(62,50.6),(64,52),(64,55),(62,57),(61,60),(61,75),(63,75.6),(63,80),(64,82),(62,84),(54,84),(54,75),(53,70),(52.4,66),(52,64),(51,62.9),(51,57.1),(52,57),(52,56),(54,55.9)],sleeve=(55,('010506','1c252b','253c42','374850','414f57','253c42','1c252b','010506')),
  fist=[(55,76),(61,76),(62,77),(62,81),(61,82),(61,83),(55,83)],S=(59.4,42.6),E=(55.4,59.2),Wr=(56.8,74.2),hand=76,fore=63,SH=(57,43),up=16.6,fo=14.8,swing=dict(back=(-21,-7),mid=(-3,11),front=(18,38)),sway=1.4,
  shoulder=[(60,35),(67,35),(68,37.4),(69,39),(70,41),(70,44.6),(71,45),(71,48.9),(69,49.9),(62,51),(58.6,50.4),(56,49.9),(54,49.6),(54,46.6),(55,45),(55,43),(56,42.6),(56,41),(57,40),(58,39),(59,37.4)],
  head=[(59,18.6),(82,18.6),(82,33),(77.4,34.6),(77.4,36.9),(73,36.9),(73,36),(71,36),(71,34.9),(59,34.9)],
  hair=[(57,36),(59,36),(59,39),(57,41),(56,43),(55,45),(54.9,48),(54,54),(53,57),(49.6,57),(49.6,47),(51,45),(52,43),(53,42),(54,40),(55,39),(56,38)])}
def steady(S,y1):
    """the edge of a turned arm: no single row that sticks out or falls in by itself (the hand keeps its shape)"""
    for _ in range(2):
        for side in (1,-1):
            E={}
            for x,y in S: E[y]=min(E.get(y,(999,0)),(side*x,x))
            for y in sorted(E):
                if y>=y1 or y-1 not in E or y+1 not in E: continue
                a,b,c=E[y-1][0],E[y][0],E[y+1][0]
                if b<min(a,c):
                    for i in range(b,min(a,c)): S.pop((side*i,y),None)
                    E[y]=(min(a,c),0)
                elif b>max(a,c):
                    for i in range(max(a,c),b): S[side*i,y]=S.get((side*i,y-1)) or S.get((side*i,y+1)) or S[side*b,y]
                    E[y]=(max(a,c),0)
    return S
REST=0
BOOT=[(115,84,'k'),(116,84,'d k k k'),(117,84,'d e e e k k k'),(118,84,'c d e f f e d k'),(119,84,'c c d d e e d c k'),(120,84,'b c c c d c c b k'),(121,84,'a b b b k k k k'),(122,77,'k k k k k k k k k k k')]
class System:
    def __init__(s,k):
        s.k=k; s.c=C=CFG[k]; s.im=load(os.path.join(HERE,C['img'])); s.a=s.im.load(); s.OFF=C['off']; s.HEAD=poly(C['head']); s.P=s.parts(); s.TAG={}
        if k=='sm': L=smlegs.bird('birdlegs'); s.D=(3,1,-2,-5,-2,0,1,2); s.LEG=[{v:(K if lum(c)<14 else dye(c,1.5)) for v,c in l.items()} for l in L]; s.top=0
        else: L=smlegs.bird('birdwlegs','legsw'); s.D=(4,2,-1,-2,-1,0,0,2); s.LEG=[{v:(K if lum(c)<14 else dye(c,1.18)) for v,c in l.items()} for l in L]; s.top=70
        hand={v for v in s.P['arm'] if v[1]>=C['hand']}; s.A=Arm3(s.P['arm'],C['S'],C['E'],C['Wr'],hand,rest=REST,up=C['up'],fo=C['fo'],**C['swing'])
    def cut(s,P): return {v:s.a[v] for v in (poly(P) if not isinstance(P,set) else P) if s.a[v][3]}
    def at(s,y):
        B=s.c['back']
        for (y0,x0),(y1,x1) in zip(B,B[1:]):
            if y0<=y<=y1: return round(x0+(x1-x0)*(y-y0)/(y1-y0))
        return round(B[-1][1])
    def parts(s):
        a,C=s.a,s.c; P={}; IN,DK,FO=map(H,C['inside'])
        # the wing; its root goes on under the shoulder
        w={v:c for v,c in s.cut(C['wing']).items() if teal(c) or light(c)}; r0,r1,xr=C['root']
        BE=C.get('back_edge')
        if BE:                                # the wing's own root: it goes under the shoulder and ends on a slant, the arm's old outline left out
            for v in [v for v,c in w.items() if v[0]>=49 and v[1]>=36 and lum(c)<40 or v==(53,46)]: w.pop(v)
            for y in (33,34,35):               # behind the pauldron's top
                for x in range(max(x for x,yy in w if yy==y)+1,60): w[x,y]=H('357572')
            for y in range(36,60):
                X=[x for x,yy in w if yy==y]; m=max(X); R=BE.get(y,61)-1
                for i,x in enumerate(range(m+1,R+1)): w[x,y]=ramp([(0,'42a097'),(.4,'357572'),(1,'2c5258')],min(1,(i+(1 if R-m>1 else 0))/4))
        else:
            for y in range(36,53):
                X=[x for x,yy in w if yy==y]
                if X:
                    m=max(X)
                    for x in range(m+1,xr): t=(x-m)/(xr-m); w[x,y]=ramp([(0,'42a097'),(.25,'357572'),(.55,'2c5258'),(1,'1b3437')],t)
        P['wing']=w
        # the torn cloak, whole behind body and leg
        leg=poly(C['leg']) if C['leg'] else set(); S={v:c for v,c in s.cut(C['cape']).items() if v not in leg and (not light(c) or v[1]>=88)}
        for v in poly(C['under'])|{v for v in leg if v[1]<C['hem'].get(v[0],0)}: S.setdefault(v,IN)
        for x,low in C['hem'].items():
            for y in range(88,118):
                if y>low and ((x,y) not in S or x>=33 or s.k=='sw'): S.pop((x,y),None)
                elif 88<=y<=low and ((x,y) not in S or x>45 and lum(S[x,y])<9): S[x,y]=IN
            S[x,low]=K
        for y in range(62,104):
            for x0,sl in C['folds']:
                x=round(x0-(y-62)*sl)
                for i in ((0,1) if y<76 else (0,1,2)):
                    if S.get((x+i,y))==IN: S[x+i,y]=FO
        if BE:                                # the cloak goes up under the pauldron like cloth: dark outline, the lighter turned edge, the inside
            for y,e in BE.items():
                for x in range(44,e): S.pop((x,y),None)
                S[e,y]=H('000205'); S[e+1,y]=H('273038' if y>=57 else '1b3437' if y>=50 else '192c30'); S[e+2,y]=H('1a252b')
                S[e+3,y]=H('000205') if y>=53 else IN
                for x in range(e+4,61): S[x,y]=IN
        for v in C['stray']:
            if v in S: S[v]=IN
            if a[v][3] and C['strayout']: S.pop(v,None)
        s.SQ=[]; L_={v:c for v,c in S.items() if v[1]>=88 and light(c)}
        for g in groups(draw(L_).load()):
            g=set(g)|{(x+i,y+j) for x,y in g for i,j in N4 if (x+i,y+j) in S and S[x+i,y+j][1]>S[x+i,y+j][0]+26}
            s.SQ.append({v:S[v] for v in g})
            for x,y in sorted(g): S[x,y]=next((S[x+d,y] for d in (-1,-2,1,2,3,4) if (x+d,y) in S and (x+d,y) not in g and lum(S[x+d,y])>9),IN)
        P['cape']=S; P['neck']={v:H(C['hidden'][1]) for v in poly(C['neck'])}
        # the trunk with collar, crystal and belt, whole under arm and shoulder
        T={}; tr=C['trunk']
        for y in range(35,71 if s.k=='sw' else 70):
            x0=s.at(max(38,y))
            for x in range(x0,C['tright'](y)+1):
                c=a[x,y]
                if (x,y) in s.HEAD: continue
                if tr(x,y): 
                    if c[3]: T[x,y]=c
                elif y>=39: t=(x-x0)/8; T[x,y]=H(C['belt'][y]) if y in C['belt'] else H(C['hidden'][0 if t<.3 else 1 if t<.75 else 2])
            if y>=39: T[x0,y]=K
        P['trunk']=T
        # the hip plate, whole under the hand
        h={}; hx,hw=C['hipx']
        for x,y in poly(C['hip']):
            c=a[x,y]
            if C['hidehip'](x,y) or not c[3]: t=(x-hx)/hw; c=H(C['hipc'][0 if t<.3 else 1 if t<.66 else 2])
            h[x,y]=c
        for y in range(69,88):
            X=[x for x,yy in h if yy==y]
            if X and (s.k=='sm' and y<82 or s.k=='sw' and y<84): h[min(X),y]=H('000205')
        P['hip']=h; dx,dy,x0,x1=C['farhip']; P['farhip']={(x+dx,y+dy):shade(c,.6) for (x,y),c in h.items() if x0<=x+dx<=x1}
        # the arm up to the shoulder, the shoulder's plate, the head
        A={v:c for v,c in s.cut(C['arm']).items() if not (light(c) and v[1]<58)}; x0,cs=C['sleeve']
        for y in range(38,52):
            for x,c in zip(range(x0,99),cs): A.setdefault((x,y),H(c))
        # the gauntlet: a closed fist without the gaps through which the hip showed
        HA=poly(C['fist']); G={v:a[v] for v in HA if a[v][3] and lum(a[v])>=9}
        for v in HA:
            if v not in G and sum((v[0]+i,v[1]+j) in G for i,j in N4)>=2: G[v]=H('0d181e')
        for v in [v for v in A if v[1]>=C['hand']]: A.pop(v)
        A.update(G)
        for y in range(C['fore'],C['hand']):   # the forearm without its drawn outline: every turn gets a new, even one
            X=sorted(x for x,yy in A if yy==y)
            for Q in (X,X[::-1]):
                for x in Q[:2]:
                    if (x,y) in A and lum(A[x,y])<14: A.pop((x,y)); continue
                    if (x,y) in A and lum(A[x,y])<=31: A[x,y]=H('1c252b')          # dark steel, light enough to get its outline
                    break
        P['arm']=A; P['shoulder']={v:c for v,c in s.cut(C['shoulder']).items() if not c[0]>c[2]+12 and not (light(c) and v[1]<44 and v[0]<=min(x for x,y in poly(C['shoulder']) if y==v[1])+1)}; P['head']={v:a[v] for v in s.HEAD if a[v][3]}
        # her hair: down the back to the waist, in front of the wing; what shoulder and arm hid goes on in the same locks
        P['hair']={}
        if 'hair' in C:
            h=s.cut(C['hair']); AX=[(34,62),(37,59.4),(40,56.4),(44,54.2),(48,53),(52,52.6),(56,52.6),(60,53),(64,53.6),(68,54)]
            def ax(y):
                for (y0,x0),(y1,x1) in zip(AX,AX[1:]):
                    if y0<=y<=y1: return x0+(x1-x0)*(y-y0)/(y1-y0)
            for y in range(34,68):
                m=ax(y); w0,w1=(-3,5) if y<57 else (-3+(y-57)*.22,5-(y-57)*.36)
                for x in range(math.ceil(m+w0),math.floor(m+w1)+1):
                    u=round(x-m-(.8 if y>50 else 0)*math.sin((y-50)/4)); h.setdefault((x,y),H({-3:'010506',-2:'142b31',-1:'234f4f',0:'1d3f41',1:'142b31',2:'0d242a',3:'1d3f41',4:'142b31',5:'010506'}.get(u,'0d242a')))
                for x in (math.floor(m+w1)+1,): h.setdefault((x,y),H('010506'))
                if y>=57: h[max(50,math.ceil(m+w0)-1),y]=H('010506')
            P['hair']=h
        return P
    def near_leg(s,k):
        L=lean({v:c for v,c in s.LEG[k%8].items() if v[1]>=s.top+RISE[k%8]},lambda y:round(s.D[k%8]*max(0,min(1,(y-80)/38))))
        if s.k=='sm' and k%8==0:              # the boot that lands: a plated toe, only a little raised
            for v in [v for v in L if v[0]>=84 and v[1]>=113 or v[1]==122]: L.pop(v)
            for y,x,row in BOOT:
                for i,c in enumerate(row.split()): L[x+i,y]=H({'k':'000205','a':'101e25','b':'1a252b','c':'1b3437','d':'253c42','e':'33464c','f':'43595f'}[c])
        return L
    def far_leg(s,k): return move({v:shade(c) for v,c in s.near_leg(k+4).items()},1,0)
    def wing(s,k,lag=.3,reach=3.0):
        r=RISE[int(round(k-lag))%8]
        def f(x,y): low=max(0,(y-46)/42); up=max(0,(34-y)/20); return -(reach*low**1.2*swing(k,lag))+1.0*up*swing(k,lag+.4)
        return move(flowx(s.P['wing'],f),s.OFF[0],s.OFF[1]+r)
    def cape(s,k):
        f=lambda x,y:-3.5*max(0,(y-58)/54)**1.3*swing(k,.5+.5*max(0,(58-x)/40)); M=flowx(stretch(s.P['cape'],RISE[k],60,112),f)
        for q in s.SQ:                        # the little squares of light ride on the cloth, whole
            cx,cy=round(sum(x for x,_ in q)/len(q)),round(sum(y for _,y in q)/len(q)); Y=next((Y for d in (0,-1,1,-2,2) for Y in (cy+d,) if round(Y-RISE[k]*(1-max(0,min(1,(Y-60)/52))))==cy),cy); dx=round(f(cx,Y))
            for (x,y),c in q.items():
                if (x+dx,y+Y-cy) in M: M[x+dx,y+Y-cy]=c
        return move(M,*s.OFF)
    def lined(s,S,on,c='05080b',least=20):
        out=dict(S)
        for x,y in S:
            for a,b in N4:
                v=(x+a,y+b)
                if v not in S and v in on and lum(S[x,y])>least: out[v]=H(c)
        return out
    def frame(s,k,cloak=True):
        P,c=s.P,s.c; C={}; T={}; ox,oy=s.OFF; dy=oy+RISE[k]; kf=(k+4)%8; back=COS(k,.35); SH=c['SH']
        def lay(S,name):
            for v,q in S.items(): C[v]=q; T[v]=name
        if kf in (3,4,5): lay({v:shade(q,.6) for v,q in steady(s.A.turn(kf,(SH[0]+5,SH[1])),dy+c['hand']-2).items()},'far-arm')
        if cloak: lay(s.cape(k),'cape')
        lay(s.far_leg(k),'far-leg')
        lay(lean(move(stretch(P['farhip'],RISE[k],69,84),ox,oy),lambda y:round(-1.7*max(0,(y-70)/18)**1.1*back)),'far-hip-plate')
        lay(s.near_leg(k),'near-leg')
        if cloak: lay(s.wing(k),'wing')
        if P['hair']: lay(lean(move(P['hair'],ox,dy),lambda y:-round(1.7*max(0,(y-dy-42)/25)**1.3*swing(k,.6))),'hair')
        lay(move(P['neck'],ox,dy),'trunk'); lay(move(P['trunk'],ox,dy),'trunk')
        lay(lean(move(stretch(P['hip'],RISE[k],69,83),ox,oy),lambda y:round(2.0*max(0,(y-70)/20)**1.1*back)),'hip-plate')
        SHO=move(P['shoulder'],ox-round(c['sway']*COS(k)),dy); left={}
        for x,y in SHO: left[y]=min(left.get(y,999),x)
        lay(s.lined(steady({v:q for v,q in s.A.turn(k,SH).items() if not (v[1]<=dy+45 and v[0]<=left.get(v[1],0))},dy+c['hand']-2),{v for v in C if not (v[1]<=dy+45 and v[0]<left.get(v[1],0))}),'near-arm')
        lay(move(P['head'],ox,dy),'head')
        lay(s.lined(SHO,{v for v in C if T[v]!='head'}),'near-shoulder')
        for g in groups(draw({v:q for v,q in C.items() if T[v]=='hair'}).load())[1:]:
            if len(g)<=3:
                for v in g: C.pop(v,None); T.pop(v,None)
        pinholes(C,T,('hair','lock','wing','head')); s.TAG[k]=T; im=finish(C,{v for v in C if T[v] in ('head','wing')}); p=im.load()
        for x in range(128):
            for y in range(123,128): p[x,y]=CL
        for y in (120,121,122):
            for x in range(2,126):
                if p[x,y][3] and not p[x-1,y][3] and not p[x,y-1][3] and not p[x-1,y-1][3] and p[x+1,y][3]: p[x,y]=CL
        return im
if __name__=='__main__':
    from row import row
    for k in sys.argv[1:] or CFG:
        n=System(k); F=[n.frame(i) for i in range(8)]
        for i,f in enumerate(F): f.save(f'w-out-{k}-{i+1}.png')
        print(k,row(F,(10,8,102,126),f'w-out-row-{k}.png',4,5),[f.getbbox() for f in F]); print(row([draw(S) for S in n.P.values()],(12,10,84,118),f'w-out-parts-{k}.png',5,4),list(n.P))
