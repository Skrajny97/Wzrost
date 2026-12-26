# bird_m_mask.py: thigh with the knee, hand closed to a fist
from bird_m0 import *
sys.path[:0]=[S+'wrath2']
from grid import grid
im,tag=compose(); p=im.load(); hand={v for v,t in tag.items() if t=='arm' and v[0]>=79}
for v in grow(hand,2):
    if v[0]>=80 and tag.get(v) in (None,'arm'): p[v]=CL
fist(p,80,60)
leg={v for v,t in tag.items() if t=='leg'}
M=grow(leg,1)|poly([(79,76),(91,76),(91,93),(79,93)])|poly([(77,57),(92,57),(92,71),(77,71)])
keep={v for v,t in tag.items() if t in ('torso','cloth','mantle','mask','neck','plume') or t.startswith('f') and len(t)==2}|{v for v,t in tag.items() if t=='hip' and v[0]<66}|{v for v,t in tag.items() if t=='arm' and v[0]<77}|{v for v,t in tag.items() if t=='shin' and v[1]>=92}
M={v for v in M if v not in keep}
store(im,M,'epic-sit-bm'); print(len(M),grid(['epic-sit-bm.png','mk.png'],(40,44,100,116),13,'v1.png',2))
