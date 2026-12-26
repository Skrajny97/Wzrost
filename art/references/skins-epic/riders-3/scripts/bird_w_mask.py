# bird_w_mask.py: thigh with the knee under the hip plate, hand closed to a fist
from headlib import *
from bird_w import *
im,tag=compose(); p=im.load(); hand={v for v,t in tag.items() if t=='arm' and v[0]>=78}
for v in grow(hand,2):
    if v[0]>=79 and tag.get(v) in (None,'arm'): p[v]=CL
    elif v[0]>=78 and tag.get(v) in (None,'arm') and lum(p[v])<60: p[v]=CL
fist(p,79,59,("..kkkk.",".kaaa9k","kaaaa9k","kaaa995","kaa9k95",".k9a955","..555.."))
leg={v for v,t in tag.items() if t=='leg'}
M=grow(leg,1)|poly([(76,78),(91,78),(91,93),(76,93)])|poly([(76,56),(90,56),(90,71),(76,71)])
keep={v for v,t in tag.items() if t in ('torso','cloth','mantle','mask','neck','plume','hair','lock','hip') or t in B.ORDER}|{v for v,t in tag.items() if t=='arm' and v[0]<78}|{v for v,t in tag.items() if t=='shin' and v[1]>=91}
M={v for v in M if v not in keep}
store(im,M,'epic-sit-bw'); print(len(M),grid(['epic-sit-bw.png','mk.png'],(8,44,100,116),9,'v1.png',2))
