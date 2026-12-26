# bird3.py: third order of the bird man: the side of his cuirass, belt and hip plate as they look without the near arm
import json
from lib import *
from row import row
DARK=[(0,'050608'),(.3,'14161a'),(.55,'26272d'),(.8,'2f3436'),(1,'3b443d')]
EM=[(0,'0a2a26'),(.35,'175c4b'),(.65,'1c8c6c'),(1,'2ba66b')]
im=load('bm-1.png'); p=im.load()
S=poly([(52.6,50.6),(66,50.6),(66,56),(63,58),(63,65),(63.6,69),(66,70),(67,80),(66,86),(57,88.6),(54.6,86),(53.6,78),(52.6,64)])
for x,y in S:
    u=(x-52.6)/13; p[x,y]=ramp(DARK,.12+.62*math.sin(min(1,max(0,u))*math.pi)**1.2-(.1 if y>62 else 0)) if y<65 else p[x,y]
for x,y in poly([(56,57.4),(62,58.6),(62,64),(56.6,64)]): p[x,y]=ramp(EM,.62-abs(x-59.4)*.16)
for v in seg([(66,51),(64,53),(61,54.6),(57,55),(54,54)]): p[v]=H('ded08c' if v[0]>58 else 'bca26b'); p[v[0],v[1]+1]=K
for v in seg([(55.6,58),(56,64)]): p[v]=H('a08250')
for x,y in S:                                     # belt, then the hip plate
    if 65<=y<69: p[x,y]=K if y in (65,68) else H('176b57' if y==66 else '0d4f48') if x>55 else H('0b342a')
    elif y>=69: u=(x-55)/12; p[x,y]=ramp(DARK,.2+.6*max(0,math.sin(max(0,min(1,u))*2.6))) if x<62.6 else ramp(EM,.2+.12*(x-62.6)) if x<66.6 else p[x,y]
for v in seg([(56,87),(62,87.2),(65,85.4),(67,83)]): p[v]=H('ded08c' if v[0]>60 else 'a08250')
for y in range(50,88):
    for x in (53,54):
        if (x,y) in S and (x-1,y) not in S: p[x,y]=K
M=S|{(x+a,y) for x,y in S for a in (-1,1)}
M={v for v in M if not (v[1]<51)}; save(im,M,'skin2-bird-male-bare'); print(row(['bm-1.png',im,show('skin2-bird-male-bare')],(40,30,86,94),'v1.png',3,12))
T=('pixel art in the same style, the same pixel size, the same colours and the same light as the rest of the picture, seen exactly from the side, facing right: only the side of his armour as it looks without the near arm: the emerald and near-black cuirass wraps round the ribs to the back, its lower edge a thin even golden rim that goes on from the golden rim of the breastplate; under it dark close plates over the narrow waist with one emerald panel; the green leather belt runs level round the waist to the back; below it the curved hip plate hangs over the thigh, near-black at the back, emerald towards its front edge, with a thin even golden rim along the front and the bottom. A black outline along his straight back. Clear light on the plates, nearly black in the depths, crisp clean pixels. No arm, no hand, no sleeve, no cloak, no feathers, no background')
print(len(T)); json.dump({'skin2-bird-male-bare':{'entry':{'tool':'inpaint','input':'art/inputs/walks/skin2-bird-male-bare.png','mask':'art/inputs/walks/skin2-bird-male-bare-mask.png','transparent':True,'prompt':T}}},open('orders/b3.json','w'),ensure_ascii=False,indent=1)
open('orders/b3.txt','w').write('Art order: the new Ptak z Wyraju, him, without the near arm, a layer for his walk [skip ci]'+SIG)
