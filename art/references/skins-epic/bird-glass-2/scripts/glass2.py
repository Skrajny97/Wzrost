# glass2.py: second order of the glass man: crown, mask, pauldron, breast and the cloak of shards in one mask
import json
from lib import *
import glass_hint as g
from row import row
im=load('gm-a2.png'); p=im.load(); src=im.copy().load()
OLDC=poly([(28,92),(43,62),(47.6,50),(50.2,50),(51,53),(51,62),(50,66),(52,72),(54.4,76),(53.4,84),(53,90),(50.6,99),(47.6,102.4),(49.4,106),(49.4,113),(28,116)])
for v in OLDC: p[v]=CL
HEAD=poly([(56,6),(80,6),(80,27),(78,34.6),(76.6,41),(70,42),(66.4,40),(65,36),(61,34),(59,26)])
for v in HEAD: p[v]=CL
c=Image.new('RGBA',(128,128),CL).load(); q=Image.new('RGBA',(128,128),CL); c=q.load(); C=g.cloak(c); C={v for v in C if not p[v][3]}
for v in C: p[v]=c[v]
L=g.lames(p); B=g.breast(p); F=g.face(p); G=g.crown(p)
for v in poly([(56,33.8),(60,34),(59.4,37.6),(54.6,38)]): p[v]=H('f9b0b4')
for x,y in B:                                     # the front edge of the breast
    if (x+1,y) not in B and x>70: p[x+1,y]=K
M=set()
for x,y in C|OLDC:
    for a in range(-2,3):
        for b in range(-2,3):
            v=(x+a,y+b)
            if 0<=v[0]<128 and 0<=v[1]<128 and (v in C or v in OLDC or not src[v][3]) : M.add(v)
M|=HEAD|{(x+a,y+b) for x,y in G|F for a,b in N8 if 0<=x+a<128 and 0<=y+b<128}|L|{(x-1,y) for x,y in L}|{(x,y) for x,y in B}|{(x+1,y) for x,y in B if x>70}|poly([(64,40),(77,40),(77,45),(66,46)])
arm=poly([(50.6,54.4),(63,54.4),(63,66),(60,76),(50.6,66)]); M={v for v in M if not (v in arm and v not in L and v not in B)}
save(im,M,'skin2-glass-male-b'); print(row([im,show('skin2-glass-male-b')],(4,0,92,126),'v1.png',2,11))
STY='pixel art in the same style, the same pixel size, the same colours and the same light as the rest of the picture, seen exactly from the side, facing right. '
T=STY+('This man is himself a stained-glass window: flat panes of coloured glass in thin dark lead lines, lit from inside, sharp facets, clear light. '
 'His crown: tall pointed shards of glowing glass standing close together on the brow, white gold and amber in front, the second one the tallest, two ruby shards leaning back, each with a light and a dark facet and a thin brown line between. '
 'His head: a half-mask of ruby and amber panes over brow, eye and nose that closes round the back of the head, no bare skull, no ear; one slanted eye glowing pure white; below it his own bare jaw, light natural skin, firm closed lips, a strong square clean-shaven chin. '
 'His near shoulder: four curved panes of ruby glass, one over the other like the lames of a pauldron, a white glint on the top one, deep red below, thin bronze and black lines between them; not a ball. '
 'His breast: irregular flat panes of amber glass in thin brown lead that follow the chest, white golden light behind the panes at the heart, amber around it, orange near the waist; no muscles, no cross, no star. '
 'His cloak: a fan of nine long shards of blue glass hanging from the shoulder blades behind his back and legs, each a straight narrow blade with one light and one dark facet and a crisp dark outline, midnight blue at the top, then azure, bright light blue at the sharp ends, the ends free and at different heights. '
 'The sleeve, the hand, the belt, the coat and the boots stay as they are. No sparks, no glow around him, no background')
print(len(T)); assert len(T)<2000
json.dump({'skin2-glass-male-b':{'entry':{'tool':'inpaint','input':'art/inputs/walks/skin2-glass-male-b.png','mask':'art/inputs/walks/skin2-glass-male-b-mask.png','transparent':True,'prompt':T}}},open('orders/g2.json','w'),ensure_ascii=False,indent=1)
open('orders/g2.txt','w').write('Art order: crown, mask, pauldron, breast and the cloak of shards of the new Żywy Witraż, him, in a mask [skip ci]'+SIG)
