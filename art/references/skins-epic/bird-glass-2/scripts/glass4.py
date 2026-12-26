# glass4.py: fourth order of the glass man: crown and mask cleaner, as on the portrait, and the breast in few large panes
import json
from lib import *
import glass_hint as g
from row import row
im=load('gm-c3.png'); p=im.load(); src=im.copy().load(); b2=load('gm-b2.png').load()
for v in poly([(50,34),(68,34),(68,55),(50,55)]):       # the pauldron as it was
    if b2[v][3] and v[1]<54: p[v]=b2[v]
im.save('gm-bare.png'); src=im.copy().load()
OLD=poly([(50,0),(82,0),(82,27),(78.6,29),(78.6,34.8),(75.4,34.8),(70,34.4),(66,33),(66,37.6),(62,37),(60,31),(52,24)])
for v in OLD: p[v]=CL
def lerp(a,b,t): A,B=H(a),H(b); return tuple(round(A[i]+(B[i]-A[i])*max(0,min(1,t))) for i in range(3))+(255,)
def shard(x0,x1,y,tip,L,R,line,bend=0):
    """two flat facets, light in front of dark, a thin brown line round it"""
    A=poly([(x0,y),(x0+(tip[0]-x0)*.62+bend-.9,y+(tip[1]-y)*.62),tip,(x1+(tip[0]-x1)*.62+bend+.9,y+(tip[1]-y)*.62),(x1,y)]); m=(x0+x1)/2
    for a,c in A:
        t=(y-c-.5)/(y-tip[1]); mid=m+(tip[0]-m)*t+.2; p[a,c]=lerp(L[0],L[1],1-t) if a+.5<mid else lerp(R[0],R[1],1-t)
    for v in {(a+i,c+j) for a,c in A for i,j in N4}-A:
        if v[1]<=y and 0<=v[1]: p[v]=H(line)
    return A
shard(60.6,62.8,30,(53.4,18.6),('e89298','a21b28'),('9a142d','5a081a'),'240506'); shard(62.2,65,28,(57.2,11.4),('f9b0b4','bd2e3e'),('ae1d33','7a172b'),'240506',-.4)
shard(76,78.2,26,(79.2,12.4),('fff7c5','fdd046'),('f7a231','d6541d'),'5b210c'); shard(64.6,68,26,(63.4,8.8),('fff7c5','f7a231'),('e77f34','c53c19'),'5b210c'); shard(68,72,26,(68.8,5),('fefbe1','fdd046'),('f69a40','d65c19'),'5b210c'); shard(71.8,76.4,26,(74.4,1),('ffffff','ffea91'),('f8b54d','e37c1b'),'5b210c')
# the mask: ruby panes, the white eye in an amber ring, an amber line down the nose
B=poly([(61,28),(64,26),(77,26),(77.4,30),(79,33.4),(76,35),(70,34.8),(67,33.6),(66.4,38),(63,38),(61.4,34)])
for x,y in B: p[x,y]=lerp('d52639','5a081a',(76-x)/16+(y-27)*.03)
for v in seg([(66,26),(67,33)])+seg([(62,31),(66,31)])+seg([(63,34),(66,35)]): p[v]=H('240506')
for v,h in {(69,28):'f07845',(70,28):'fdd046',(71,27):'ffe36f',(72,27):'fdd046',(73,28):'f7a231',(74,28):'f07845',(70,29):'43241c',(71,29):'43241c',(72,29):'43241c',(73,29):'43241c',(74,29):'43241c',(69,30):'f7a231',(70,30):'fdd046',(71,30):'ffffff',(72,30):'ffffff',(73,30):'ffffff',(74,30):'d65c19',(70,31):'f07845',(71,31):'fdd046',(72,31):'f7a231',(73,31):'e0671d',(76,27):'ffea91',(76,28):'ffe36f',(76,29):'fdd046',(76,30):'f7a231',(77,31):'fdd046',(77,32):'f7a231',(78,33):'e37c1b',(75,26):'fefbe1',(76,26):'fdd46b',(74,32):'a21b28',(75,33):'85151b'}.items(): p[v]=H(h)
for v in seg([(67,34),(70,35),(75,35)]): p[v]=H('35040f')
for x,y in B:
    for i,j in N4:
        v=(x+i,y+j)
        if v not in B and not p[v][3]: p[v]=H('240506')
# the breast: seven large panes, white gold at the heart
PANES=[([(63.6,48),(68,43.4),(71,43.6),(70,50),(65.4,52)],'f7a231','e77f34'),([(71,43.6),(76,44),(78.2,48),(74,52.4),(70,50)],'fefbe1','fdf5a7'),([(62.6,54),(65.4,52),(70,50),(69.4,57),(63.8,58.8)],'f07845','d6541d'),([(70,50),(74,52.4),(78.2,48),(78,55),(73,58),(69.4,57)],'fff68e','fdd046'),([(62.4,60),(63.8,58.8),(69.4,57),(68.4,65.4),(62.4,65.4)],'c53c19','9a142d'),([(69.4,57),(73,58),(73.4,65.4),(68.4,65.4)],'f07845','d65c19'),([(73,58),(78,55),(76.6,62),(76,65.4),(73.4,65.4)],'f7a231','e0671d')]
A=poly([(63.6,48),(68,43),(76,43),(78,47),(78.4,51),(78,56),(76.6,62),(76,65.4),(62.4,65.4),(62.4,56)]); IDX={}
for v in A:
    x,y=v[0]+.5,v[1]+.5; IDX[v]=next((i for i,(P,_,_) in enumerate(PANES) if inside(P,x,y)),min(range(7),key=lambda i:math.hypot(sum(q[0] for q in PANES[i][0])/len(PANES[i][0])-x,sum(q[1] for q in PANES[i][0])/len(PANES[i][0])-y)))
for v in A:
    i=IDX[v]; P,l,d=PANES[i]; cx=sum(q[0] for q in P)/len(P); cy=sum(q[1] for q in P)/len(P); t=(v[0]+.5-cx)*.45+(v[1]+.5-cy)*.5; p[v]=H('733b15' if i in (1,3) else '43241c') if any(IDX.get((v[0]+a,v[1]+b),i)>i for a,b in N4) else H(l if t<.15 else d)
for v in ((73,46),(74,46),(73,47),(72,48),(73,48),(73,53),(72,54)): p[v]=H('ffffff')
for x,y in A:
    if (x+1,y) not in A: p[x+1,y]=K
M=OLD|B|{(x+a,y+b) for x,y in B for a,b in N8}|poly([(51,0),(82,0),(82,29),(60,30),(51,22)])|A|{(x+1,y) for x,y in A if x>70}; M={v for v in M if 0<=v[0]<128 and 0<=v[1]<128}-poly([(66,36),(76,36),(76,43),(66,43)]); save(im,M,'skin2-glass-male-head')
print(row(['p-glass.png',im,show('skin2-glass-male-head')],(48,0,90,68),'v1.png',3,13))
STY='pixel art in the same style, the same pixel size, the same colours and the same light as the rest of the picture, seen exactly from the side, facing right. '
T=STY+('This man is a living stained-glass window: flat panes of coloured glass in thin dark lead, clear facets, lit from inside. His crown: tall pointed shards of glass standing close together on the brow, each a clean blade of two flat facets, cream white gold on the one side, deep amber on the other, a thin brown line round it; the second shard from the front the tallest, the others falling away to the back, the last two of ruby glass leaning back; no flames, no fur, no noise inside the shards. '
 'His mask: over brow, eye and nose and round the back of the head close panes of ruby glass in thin lead; one narrow eye glowing pure white inside an amber ring; an amber pane over the brow and an amber line down the straight nose; the nose stands out in the strict profile. The bare jaw below stays as it is. '
 'His breast: a few large flat panes of glass in thin brown lead that follow the chest, white gold at the heart with the light shining through, golden yellow beside it, amber and orange lower down, ruby at the back; each pane smooth, with one lighter facet and a sharp glint; no scales, no muscles, no cross, no star. '
 'Everything else stays as it is. No sparks, no glow around him, no background')
print(len(T)); json.dump({'skin2-glass-male-head':{'entry':{'tool':'inpaint','input':'art/inputs/walks/skin2-glass-male-head.png','mask':'art/inputs/walks/skin2-glass-male-head-mask.png','transparent':True,'prompt':T}}},open('orders/g5.json','w'),ensure_ascii=False,indent=1)
open('orders/g5.txt','w').write('Art order: crown, mask and breast of the new Żywy Witraż, him, clearer panes [skip ci]'+SIG)
