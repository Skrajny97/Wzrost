# narr.py: the walks of the Narrator, him and her, each out of ONE whole drawing by PixelLab (nm.png, nw.png; her head, hair, clasp and embroidered front out of nw-head.png, painted over the same figure): its parts only shift, lean and swing; what lay hidden goes on in the colours beside it; the legs are the accepted ones in the drawing's own colours
import os,sys
HERE=os.path.dirname(os.path.abspath(__file__)); os.chdir(os.path.join(HERE,'..','scripts')); sys.path[:0]=[os.getcwd(),HERE]
from fin import *
from arm3 import Arm3
import nmlegs,nflegs
gold=lambda c:c[0]>c[2]+24 and c[0]>c[1]+4 and lum(c)>60
hairy=lambda c:c[0]>c[2]+30 and c[0]>c[1]+12
skin=lambda c:c[0]>c[2]+34 and c[0]>c[1]+30 and lum(c)>50
blue=lambda c:c[2]>c[0]+10
CFG={
 'nm':dict(img='nm.png',shift=0,off=(-1,0),waist=67,belt=((63,'050205'),(64,'28252c'),(65,'14131a'),(66,'1c1a22'),(67,'000106')),x0=58,vis=60,tright=lambda y:77 if y<63 else 76,sk=1,farx=75.2,tol=3.2,
  edge=[(71.5,46),(69.5,47),(68,48),(66.5,49),(64.5,50),(62.6,51),(61.5,52),(59.6,53),(58.5,54),(57,55),(56,56),(55,57),(54,58),(53,59),(52,60),(51,61),(50,62.5),(49,64.5),(48,66.5),(47,68.5),(46,70.5),(45,72),(44,73.4),(43,75.6),(42,77.6),(41,79),(40,80.4),(39,82),(38,83.6),(37,85.6),(36,87.6),(35,89.6),(34,92),(33,94),(32,97),(31.6,104),(32.4,110.6)],
  head=[(57,15),(82,15),(82,39.9),(79,41),(79,54),(76,54),(76,47),(71,47),(70.9,42),(69,41),(68,40.9),(66,40),(64.9,39),(62,38),(58,38),(57,36)],
  arm=[(50,64),(52.4,60),(55,57),(59,56),(59,74.6),(60,76),(61,78),(61,82),(59,84),(52,84),(50.9,80),(50,74)],
  S=(57.8,42.4),E=(55.4,59.6),Wr=(54.6,73.6),hand=75,SH=(59.8,43.2),up=17.2,fo=14.8,swing=dict(back=(-26,-9),mid=(-3,13),front=(24,47)),
  book=(59,66,70,81),bookleft=56,hem=110,right=73,border=[(73,86),(73,103),(72,111)],bordc=('6a5940','7c6b52'),skirt=lambda x:86.9+(x-51)*.36,
  wave=[(20,101.6),(33,101.4),(38,102.4),(42,104.6),(46,107.4),(50,109.4),(54,109.6),(58,108.8),(61,108),(64,108.8),(67,110),(74,110.6)],
  sky=[[(56,50),(50,62),(50,82),(50.4,85.4),(52,87),(52,91.9),(50,93.4),(48,96),(44,99),(41,101.9),(38,102.4),(34,101.4),(28,103),(26,90),(40,60)],[(68.6,94.4),(66,96.4),(65,97),(64,98),(62,99),(61,102),(56,102),(52,104.6),(49.4,107.6),(50,110),(60,109.4),(66,111),(73,112),(73,100.4),(71.9,99.9),(71,93.6)]],line=[(51,91),(57,95),(64,98)],nostar=[(48,74)],stars={(54,98):'8b8c94',(57,90):'c5c4cb',(50,102):'8b8c94',(68,86):'8b8c94',(63,92):'8b8c94'},
  TR=[(0,'05060b'),(.22,'151823'),(.42,'1b1f2c'),(.6,'212732'),(.8,'2a2e3a'),(1,'374049')],BO=[(0,'050205'),(.2,'14131a'),(.42,'1c1a22'),(.6,'232123'),(.8,'2e2c30'),(1,'39363a')],legs=nmlegs),
 'nw':dict(img='nw.png',shift=0,off=(-1,0),waist=67,belt=((63,'000106'),(64,'272734'),(65,'151523'),(66,'1c1c2b'),(67,'000106')),x0=58,vis=60,tright=lambda y:76 if y<56 else 75,sk=2,farx=73.8,tol=1.8,
  edge=[(67,47),(65.6,48),(64,49),(62,50),(60.6,51),(58,52),(57,53),(56,54),(54,55),(53,56),(52,57),(51,58),(50,59.5),(49,61.5),(48,64),(47,66.5),(46,68.5),(45,70.5),(44,72),(43,73),(42.4,74.4),(41,76),(40,77),(39,78),(38,79),(37,80.6),(36,82),(35,83.4),(34,85.4),(33,87.4),(32,89.5),(31,92.5),(30.4,95),(30,98),(30,112)],
  head=[(54,15),(82,15),(82,34),(78,37.9),(67.9,37.9),(66.9,39),(66.9,42.4),(65,43.9),(63,42),(63,40.9),(60,39.9),(56,39),(54,38)],
  lock=[(67,38),(76,38),(78.4,41),(79.4,46),(79.4,53),(78,59.6),(75.4,59.6),(74.6,55),(73,59.6),(69.4,59.6),(69.9,53),(68.4,48),(66.9,43)],
  arm=[(50.4,62),(53,57.6),(55,56),(58,56),(57.9,72),(59.4,74),(59.4,79),(58.4,82.9),(52.4,82.9),(51,80),(50.9,73)],
  S=(57,42.4),E=(54.6,59),Wr=(54.4,72.6),hand=73,SH=(58.8,43.2),up=16.6,fo=14.2,swing=dict(back=(-22,-8),mid=(-3,11),front=(19,38)),
  himg='nw-head.png',hhead=[(54,15),(82,15),(82,34),(78,38),(76,38.9),(74,39),(74,42),(76,42.9),(68,43),(65,43.9),(63,42),(63,40.9),(60,39.9),(55,39)],
  near=[(66.9,35),(69,36),(72,39.9),(73,41),(73,45.9),(72,46.5),(73,50),(73,54.9),(72,56),(71,59),(71.4,63),(68.4,63),(66.9,59),(66.9,55),(67.9,53),(66,51),(65.9,46.5),(67.9,45),(67.9,42),(66.9,41)],
  farl=[(73.9,39),(76,37),(77.9,37),(79,39),(81,41),(81,56),(80,59),(78.9,59),(77.9,56),(77.9,52),(76.9,50),(76.9,43),(76,43),(75.9,42),(73.9,42)],
  clasp=[(73,43),(76,43),(77,44.9),(77,47),(76,48),(73,48),(72,47),(72,44)],
  book=(58,67,69,81),bookleft=55,hem=110,right=71,border=[(71,86),(71,98),(70,104),(69,109)],bordc=('6d5138','7c6244'),skirt=lambda x:min(91.4,86.9+(x-52)*.36),
  wave=[(20,103.4),(31,104.4),(40,105),(43,107),(48,108),(54,109),(60,109.6),(74,109.6)],
  sky=[[(56,50),(50,61),(50,80),(51.9,81),(51.9,86.9),(54,88),(56,89),(58,90),(58,91.9),(57,92.9),(56,93.9),(55,94.9),(54,95.9),(53,96.9),(52,97.9),(52,102.9),(51,103.9),(50,105.9),(49,106.9),(48,108),(42,107.9),(40,105.9),(31,105.4),(28,103),(28,92),(40,60)],[(69,94),(66.6,97),(65.6,99.4),(63,101.4),(61,104),(59,106.4),(57,108.4),(57,110),(70,110),(71,104),(71,98),(70.4,94)]],nostar=[(47,74)],stars={(56,99):'9693b0',(60,95):'d8d8e6',(53,105):'9693b0',(66,87):'9693b0',(57,84):'d8d8e6'},
  TR=[(0,'05050b'),(.25,'151523'),(.5,'272734'),(.76,'302f42'),(1,'3b3b4c')],BO=[(0,'050205'),(.28,'14131a'),(.55,'1c1a22'),(.8,'28252c'),(1,'302e33')],legs=nflegs)}
def even(S,y0,out='050506'):
    """the outer edge at the back after a lean: no row sticks out or falls in by itself"""
    R={}
    for x,y in S: R[y]=min(R.get(y,999),x)
    for y in sorted(R):
        if y<y0 or y-1 not in R or y+1 not in R: continue
        a,b,c=R[y-1],R[y],R[y+1]
        if b<min(a,c):
            for x in range(b,min(a,c)): S.pop((x,y),None)
            R[y]=min(a,c); S[R[y],y]=H(out)
        elif b>max(a,c):
            for x in range(max(a,c),b): S[x,y]=H(out)
            R[y]=max(a,c)
    return S
class Narrator:
    def __init__(s,k):
        s.k=k; s.c=C=CFG[k]; im=load(os.path.join(HERE,C['img'])); s.im=Image.new('RGBA',im.size,CL); s.im.paste(im,(C['shift'],0)); s.a=s.im.load(); s.OFF=C['off']; C['legs'].TR=C['TR']; C['legs'].BO=C['BO']; s.LEG=[C['legs'].legs(i) for i in range(8)]; s.HEAD=poly(C['head']); s.ARMP=poly(C['arm']); s.P=s.parts(); hand={v for v in s.P['arm'] if v[1]>=C['hand']}
        s.A=Arm3(s.P['arm'],C['S'],C['E'],C['Wr'],hand,rest=.35,up=C['up'],fo=C['fo'],**C['swing']); s.TAG={}
    def edge(s,y):
        E=s.c['edge']
        for (x0,y0),(x1,y1) in zip(E,E[1:]):
            if y0<=y<=y1: return x0+(x1-x0)*(y-y0)/(y1-y0)
        return E[0][0] if y<E[0][1] else E[-1][0]
    def low(s,x):
        Q=s.c['wave']
        if Q:
            for (a,p),(b,q) in zip(Q,Q[1:]):
                if a<=x<=b: return p+(q-p)*(x-a)/(b-a)
        t=max(0,min(1,(x-26)/24)); return s.c['hem']-7.4*(1-t*t*(3-2*t))
    def goldat(s,y):
        G=[x for x in range(16,74) if s.a[x,y][3] and gold(s.a[x,y]) and abs(x-s.edge(y))<s.c['tol']]; return max(G) if G else round(s.edge(y))
    def parts(s):
        a,C=s.a,s.c; P={}; her=s.k=='nw'; P['head']={v:a[v] for v in s.HEAD if a[v][3]}
        P['lock']={}; P['far-lock']={}; P['clasp']={}; old=set(); front={}
        if her:
            h=load(os.path.join(HERE,C['himg'])).load(); old={v for v in poly(C['lock']) if a[v][3] and (hairy(a[v]) or a[v][0]>a[v][2]+10) and v not in P['head']}; warm=lambda c:c[3] and c[0]>c[2]+16 and c[0]>c[1]+8 and lum(c)>18
            # the hood in the cloak's own blue, its brim in the cloak's gold
            CLOTH={'3b3a57':'3a3b61','3b3b4c':'38354d','323251':'313356','2a2c4f':'2a2c4d','24223d':'232143','c0a276':'c8ab72','ad926b':'b89c68','85735d':'9f8558'}; q=lambda v:H(CLOTH[HX(h[v])]) if HX(h[v]) in CLOTH and not (v[0]>=72 and v[1]>=27) else h[v]
            P['lock']={v:h[v] for v in poly(C['near']) if warm(h[v])}; P['far-lock']={v:h[v] for v in poly(C['farl']) if warm(h[v]) and v not in P['lock'] and HX(h[v]) not in ('dca581','b58163')}; GOLD={'c0a276':'d9b56c','6a5747':'8f6c3b','5c5a60':'6d512d'}; P['clasp']={v:H(GOLD.get(HX(h[v]),HX(h[v]))) for v in poly(C['clasp']) if h[v][3] and v not in P['lock']}; P['clasp'][74,45]=H('f0d28c')
            P['head']={v:q(v) for v in set(s.HEAD)|poly(C['hhead']) if h[v][3] and v not in P['lock'] and v not in P['far-lock']}
            hair=set(P['lock'])|set(P['far-lock']); front={(x,y):(h[x,y] if (x,y) not in hair and (x,y) not in P['clasp'] and h[x,y][3] and not warm(h[x,y]) else H('28252c' if x<74 else '14131a')) for y in range(43,63) for x in range(70,77)}
        # the cloak over the shoulder, its outer side
        o={}
        for y in range(36,111):
            g=s.goldat(y) if y>=47 else (72 if y>=42 else 69)
            for x in range(12,g+1):
                if a[x,y][3] and (x,y) not in s.HEAD and not (y<48 and x>69 and hairy(a[x,y])): o[x,y]=a[x,y]
            if y>=48: o[g+1,y]=H('07070f')
        for y in range(33,44):
            for x in range(63 if y<39 else 60,72): o.setdefault((x,y),H('161632'))
        for g in groups(draw(o).load())[1:]:
            for v in g: o.pop(v,None)
        P['outer']=o
        # its inside: the drawing where it shows, the same night in folds where coat, arm, book and legs lie on it
        l={}; SEEN=set().union(*map(poly,C['sky']))
        for y in range(47,111):
            for x in range(24,C['right']+1):
                c=a[x,y]; e=s.edge(y)
                if x<=e+1.4: continue
                vis=c[3] and (x,y) in SEEN and lum(c)>=14 and not (c[0]>c[2]+40 and c[0]>c[1]+34) and not (x>=66 and c[0]>c[2]+16)
                if vis and not (gold(c) and abs(x-e)<2.6): l[x,y]=c
                elif y<=s.low(x): q=(x+(y-60)*.30)%9; l[x,y]=H('1b1c3c' if 2<=q<5.4 else '161734' if q<2 or q<7 else '10112a')
        s.SKY=[]; night=lambda c:c[2]>=c[0]+20 and lum(c)<52 or lum(c)<24; BR={v for v in SEEN if v in l and (gold(l[v]) or lum(l[v])>52)}
        for g in groups(draw({v:l[v] for v in BR}).load()):
            g=set(g)|{(x+i,y+j) for x,y in g for i,j in N8 if (x+i,y+j) in SEEN and (x+i,y+j) in l and not night(l[x+i,y+j])}
            if any(v in C['nostar'] for v in g): S_={}
            else: S_={v:l[v] for v in g}
            for x,y in sorted(g): l[x,y]=next((l[x+d,y] for d in (-1,-2,-3,1,2,3,4,5,6) if (x+d,y) in l and (x+d,y) not in g and night(l[x+d,y])),H('161632'))
            if S_: s.SKY.append(S_)
        for v,c in C['stars'].items():
            if v in l and v not in SEEN: s.SKY.append({v:H(c)})
        if 'line' in C:                       # the constellation goes on where the leg hid it
            Q=seg(C['line']); g={v:H('a8936d' if i%3 else '917e62') for i,v in enumerate(Q)}; g.update({v:H('ebd7a3') for v in C['line']}); near={(x+i,y+j) for x,y in g for i,j in N8}|set(g)
            for q in [q for q in s.SKY if any(v in near for v in q) and any(gold(c) for c in q.values())]: g={**g,**q}; s.SKY.remove(q)
            s.SKY.append(g)
        for y in range(48,102):
            x0=min((x for x,yy in l if yy==y),default=None)
            if x0:
                for i in range(1,6): l.setdefault((x0-i,y),H('10112a'))
        for x,y in seg(C['border']):
            for u in range(x+1,78): l.pop((u,y),None)
            l[x,y]=H(C['bordc'][0 if y%4 else 1]); l[x+1,y]=H('07070f')
        for x in range(26,C['right']):
            Y=[y for y in range(88,112) if (x,y) in l]
            if Y: l[x,max(Y)]=H('07070f')
        P['lining']=l
        # the coat: its breast and belt, whole also where the arm hung
        t={}; x0=C['x0']
        for y in range(44,C['waist']+1):
            for x in range(x0,C['tright'](y)+1):
                c=a[x,y]; vis=c[3] and x>=C['vis'] and x>s.edge(y)+1.4 and (x,y) not in s.HEAD and (x,y) not in old and not gold(c)
                if vis: t[x,y]=c
                elif (x,y) not in s.HEAD: u=(x-x0)/10; t[x,y]=H('0d0d12' if u<.14 else '161519' if u<.4 else '1f1d21' if u<.8 else '28252c')
        if her:
            for v in [v for v in t if 64<=v[0]<70 and 48<=v[1]<=62 and lum(t[v])>70]: t[v]=H('28252c')
            t.update(front)
        for x in range(x0+1,C['vis']+1):
            for y,c in C['belt']: t[x,y]=H(c)
        for y in range(44,C['waist']+1): t[x0,y]=K
        P['trunk']=t
        # the near half of its skirt
        k={}; B=C['book']
        for y in range(C['waist'],94):
            for x in range(50,74):
                c=a[x,y]
                if not c[3]: continue
                front=max((X for X in range(66,74) if a[X,y][3] and abs(a[X,y][0]-a[X,y][2])<26 and lum(a[X,y])>80),default=None)
                if front and x<=front and y<=C['skirt'](x) and (y>=B[3] and not skin(c) and c[0]<=c[2]+7 or x>=B[2]): k[x,y]=c
        for y in range(C['waist'],86):                    # where arm, hand and book hung before it
            lo=round({66:57,69:56,72:55,75:53.6,78:52.4,81:51.2,84:50.4}.get(y-y%3,50.4))+C['sk']
            for x in range(lo,73):
                if (x,y) not in k and x<=max((X for X,Y in k if Y==y),default=70): u=(x-lo)/15; k[x,y]=H('060505' if x==lo else '1a191d' if u<.22 else '221f22' if u<.44 else '2b292d' if u<.6 else '353338')
        P['skirt']=k
        # the far half: its silver edge and a strip of the cloth's inside
        f={}
        for y in range(66,93):
            x=round(C['farx']+(y-67)*.18+max(0,y-80)*.06)
            for i,c in enumerate(('0d0d12','131219','18161c','8b8a93' if y>67 else '28252c','050505')): f[x-3+i,y]=H(c)
        for i in range(5): f[round(C['farx']+26*.18+.7)-3+i,93]=H('96969b' if i<4 else '050505')
        P['far']=f
        # the book on the belt, whole
        b={}
        for y in range(B[1],B[3]):
            for x in range(B[0],B[2]):
                c=a[x,y]
                if not c[3] or skin(c) and x<B[0]+4 and y>=C['hand'] or abs(c[0]-c[2])<10 and lum(c)>22 or c[2]>c[0]+6: continue
                b[x,y]=c
        lo=C['bookleft']; top,bot=min(y for _,y in b),max(y for _,y in b)
        for y in range(top+1,bot):
            c0=b.get((B[0]+1,y),H('3c271c'))
            for x,c in ((lo,H('0d0704')),(lo+1,H('2f1e15')),(lo+2,H('6e4f37'))): b[x,y]=c
            for x in range(lo+3,B[0]+3):
                if (x,y) not in b or lum(b[x,y])<16 and y<bot-1: b[x,y]=H('3c271c' if (x+y)%5 else '4a3224')
        for x in range(lo,B[0]+2): b[x,top]=H('0d0704') if x==lo else b.get((x,top),H('533c2a')); b[x,bot]=H('0d0704')
        for x,y in ((lo+2,top+1),(lo+3,top+1),(lo+2,top+2),(lo+2,bot-2),(lo+2,bot-1),(lo+3,bot-1)): b[x,y]=H('c9a558')
        P['book']=b
        # the arm, whole up to the shoulder; the hand without the brown haze round it
        A={v:a[v] for v in s.ARMP if a[v][3] and v[0]>s.edge(v[1])+1.2}; hand={v for v,c in A.items() if v[1]>=C['hand'] and c[0]>c[2]+34 and c[0]>c[1]+26 and lum(c)>62}
        A={v:c for v,c in A.items() if v[1]<C['hand'] and not (c[0]>c[2]+18 and lum(c)>24) or v in hand}
        for x,y in list(hand):
            for i,j in N4:
                v=(x+i,y+j)
                if v not in A and v[1]>=C['hand']: A[v]=H('150803')
        for y in range(39,60):
            c0,w=(C['S'][0]+(C['E'][0]-C['S'][0])*(y-42.6)/17),3.6
            for x in range(math.floor(c0-w),math.ceil(c0+w)+1):
                u=(x-c0)/w; A.setdefault((x,y),H('050506' if abs(u)>.92 else '1c1a22' if u<-.5 else '302e33' if u<.1 else '383639' if u<.5 else '221f22'))
        P['arm']=A; return P
    def lined(s,S,on,c='050506'):
        out=dict(S)
        for x,y in S:
            for i,j in N4:
                v=(x+i,y+j)
                if v not in S and v in on and lum(S[x,y])>20: out[v]=H(c)
        return out
    def frame(s,k,arm=True,cloak=True):
        P,c=s.P,s.c; C={}; T={}; ox,oy=s.OFF; dy=oy+RISE[k]; kf=(k+4)%8; back=COS(k,.35); L=s.LEG[k]; SH=c['SH']
        def lay(S,name):
            for v,q in S.items(): C[v]=q; T[v]=name
        if kf in (3,4,5): lay(dim(s.A.turn(kf,(SH[0]+4.4,SH[1])),.64),'far-arm')
        if 'far' in L: lay(L['far'],'far-leg')
        if cloak: lay(lean(move(stretch(P['lining'],RISE[k],52,100),ox,oy),lambda y:-round(3.4*max(0,(y-52)/62)**1.25*swing(k,.35))),'lining')
        for S_ in s.SKY if cloak else ():
            cy=round(sum(y for _,y in S_)/len(S_)); Y=next((Y for d in (0,-1,1,-2,2,-3,3) for Y in (cy+d,) if round(Y-RISE[k]*(1-max(0,min(1,(Y-52)/48))))==cy),cy); dx=-round(3.4*max(0,(Y+oy-52)/62)**1.25*swing(k,.35))
            lay({(x+ox+dx,y+oy+Y-cy):q for (x,y),q in S_.items() if T.get((x+ox+dx,y+oy+Y-cy))=='lining'},'lining')
        if 'far' in L: lay(L['far'],'far-leg')
        far=lambda f:lean(move(stretch(P['far'],RISE[k],69,90),ox,oy),f)
        lay(far(lambda y:round(-2.2*max(0,(y-69)/28)**1.1*back)),'far-panel'); lay(L['near'],'near-leg')
        if k in (2,6): lay(far(lambda y:round(3.2*math.sin(min(1,max(0,(y-68)/22))*math.pi/2))),'far-panel')
        lay(move(P['trunk'],ox,dy),'trunk')
        lay(lean(move(stretch(P['skirt'],RISE[k],69,83),ox,oy),lambda y:round(2.3*max(0,(y-70)/28)**1.15*back)),'near-panel')
        lay(lean(move(P['book'],ox,oy+round(.6*RISE[k])),lambda y:round(1.1*max(0,(y-67)/16)*COS(k,.7))),'book')
        if arm: lay(s.lined(s.A.turn(k,SH),set(C)),'near-arm')
        if cloak:
            q=-1.6*COS(k)
            def f(x,y): w=max(0,min(1,(70-x)/12))*max(0,min(1,(74-y)/22)); return q*w-4*max(0,(y-52)/62)**1.25*swing(k)
            lay(even(flowx(move(stretch(P['outer'],RISE[k],52,100),ox,oy),f),58),'cloak')
        lay(move(P['head'],ox,dy),'head')
        if P['lock']:                         # the two locks: calm, the ends follow the step by a pixel or two, the far one a moment later
            lay(lean(move(P['far-lock'],ox,dy),lambda y:-round(1.2*max(0,(y-dy-44)/14)**1.2*swing(k,1.1))),'far-lock'); lay(move(P['clasp'],ox,dy),'clasp')
            lay(lean(move(P['lock'],ox,dy),lambda y:-round(1.8*max(0,(y-dy-45)/17)**1.15*swing(k,.7))),'lock')
        pinholes(C,T,('hair','lock','far-lock','clasp','head','wing')) if P['lock'] else pinholes(C,T); s.TAG[k]=T; im=finish(C,{v for v in C if T[v] in ('lock','far-lock','clasp','head')}); p=im.load()
        for x in range(128):
            for y in range(123,128): p[x,y]=CL
        for y in (120,121,122):                   # the sole does not stick out behind the heel
            for x in range(2,126):
                if p[x,y][3] and not p[x-1,y][3] and not p[x,y-1][3] and not p[x-1,y-1][3] and p[x+1,y][3]: p[x,y]=CL
        if P['lock']:                         # no lone point at the end of a lock, no see-through pixel in the cloth
            for v in [v for v in C if 0<v[0]<127 and 0<v[1]<127 and p[v][3] and not any(p[v[0]+i,v[1]+j][3] for i,j in N4)]: p[v]=CL
            for g in groups(p,128,128,lambda q:not q[3]):
                if len(g)<=2:
                    for x,y in g: p[x,y]=min((p[x+i,y+j] for i,j in N4 if p[x+i,y+j][3]),key=lum)
        return im
if __name__=='__main__':
    from row import row
    for k in sys.argv[1:] or CFG:
        n=Narrator(k); F=[n.frame(i) for i in range(8)]
        for i,f in enumerate(F): f.save(f'w-out-{k}-{i+1}.png')
        print(k,row(F,(10,12,100,126),f'w-out-row-{k}.png',4,5),[f.getbbox() for f in F]); print(row([draw(S) for S in n.P.values()],(12,14,84,114),f'w-out-parts-{k}.png',5,4),list(n.P))
