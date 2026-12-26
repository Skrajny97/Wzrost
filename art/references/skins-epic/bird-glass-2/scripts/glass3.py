# glass3.py: third order of the glass man: the side of his trunk without the near arm, and the coat in leaded panes
import json
from lib import *
import glass_hint as g
from row import row
im=load('gm-b2.png'); p=im.load(); src=im.copy().load()
A=poly([(51.4,53.6),(63.4,53.6),(63,58),(63.2,65),(66,70.4),(69.6,70.4),(69.6,90),(68,96),(66.6,104),(65.6,111.6),(48,102.4),(50.4,97),(53,88),(54,80),(54,70),(52.6,62)])
for v in A: p[v]=CL
# the side of the trunk: ruby and violet panes
T=poly([(53.4,49),(64,49),(63.4,56),(62.6,60),(63.4,65.4),(53.8,65.4),(53,58)]); SD=[(55,52),(60.4,53),(54,58.6),(59.6,59.4),(56,64),(62,64.4)]; COL=[('5a081a','391939'),('9a142d','7a172b'),('41111e','391939'),('85151b','5a081a'),('391939','130206'),('7a172b','5a081a')]
cell={v:min(range(6),key=lambda i:math.hypot(v[0]+.5-SD[i][0],v[1]+.5-SD[i][1])) for v in T}
for v in T:
    i=cell[v]; lead=any((v[0]+a,v[1]+b) in T and cell[v[0]+a,v[1]+b]>i for a,b in N4)
    if not p[v][3] or v in A: p[v]=H('1e0101') if lead else H(COL[i][0 if (v[0]-SD[i][0])+(v[1]-SD[i][1])<0 else 1])
for x in range(53,64):
    for y,h in ((65,'000000'),(66,'34171d'),(67,'85151b' if x%5 else '34171d'),(68,'7a172b'),(69,'34171d'),(70,'000000')): p[x,y]=H(h)
for y in range(50,71): p[53,y]=K
# the coat: every pane a shape of its own: on the hip a curved plate, below it a flame of pointed panes, ruby round it, violet along the hem
W,A1,A2,O1,O2,R1,R2,R3,R4,V1,V2,V3='fefbe1','ffea91','f7a231','f07845','d6541d','e03138','bc1930','9a142d','5a081a','863bbd','6b2582','391939'
PANES=[([(54,71),(69.6,71),(54,77.4)],R4,'41111e'),([(69.6,71),(56,85.4),(54,85.4),(54,77.4)],R2,R3),([(69.6,71),(62.4,84.6),(56,85.4)],O2,R1),([(69.6,71),(69.6,77),(66.4,82.4),(62.4,84.6)],A2,O1),
 ([(65.4,83),(64.6,91),(63.4,100.6),(60.6,97.6),(60.4,93)],A1,A2),([(65.4,83),(67.2,91),(66.4,97.6),(63.4,100.6),(64.6,91)],A2,O2),([(66.4,82.4),(69.6,77),(69.6,90),(67.2,91),(65.4,83)],R1,R2),([(67.2,91),(69.6,90),(68,97),(66.8,104),(66.4,97.6)],O2,R2),
 ([(54,85.4),(59.4,85.4),(56.6,91.4),(52.4,90)],R4,'41111e'),([(59.4,85.4),(65.4,83),(60.4,93),(56.6,91.4)],R2,R3),([(56.6,91.4),(60.4,93),(60.6,97.6),(63.4,100.6),(60,104),(56.4,97.4)],O1,O2),([(52.4,90),(56.6,91.4),(56.4,97.4),(53.6,100),(50,97)],R3,R4),
 ([(63.4,100.6),(66.4,97.6),(66.8,104),(66,107),(62.4,106)],R1,R3),([(60,104),(63.4,100.6),(62.4,106)],R2,R3),([(50,97),(53.6,100),(52.6,105),(47.6,102.4)],V2,V3),([(53.6,100),(56.4,97.4),(60,104),(57.2,107.6),(52.6,105)],V1,V2),([(60,104),(62.4,106),(66,107),(65.6,112),(57.2,107.6)],V2,'571c55')]
OUT=poly([(54,71),(69.6,71),(69.6,90),(68,97),(66.8,102),(65.6,112),(47.6,102.4),(50,97),(52.4,90),(54,85.4)]); IDX={}
for v in OUT:
    x,y=v[0]+.5,v[1]+.5; IDX[v]=next((i for i,(P,_,_) in enumerate(PANES) if inside(P,x,y)),min(range(len(PANES)),key=lambda i:math.hypot(sum(q[0] for q in PANES[i][0])/len(PANES[i][0])-x,sum(q[1] for q in PANES[i][0])/len(PANES[i][0])-y)))
S=set(OUT)
for v in OUT:
    i=IDX[v]; P,l,d=PANES[i]; cx=sum(q[0] for q in P)/len(P); cy=sum(q[1] for q in P)/len(P); t=(v[0]+.5-cx)*.55+(v[1]+.5-cy)*.4; lead=any(IDX.get((v[0]+a,v[1]+b),i)>i for a,b in ((1,0),(0,1),(-1,0),(0,-1))) 
    p[v]=H('2b0b10') if lead else H(l if t<.2 else d)
for x,y in OUT:                                   # bronze: the rim of the hip plate, the front edge and the hem
    if (x+1,y) not in OUT or (x,y+1) not in OUT and y>90: p[x,y]=H('bc966c' if (x*2+y)%5 else '886b4f')
for v in seg([(54,85),(59,85),(64,83),(67,81),(69,78)]): p[v]=H('bc966c' if v[0]>58 else '886b4f'); p[v[0],v[1]+1]=H('1e0101')
for v in {(x+a,y+b) for x,y in OUT for a,b in N4}-OUT:
    if v[1]>70 and (not p[v][3] or v[0]==70): p[v]=K
for v in ((62,94),(62,95),(63,95),(62,96),(63,93)): p[v]=H(W)
E={(x+a,y+b) for x,y in S for a,b in N4}-S
STR=poly([(71.6,71),(78,71),(78,100),(76,102),(72,100)])
for x in range(53,70):                           # no holes round the belt
    for y in range(65,72):
        if not p[x,y][3]: p[x,y]=H('34171d') if y<70 else K
for y in range(54,66):
    for x in (51,52):
        if not p[x,y][3] or src[x,y][0]>src[x,y][2]+30: p[x,y]=K
M=A|T|S|E|{(x+a,y+b) for x,y in S for a,b in N8}; M={v for v in M if v[1]>=54 or v[0]<63}-{v for v in M if v[1]<53 and v[0]>62}
keep={v for v in poly([(46,30),(66,30),(66,50),(63,53.8),(46,53.8)]) if src[v][3] and src[v][0]>src[v][2]+20}|{v for v in g.poly([(63.4,42),(80,42),(80,65.4),(63.4,65.4)])}
M-=keep; save(im,M,'skin2-glass-male-bare'); print(row(['gm-b2.png',im,show('skin2-glass-male-bare')],(42,40,86,126),'v1.png',3,11))
T_=('pixel art in the same style, the same pixel size, the same colours and the same light as the rest of the picture, seen exactly from the side, facing right: only the side of this stained-glass man without his near arm, and his long coat. The side of the trunk: flat dark ruby and violet panes in thin dark lead that go on from the amber panes of the breast round the ribs to the straight back; a ruby belt running level round the narrow waist. On the hip a curved plate of ruby panes with a small amber flame and a thin bronze edge. Under it the long coat hangs to the shins, open in front, a stained-glass picture of a flame: long pointed panes that widen towards the hem and follow its folds, a tall flame of white gold, amber and orange in the front half, ruby panes round it, deep violet panes along the hem, a thin bronze edge in front and at the hem; thin dark lead lines between the panes, a lighter and a darker facet in each. Lit from inside, clear light and dark, crisp clean pixels. No arm, no hand, no sleeve, no cloth texture, no background')
print(len(T_)); json.dump({'skin2-glass-male-bare':{'entry':{'tool':'inpaint','input':'art/inputs/walks/skin2-glass-male-bare.png','mask':'art/inputs/walks/skin2-glass-male-bare-mask.png','transparent':True,'prompt':T_}}},open('orders/g3.json','w'),ensure_ascii=False,indent=1)
a=json.load(open('orders/b3.json')); a.update(json.load(open('orders/g3.json'))); json.dump(a,open('orders/bg3.json','w'),ensure_ascii=False,indent=1)
open('orders/bg3.txt','w').write('Art order: the new Ptak z Wyraju and Żywy Witraż, the men, without the near arm, layers for their walks; the coat of leaded panes [skip ci]'+SIG)
