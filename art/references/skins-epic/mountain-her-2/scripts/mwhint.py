# mwhint.py: the three patterns for the masks of the mountain woman, on PixelLab's third figure (wf-b2): A head, hair and braid; B trunk with belt and round buckle and the near arm; D the ledge with one peak, two firs and icicles
import json
from lib import *
from hairlib import stream
from mwwater import dic,scaled,comps
from row import row
B2=dic('wf-b2.png'); G3=dic('mw/dm-g3.png'); TR=dic('mw/part-trunk.png'); FP=dic('mw/part-front-plate.png')
WHITE=[(0,'2a3d52'),(.12,'556b7c'),(.30,'8496a0'),(.50,'b9c6ca'),(.70,'e2ecee'),(.86,'f6fbfc'),(1,'ffffff')]
steel=lambda k:ramp([(0,'0d1921'),(.18,'1f2e39'),(.36,'34495e'),(.52,'556b7c'),(.68,'7896a8'),(.84,'a9c0cc'),(1,'f2fbfc')],k)
grey=lambda c:max(c[:3])-min(c[:3])<40
FACE=poly([(64,21.6),(73,21.6),(73,29),(74,30),(72.6,34),(72,35.6),(69,36),(67,36),(65,33.6),(63.6,31),(62.6,29),(63.6,26)])
ROCK=poly([(46,41),(48,36),(51,32),(55,31),(59,33),(61.6,37),(62.6,41),(61.6,45),(57,47.6),(50,47.6),(46,45)])
# ---- A
def headbase():
    """everything but hair and braid; under the braid the breastplate goes on"""
    p={v:c for v,c in B2.items()}
    for v in list(p):
        x,y=v
        if v in FACE or v in ROCK: continue
        if y<=37 and x<72 or x<44 and y<80 or x<50 and y<74 and not (y>54 and x>=45 and not (grey(p[v]) and lum(p[v])>150 and x<46)): p.pop(v)
    for v in [v for v in p if 45<=v[0]<=49 and 47<=v[1]<=54]: p.pop(v)
    return p
def braid(pts,w,n):
    """a plait of three strands seen from the side: lobes that take turns left and right, each over the one below"""
    from feather import bez
    C=[bez(pts,i/200) for i in range(201)]; L=[0]
    for a,b in zip(C,C[1:]): L.append(L[-1]+math.dist(a,b))
    out={}; at=lambda s:min(range(201),key=lambda i:abs(L[i]-s))
    for i in range(n-1,-1,-1):
        s=L[-1]*(i+.6)/n; j=at(s); k=min(200,j+1); tx,ty=C[k][0]-C[k-1][0],C[k][1]-C[k-1][1]; m=math.hypot(tx,ty); tx/=m; ty/=m; nx,ny=-ty,tx; side=1 if i%2 else -1
        ww=w*(.78+.22*min(1,s/8)); cx,cy=C[j][0]+nx*side*ww*.40,C[j][1]+ny*side*ww*.40; ax,ay=tx*.80-nx*side*.60,ty*.80-ny*side*.60      # the lobe runs from the outside down to the middle
        a_,b_=ww*.98,ww*.56; S={}
        for y in range(int(cy-5),int(cy+6)):
            for x in range(int(cx-5),int(cx+6)):
                dx,dy=x+.5-cx,y+.5-cy; u=(dx*ax+dy*ay)/a_; v=(dx*ay-dy*ax)*1.0/b_
                if u*u+v*v<=1: q=-(dx*.35-dy*.93)/b_; S[x,y]=ramp(WHITE,.80-.34*max(0,(dy*.9-dx*.3)/b_)+(.16 if dy<-.1 else 0))
        for x,y in S:
            for a,b in N4:
                if (x+a,y+b) not in S: out[x+a,y+b]=H('5b6f7c')
        out.update(S)
    return out
def hintA():
    p=headbase()
    hair=stream((60,26.6),(10,33),3.6,1.40,2.5,5.8,10.2,[(-.80,.24,.90),(-.36,.24,1.05),(.06,.22,.94),(.46,.22,1.0),(.84,.20,.84)],WHITE,strands=5.6,tone=.08,bow=-.6)
    H_={v:c for v,c in hair.items() if v[0]<63}
    for v in {(x+a,y+b) for x,y in H_ for a,b in N4}-set(H_): p.setdefault(v,H('33475a'))
    for v,c in H_.items():
        if v not in p or lum(p[v])<100 and v not in FACE and v not in ROCK: p[v]=c
    for v,c in B2.items():                        # the crown of the head as it is drawn: combed back from the brow
        if v[1]<=30 and 53<=v[0]<=73 and v not in FACE and not (v[1]>=24 and v[0]<57): p[v]=c
    br=braid([(62.4,30),(64.6,44),(68.4,59.6)],3.1,13); p.update({v:c for v,c in br.items() if v not in FACE or v[0]<65})
    for x,y in poly([(66.4,58.6),(71,58.6),(71,61),(66.4,61)]): p[x,y]=steel(.8 if y<60 else .5)
    for x,y in poly([(66.6,61),(70.8,61),(72,64.6),(69.6,69.4),(67,66)]): p[x,y]=ramp(WHITE,.95-.12*abs(x-68.4)-(.2 if (x+y)%3==0 else 0))
    for v,h in {(66,27):'ffffff',(67,27):'ffffff',(68,27):'3f8fe8',(69,27):'2a6fd0',(70,27):'dfa27c',(65,26):'2b2320',(66,26):'2b2320',(67,26):'2b2320',(68,26):'2b2320',(69,26):'2b2320',(70,26):'2b2320',(66,24):'7d878b',(67,24):'7d878b',(68,24):'7d878b',(69,24):'8f9a9e',(70,25):'c98d68',(70,31):'a3503f',(71,31):'a3503f',(70,32):'b5624c',(71,32):'a3503f',(69,32):'d0966f',(66,33):'c98d68',(65,31):'c98d68',(66,32):'d39a74',(67,34):'b47a5c',(68,35):'b47a5c'}.items(): p[v]=H(h)
    M={(x+a,y+b) for x,y in set(H_)|set(br) for a in (-2,-1,0,1,2) for b in (-2,-1,0,1,2)}|poly([(52,14),(74,14),(76,24),(75,31),(74,37),(66,38),(60,36),(56,30),(50,24)])|poly([(65,57),(73,57),(74,70),(66,70)])
    M={v for v in M if 0<=v[0]<128 and 0<=v[1]<128 and v not in ROCK and not (v[0]>=73.5 and v[1]>=36) and not (v[1]>38 and v[0]<61)}
    return p,M
# ---- B
def hintB():
    p=dict(B2)
    for v in [v for v in p if v[0]<42 and v[1]<84 or v[0]<45 and v[1]<71 or v[0]<=50 and v[1]<56 and v not in ROCK]: p.pop(v)      # her old hair away, so that nothing of it runs into the plates
    for v in [v for v in p if 59<=v[0]<=81 and 35<=v[1]<=61 and v not in ROCK and not (v[0]>=76 and v[1]>=55)]: p.pop(v)
    def fill(P,f,line='05080c'):
        S=poly(P)
        for x,y in S: p[x,y]=f(x,y)
        for x,y in S:
            for a,b in N4:
                if (x+a,y+b) not in S and not ((x+a,y+b) in ROCK): p[x+a,y+b]=H(line)
        return S
    ell=lambda x,y,cx,cy,rx,ry:((x+.5-cx)/rx,(y+.5-cy)/ry)
    fill([(75,38),(79,41),(80,45),(77,46),(74,42)],lambda x,y:steel(.50-.04*(y-40)))                                          # the far shoulder, behind
    fill([(60,44),(66,41),(68,48),(67,60),(61,60),(60.4,54)],lambda x,y:steel(.16+.03*(x-60)))                                 # her side
    fill([(66,37),(72.6,36),(74,39),(70,42),(66,42)],lambda x,y:steel(.62 if y<39 else .36))                                   # the gorget
    def cup(x,y):
        a,b=ell(x,y,72.4,45.4,6.6,6.4); r=a*a+b*b; l=.60-.42*(b*.8-a*.35)-.20*max(0,r-.5); 
        if (a-.18)**2+(b+.42)**2<.07: l=.98
        return steel(l)
    fill([(66,42),(70,39.6),(75,40.4),(78.6,43.6),(79.2,47),(77,50.6),(72,52),(67.4,51),(65.4,47)],cup)
    for x,y in seg([(66,51),(72,52.4),(77,50.8)]): p[x,y]=steel(.86)
    fill([(64,53.6),(76.4,53),(75.4,56.6),(64.6,57)],lambda x,y:steel(.70-.12*(y-53)-.03*abs(x-72)))
    fill([(63.6,57.6),(75.4,57.2),(75,60.6),(63.4,60.8)],lambda x,y:steel(.60-.12*(y-57)-.03*abs(x-72)))
    for v in ((63,55),(64,55),(64,58),(65,59),(63,59),(76,55)): p[v]=H('416239')
    # belt and round buckle
    fill([(57.6,61.4),(75,61.4),(75,65.4),(57.6,65.4)],lambda x,y:H('7a5a40') if y<62.4 else H('5b4130') if y<64 else H('3b2a1e'))
    for x in (60,63,66): p[x,63]=H('a9c0cc')
    for y in range(58,69):
        for x in range(68,79):
            r=math.hypot(x+.5-73,y+.5-63.4)
            if r<=4.1: p[x,y]=K if r>3.4 else steel(.92 if (x+.5-73)+(63.4-y-.5)>1.2 else .66) if r>2.0 else steel(.30) if r>1.1 else steel(.85)
    # the pointed plate in front, a size smaller than his
    f=scaled(FP,.86,80,76,73.4,67)
    for v in [v for v in p if 70<=v[0]<=77 and 67<=v[1]<=76 and not (p[v][1]>p[v][0]+6)]: p.pop(v)
    for v,c in f.items(): p[v]=c
    # arm: the plates as drawn, a slender gauntlet with clear fingers
    for v in [v for v in p if 42<=v[0]<=52 and 72<=v[1]<=83]: p.pop(v)
    fill([(44.6,72.6),(50,72.6),(51,77),(49.6,80),(45.4,80),(43.8,77)],lambda x,y:steel(.78-.10*abs(x-48)-.05*(y-73)))
    for i,(x0,y1) in enumerate(((44.6,82.4),(46.4,83.6),(48.2,83.4),(49.8,81.6))):
        fill([(x0,78.6),(x0+1.5,78.6),(x0+1.4,y1),(x0+.1,y1)],lambda x,y:steel(.66 if y<80 else .46))
    fill([(50.6,74.4),(52.4,76),(52,79.4),(50.6,79)],lambda x,y:steel(.60))
    for x in range(44,51): p[x,72]=steel(.95)
    M=poly([(59,35),(74,34.6),(81,39),(82,47),(79,54),(79,60),(79,69),(78,82),(70,82),(70,69),(56,67),(56,60.6),(59,60),(59,49)])|poly([(42,71),(54,71),(54,85),(42,85)])|poly([(49,46.6),(60,46.6),(60,56),(56,64),(53,72),(45,72),(45,56),(49,52)])
    M={v for v in M if v not in ROCK and not (v[0]>=79 and v[1]>55)}
    return p,M
# ---- D
def hintD():
    p=dict(B2)
    for v in [v for v in p if v[0]<46 or v[1]<=30 and v[0]<53 and v not in ROCK]:
        if v[0]<44 and v[1]<80 or not (v[1]>=55 and v[0]>=45) and not (v[1]>=70): p.pop(v)
    for v in [v for v in p if 45<=v[0]<=50 and 47<=v[1]<=54]: p.pop(v)
    C={}
    main={v:c for v,c in G3.items() if v in poly([(53,3),(56,8),(62,17),(67,24),(66,34),(62,42),(47,42),(43,30),(40,20),(47,13)]) and not (c[1]>c[0]+8 and c[1]>c[2]) and not (v[0]>=60 and v[1]>=20 and lum(c)>170)}
    s=scaled(main,.86,53,4,42.6,9)
    for v,c in s.items(): C[v]=c
    X=lambda y:(42.6-(y-9)*.62,42.6+(y-9)*.66)
    for y in range(10,46):                        # rock behind hair, firs and shoulder
        a,b=X(y)
        for x in range(math.ceil(a),int(b)+1):
            if (x,y) not in C: C[x,y]=H('445b6f') if (x*2-y)%8<2 else H('2a3d52') if (x*2-y)%8<6 else H('1f2e39')
    for v in {(x+a,y+b) for x,y in C for a,b in N4}-set(C): C[v]=H('16222b')
    top=lambda x:44.2+.7*math.sin(x*.5+.6)+max(0,27-x)*.45; bot=lambda x:48.8+1.0*math.sin(x*.42+1)-max(0,29-x)*.8
    for x in range(23,52):
        for y in range(40,56):
            if top(x)<=y+.5<=bot(x): d=bot(x)-y; C[x,y]=H('f2fbfc') if d>2.6 else H('d7eef6') if d>1.6 else H('80bed8')
        ys=[y for y in range(40,56) if top(x)<=y+.5<=bot(x)]
        if ys: C[x,max(ys)+1]=H('244d70'); C[x,min(ys)-1]=C.get((x,min(ys)-1),H('d4ddde'))
    for x,l in ((26,3),(29,6),(31,3),(34,7),(37,4),(40,2)):
        y0=round(bot(x))
        for i in range(l): C[x,y0+i]=[H('f2fbfc'),H('b6edfb'),H('80bed8')][min(2,int(i*3/l))]
        C[x,y0+l]=H('2c5d83')
    g=lambda c:c[1]>=c[0]+6 and c[1]>=c[2]-2 or lum(c)<30
    A={v:c for v,c in G3.items() if 26<=v[0]<=35 and 27<=v[1]<=47 and (g(c) or c[0]>c[2]+10 and v[1]>=44)}; Bb={v:c for v,c in G3.items() if 34<=v[0]<=44 and 20<=v[1]<=46 and (g(c) or c[0]>c[2]+10 and v[1]>=44) and not (v[0]<36 and v[1]<38)}
    for S,q,a,b in ((Bb,.80,(39.5,46),(37.6,45.4)),(A,.88,(31.6,46),(28.8,45.8))):
        t=scaled(max(({v:S[v] for v in g_} for g_ in comps(S)),key=len),q,a[0],a[1],b[0],b[1])
        for v,c in t.items(): C[v]=c
        for v in {(x+i,y+j) for x,y in t for i,j in N4}-set(t):
            if v[1]<45: C[v]=H('0e1a18')
    out=dict(p)
    for v,c in C.items():
        if v not in p or v[0]<47 and v not in ROCK: out[v]=c
    M={(x+a,y+b) for x,y in C for a in (-2,-1,0,1,2) for b in (-2,-1,0,1,2)}; M={v for v in M if 0<=v[0]<128 and 0<=v[1]<128 and (v not in p or v in C and out[v]==C[v]) and v not in ROCK}
    return out,M
def pic(p):
    im=Image.new('RGBA',(128,128),CL); q=im.load()
    for v,c in p.items():
        if 0<=v[0]<128 and 0<=v[1]<128: q[v]=c
    return im
if __name__=='__main__':
    I=[]
    for n,f in (('head',hintA),('trunk',hintB),('ledge',hintD)):
        p,M=f(); im=pic(p); save(im,M,f'skin2-mountain-female-{n}'); I.append(im)
    print(row(I,(0,0,92,92),'v1.png',3,9)); print(row([show(f'skin2-mountain-female-{n}') for n in ('head','trunk','ledge')],(0,0,92,92),'v2.png',3,6))
