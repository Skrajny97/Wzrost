# mwguide.py: the pattern of the mountain woman's whole figure, a collage: the bird woman's slender walking body in steel and olive cloth, his combed-back hair, Gniew's woman's profile with a blue eye, a braid over the breast. Only a pattern: PixelLab draws everything anew
import json
from lib import *
from hairlib import stream
from birdlegs import hue
from row import row
A=load('bf-a3.png').load(); G=load('../gniew-ona/ona-start.png').load(); M=load('../reszta-gm/w-dm-3.png').load()
red=lambda c:c[0]>c[1]*1.7 and c[0]>c[2]*1.5 and lum(c)>8
OLDP=poly([(24,4),(60,4),(78,12),(78,19.6),(72,20),(66,19),(61.6,19),(61.6,25),(58,26),(50,26),(44,36),(36,42),(28,44),(24,34)]); OLDH=poly([(20,24),(60,24),(61.4,30),(60,36.6),(54,37),(48.6,41),(49,46),(50.4,50),(50,56),(48,58),(47,66),(44,74),(20,76)])
STEEL=[(0,'0d1921'),(.18,'1f2e39'),(.36,'34495e'),(.52,'556b7c'),(.68,'7896a8'),(.84,'a8b3b6'),(1,'eef6f8')]; OLIVE=[(0,'112015'),(.3,'273527'),(.55,'3d5236'),(.8,'5d694b'),(1,'7f8a62')]; BROWN=[(0,'1c120c'),(.35,'3b2a1e'),(.65,'5b4130'),(1,'8a6a50')]; WH=[(0,'1f2e39'),(.18,'556b7c'),(.38,'9aa8ae'),(.58,'cfd8da'),(.8,'eef6f8'),(1,'ffffff')]
p={}
for y in range(128):
    for x in range(128):
        c=A[x,y]; v=(x,y)
        if not c[3] or v in OLDP or v in OLDH and not (x>47 and y>49 and not red(c)): continue
        if y<41 and x>60 or red(c) and y<72: continue
        h,s,b=hue(c); l=lum(c)
        if l<14: p[v]=K
        elif y>=70 and h<34 and s>.2 or y>=68 and x>78 and c[0]>c[2]+14: p[v]=ramp(STEEL,l/230)                       # gauntlets
        elif y>=113: p[v]=ramp(BROWN,l/120)
        elif 78<=y<=93 and not (x<72 and y<84): p[v]=ramp(OLIVE,l/170)
        elif 62<=y<=66 and h<75 and 58<=x<=71: p[v]=ramp(BROWN,l/190)
        elif 100<h<205 and s>.3: p[v]=ramp(STEEL,(l/150)**.9)
        elif h<75 and s>.2: p[v]=ramp(STEEL,min(1,.55+l/420))
        else: p[v]=ramp(OLIVE if y>66 else STEEL,l/170)
for P in ([(57,93.6),(67,92.6),(66,99.6),(59.6,101.4)],[(73.4,95.6),(82,95.6),(82,101.4),(73.4,101.4)]):          # fur cuffs under the knees
    for x,y in poly(P): p[x,y]=H('e9e2cf' if (x+y)%3 else 'c9bea2')
# the shoulder: a small rock with moss and a cap of snow
for x,y in poly([(48,44),(50,39),(55,36),(61,36),(65,40),(65.6,45),(62,49),(52,49)]): p[x,y]=H('f2fbfc') if y<39.6+(x-48)*.05 else H('9dbfcb') if y<41 else H('eef6f8') if y>47 else H('416239') if (x*3+y*5)%7<3 else H('7e8c92')
# head: skull and hair combed back, the profile
for y in range(18,36):
    for x in range(48,70):
        c=M[x,y]
        if c[3] and max(c[:3])-min(c[:3])<44 and lum(c)>88 and not (y>=31 and x>58): p[x+4,y]=c
FACE=poly([(66.6,25.4),(75.6,25.4),(75.6,29),(76.2,32),(76.2,35),(75.6,38),(74,39.6),(70.6,40),(70.6,46),(67.6,46),(67.4,40),(66.8,36)])
for x,y in FACE:
    c=G[x,y]
    if c[3] and c[0]>c[2] and lum(c)>12 and y>=27: p[x-3,y-2]=H('eab087') if c[2]<110 and c[0]>200 and c[1]>140 else c
for v,h in {(66,28):'2b2320',(67,28):'2b2320',(68,28):'2b2320',(69,28):'2b2320',(70,28):'2b2320',(67,29):'ffffff',(68,29):'3f8fe8',(69,29):'2a6fd0',(67,26):'8f9a9e',(68,26):'8f9a9e',(69,26):'8f9a9e',(70,33):'a3503f',(71,33):'a3503f',(70,34):'b5624c',(71,34):'b5624c'}.items(): p[v]=H(h)
for x in range(64,72): p[x,24]=H('eab087') if x>65 else H('cb8e71')
for v in [v for v in p if v[1]<17 or v[0]>=75 and v[1]<46 and lum(p[v])<90]: p.pop(v)
HAIR=stream((60,26),(15,44),3.6,1.35,2.6,5.6,10.5,[(-.80,.24,.93),(-.38,.24,1.05),(.06,.22,.92),(.46,.22,1.0),(.84,.20,.86)],WH,strands=5.0,bow=1.0,tone=.10)
for v,c in HAIR.items():
    if v not in p and 0<=v[0]<128 and v[0]<62: p[v]=c
# the braid from behind the ear over the breast down to the belt
def braid(pts,w):
    from feather import bez
    N=120; C=[bez(pts,i/N) for i in range(N+1)]; L=[0]
    for a,b in zip(C,C[1:]): L.append(L[-1]+math.dist(a,b))
    out={}
    for y in range(30,72):
        for x in range(56,80):
            q=(x+.5,y+.5); i=min(range(N+1),key=lambda i:(C[i][0]-q[0])**2+(C[i][1]-q[1])**2); j=min(N-1,i); a,b=C[j+1][0]-C[j][0],C[j+1][1]-C[j][1]; n=math.hypot(a,b); d=((q[0]-C[i][0])*b-(q[1]-C[i][1])*a)/n
            if abs(math.hypot(q[0]-C[i][0],q[1]-C[i][1]))>w or i==N: continue
            s=(L[i]+abs(d)*1.1+(2.0 if d>0 else 0))%4.0
            out[x,y]=H('5f7078') if s<.9 else H('ffffff') if s<2.4 else H('c4cfd2')
    return out
B=braid([(65.0,37),(65.6,50),(70.6,61)],2.6)
for x,y in B:
    for a,b in N4:
        if (x+a,y+b) not in B: p[x+a,y+b]=H('1f2e39')
p.update(B)
for x,y in poly([(69.6,60.6),(73,60.6),(73,62.4),(69.6,62.4)]): p[x,y]=H('7896a8')
for x,y in poly([(69.4,62.4),(73.2,62.4),(74,66),(71.6,69.4),(69,66)]): p[x,y]=H('eef6f8' if (x+y)%3 else 'c4cfd2')
im=Image.new('RGBA',(128,128),CL); q=im.load()
for v,c in p.items(): q[v]=c
for x in range(1,127):
    for y in range(1,127):
        if q[x,y][3] and lum(q[x,y])>30:
            for a,b in N4:
                if not q[x+a,y+b][3]: q[x+a,y+b]=K
if __name__=='__main__':
    im.save('in/skin2-mountain-female-guide.png'); print(im.getbbox()); print(row([im,'/tmp/claude-0/s/948221237035/scratchpad/bwwt/src/client/art/portraits/skin-mountain-spirit-female.png','../reszta-gm/w-dm-3.png'],(0,0,96,126),'v1.png',3,8))
