# glass5.py: fifth order of the glass man: the pauldron as five overlapping shards that point outwards and back, the breast in eight panes with a warm heart
import json
from lib import *
import glasslayers as gl
from row import row
im=load('gm-h3.png'); p=im.load(); src=im.copy().load(); L=gl.parts()
for v,c in L['head'].items(): p[v]=c
OLD=poly([(56,33),(62,33),(64,36),(66,40),(66,46),(65,50),(62,53),(59.4,55),(50,55),(47,52),(46,45),(50,38)]); BL=load('v-blades.png').load()
for v in OLD: p[v]=CL
import blades
F=blades.fan()
for n,*_ in blades.FAN:
    A,E=F[n]
    for v,c in {**E,**A}.items():
        if v in OLD and 0<=v[0]<128: p[v]=c
for v in poly([(52,40),(66,40),(66,52),(62,56),(54,56),(52,50)]): p[v]=H('1e0507')
def blade(root,tip,w,L,D,line='240506',peak=.38):
    """a shard from the shoulder outwards: the upper facet light, the lower one dark, a ridge between them"""
    N=200; dx,dy=tip[0]-root[0],tip[1]-root[1]; n=math.hypot(dx,dy); out={}
    for y in range(int(min(root[1],tip[1])-w-2),int(max(root[1],tip[1])+w+3)):
        for x in range(int(min(root[0],tip[0])-w-2),int(max(root[0],tip[0])+w+3)):
            qx,qy=x+.5-root[0],y+.5-root[1]; u=(qx*dx+qy*dy)/n/n; d=(qy*dx-qx*dy)/n       # d>0: above the ridge
            if not -.02<=u<=1.0: continue
            hw=w*(.72+.28*u/peak) if u<peak else w*max(0,1-((u-peak)/(1-peak))**1.25)
            if abs(d)<=max(.5,hw): out[x,y]=lerp(L[0],L[1],u*1.15) if d>.1 else lerp(D[0],D[1],u*1.1)
            if abs(d)<=max(.5,hw) and d>hw*.62 and u>.12: out[x,y]=lerp(L[1],L[2],u)
    for v in {(x+a,y+b) for x,y in out for a,b in N4}-set(out): out[v]=H(line)
    return out
LI=(('a21b28','d52639','f48b93'),('5a081a','7a172b')); HI=(('bc1930','e03138','f9b0b4'),('6d1927','8d1c30'))
SH=[blade((62,50),(51,58.4),3.1,('85151b','bc1930','e85f6d'),LI[1]),blade((64,48.6),(45.6,53.4),3.5,*LI),blade((65,45.2),(43.8,46),3.7,*LI),blade((65.4,41.6),(44.6,38.6),3.8,*HI),blade((65,38.6),(49,31.2),3.5,*HI)]
PA=set()
for S in SH[::-1]:
    for v,c in S.items(): p[v]=c; PA.add(v)
for v,h in {(64,40):'bc966c',(65,41):'d3a363',(65,42):'bc966c',(65,43):'886b4f',(65,44):'bc966c',(65,45):'886b4f',(64,46):'715e4b'}.items(): p[v]=H(h); PA.add(v)
PANES=[([(63.6,46),(67.6,42.6),(71.6,42.8),(70.6,48.4),(66,50)],'f7a231','e37c1b'),([(71.6,42.8),(76,43),(78.4,47),(75,50.2),(70.6,48.4)],'fdd46b','f7a231'),([(62.4,52.6),(66,50),(70.6,48.4),(70,54.2),(65,56.4)],'f07845','d65c19'),([(70.6,48.4),(75,50.2),(74.6,55.4),(70,54.2)],'ffe36f','fdd046'),([(75,50.2),(78.4,47),(78.6,53),(77,57.4),(74.6,55.4)],'f8b54d','e77f34'),([(62,58.6),(65,56.4),(70,54.2),(69.6,65.6),(62,65.6)],'bc1930','85151b'),([(70,54.2),(74.6,55.4),(77,57.4),(76.2,61),(69.8,60)],'f69a40','e0671d'),([(69.8,60),(76.2,61),(76.4,65.6),(69.6,65.6)],'e0671d','c53c19')]
A=poly([(63.6,46),(67.6,42.6),(76,42.6),(78.2,47),(78.4,53),(77,57.4),(76.2,61),(76,65.6),(62,65.6),(62,55)]); IDX={}
for v in A:
    x,y=v[0]+.5,v[1]+.5; IDX[v]=next((i for i,(P,_,_) in enumerate(PANES) if inside(P,x,y)),min(range(8),key=lambda i:math.hypot(sum(q[0] for q in PANES[i][0])/len(PANES[i][0])-x,sum(q[1] for q in PANES[i][0])/len(PANES[i][0])-y)))
for v in A:
    if v in PA: continue
    i=IDX[v]; P,l,d=PANES[i]; cx=sum(q[0] for q in P)/len(P); cy=sum(q[1] for q in P)/len(P); t=(v[0]+.5-cx)*.5+(v[1]+.5-cy)*.5; p[v]=H('733b15' if i in (1,3,4) else '43241c') if any(IDX.get((v[0]+a,v[1]+b),i)>i for a,b in N4) else H(l if t<.1 else d)
for v in ((71,51),(72,51),(72,52)): p[v]=H('ffffff')
for x,y in A:
    if (x+1,y) not in A and x>70: p[x+1,y]=K
M={(x+a,y+b) for x,y in PA|OLD for a,b in N8 if (x+a,y+b) not in poly([(66,20),(80,20),(80,41),(67,41)])}|{v for v in A}|{(x+1,y) for x,y in A if x>70}|poly([(40,26),(60,26),(60,34),(40,60)])
M={v for v in M if not (v in L['head'] and v[1]<38 and v[0]>54)}
save(im,M,'skin2-glass-male-shoulder'); print(row(['p-glass.png',im,show('skin2-glass-male-shoulder')],(36,14,86,72),'v1.png',3,14))
STY='pixel art in the same style, the same pixel size, the same colours and the same light as the rest of the picture, seen exactly from the side, facing right. '
T=STY+('This man is a living stained-glass window. His near shoulder: no round plate, no ball: five sharp shards of ruby glass that lie over one another like the feathers of a wing and point outwards and back, the uppermost one rising above the shoulder as a short blade, the next ones pointing back, the lowest down over the arm; every shard is a clean blade of two flat facets, bright ruby with a light pink edge above, deep dark red below, a crisp dark line round it, the free points standing out clearly; the same family as the shards of his crown and the blades of his cloak; thin bronze where they meet at the collar bone. '
 'His breast: eight flat panes of glass in thin brown lead that follow the chest and the ribs: a warm golden yellow pane at the heart with two or three white pixels in its middle, not a white hole; amber panes around it, orange lower down, ruby towards the back and the belly; each pane with a lighter and a darker facet; no scales, no muscles, no cross, no star. '
 'Everything else stays as it is. No sparks, no glow around him, no background')
if __name__=='__main__':
    print(len(T)); json.dump({'skin2-glass-male-shoulder':{'entry':{'tool':'inpaint','input':'art/inputs/walks/skin2-glass-male-shoulder.png','mask':'art/inputs/walks/skin2-glass-male-shoulder-mask.png','transparent':True,'prompt':T}}},open('orders/g6.json','w'),ensure_ascii=False,indent=1)
    open('orders/g6.txt','w').write('Art order: the shoulder of shards and the breast in eight panes of the new Żywy Witraż, him [skip ci]'+SIG)
