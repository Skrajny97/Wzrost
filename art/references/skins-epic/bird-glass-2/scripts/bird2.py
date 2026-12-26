# bird2.py: second order of the bird man: the cloak as a fan of six feathers and the head under its golden mask
import json
from lib import *
import bird_cloak as bc
from row import row
bc.VAR['six']=dict(base=[(47.4,50),(58,50),(58,70),(58,92),(54,102),(49,109),(40,106),(28,98),(21,94),(37,74),(45,60)],
   F=[([(48.4,52),(42.4,74),(12,96)],5.4,.66),([(52,56),(55,84),(53,107)],4.8,.52),([(48.4,51),(44,78),(16.6,108)],5.9,.86),([(50.6,51),(52,86),(46.4,118)],5.9,.88),([(48.8,51),(46.4,82),(25,116.6)],6.3,.94),([(49.6,51),(49.2,84),(36.4,121)],6.3,1.0)])
im=bc.make('bm-a1.png','six','skin2-bird-male-b'); p=im.load(); m=Image.open('in/skin2-bird-male-b-mask.png').load(); M={(x,y) for y in range(128) for x in range(128) if m[x,y]}
SK=dict(l='e2a57d',m='c98a66',d='9a6246',k='5a3424')
S=poly([(66.6,33.6),(75,33.6),(75.4,35.4),(76.6,36.4),(75.8,37.2),(76.4,38.2),(75.6,40.4),(74,41.6),(71,41.2),(67,38)])
for x,y in S:
    t=(x-66)*.5-(y-34)*.55; p[x,y]=H(SK['l'] if t>.6 else SK['m'] if t>-1.2 else SK['d'])
for v in ((72,37),(73,37),(74,37)): p[v]=H(SK['d'])
for v in ((67,34),(68,34),(69,34),(70,34),(71,34)): p[v]=H(SK['d'])
for x,y in S:
    for a,b in N4:
        v=(x+a,y+b)
        if v not in S and y>34 and not p[v][3]: p[v]=K
for x,y in poly([(68,41),(74,42),(73,45),(70,44)]): p[x,y]=H('7a4634')
HM=poly([(64.4,21.4),(76,21.4),(82,26),(82,36.6),(78,37),(78,44),(75,44),(73.4,42),(70,42),(66,38.6),(64.4,34)])
save(im,M|HM,'skin2-bird-male-b')
print(row([im,show('skin2-bird-male-b')],(0,4,90,126),'v1.png',2,10))
STY='pixel art in the same style, the same pixel size, the same colours and the same light as the rest of the picture, seen exactly from the side, facing right. '
T=STY+('His cloak: six long peacock feathers hang from his shoulder blades behind his back and legs and fan out towards their ends like a half-open tail. Each is a slender feather with a thin dark quill and fine slanting barbs, dark teal at the root, emerald in the middle, bright yellow green at its rounded end, and near the end lies one clear eye: a dark indigo heart in violet blue inside a thin golden ring. The feathers overlap, the nearer ones over the farther; every feather has a crisp dark outline and throws a soft shade on the next; the eyes lie at different heights; the feathers of the far side are darker. Between the feathers and his back hangs the dark teal cloth of the cloak in two or three long folds. Rich, light and springy as real feathers; not leaves, not scales, not one stiff paddle. '
 'His head: a polished golden half-mask of a falcon over brow, eye and nose, bright on the ridge of the brow, brown gold in the shade, with one sharp curved beak pointing right and down and one slanted eye glowing turquoise around a white heart; below the mask his own bare face, light natural skin: firm closed lips, a strong square clean-shaven chin and jaw, a soft shade under the cheek and down the neck. The plume, the shoulders, the armour, the arm and the legs stay as they are. No sparks, no glow around him, no background')
print(len(T)); assert len(T)<2000
json.dump({'skin2-bird-male-b':{'entry':{'tool':'inpaint','input':'art/inputs/walks/skin2-bird-male-b.png','mask':'art/inputs/walks/skin2-bird-male-b-mask.png','transparent':True,'prompt':T}}},open('orders/b2.json','w'),ensure_ascii=False,indent=1)
open('orders/b2.txt','w').write('Art order: the feather cloak and the head of the new Ptak z Wyraju, him, in a mask [skip ci]'+SIG)
