# glass_m_mask.py: thigh with knee and the coat's front edge, hand closed to a fist
from headlib import *
from glass_m0 import *
im,tag=compose(); p=im.load(); hand={v for v,t in tag.items() if t=='arm' and v[0]>=79}
for v in grow(hand,2):
    if v[0]>=80 and tag.get(v) in (None,'arm'): p[v]=CL
fist(p,80,60+U)
leg={v for v,t in tag.items() if t in ('leg','strip')}
M=grow(leg,1)|poly([(76,80),(91,80),(91,95),(76,95)])|poly([(77,57+U),(92,57+U),(92,71+U),(77,71+U)])
keep={v for v,t in tag.items() if t in ('torso','lining','paul','head','crown','neck') or t[0]=='g' and len(t)==2}|{v for v,t in tag.items() if t=='coat' and v[0]<62}|{v for v,t in tag.items() if t=='arm' and v[0]<77}|{v for v,t in tag.items() if t=='shin' and v[1]>=94}
M={v for v in M if v not in keep and v[1]>=57}
store(im,M,'epic-sit-gm2'); print(len(M),grid(['epic-sit-gm2.png','mk.png'],(36,44,100,116),13,'v1.png',2))
