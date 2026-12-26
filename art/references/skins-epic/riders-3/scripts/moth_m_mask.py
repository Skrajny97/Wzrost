# moth_m_mask.py: thigh with knee under the hip plate, the violet gauntlet closed to a fist
from headlib import *
from moth_m import *
import sitlib
im,tag=compose(); p=im.load(); hand={v for v,t in tag.items() if t=='arm' and v[0]>=77}
for v in grow(hand,2):
    if v[0]>=78 and tag.get(v) in (None,'arm'): p[v]=CL
sitlib.SKIN.update({'k':'0d0a1e','a':'8f84cf','9':'5b4d9c','5':'2c2450'}); fist(p,78,60+U,("..kkkkk.",".kaaaa9k","kaaaaa9k","kaaaa995","kaaa9k95","k9a9k955",".k9k955.","..5555.."))
leg={v for v,t in tag.items() if t=='leg'}
M=grow(leg,1)|poly([(74,78),(90,78),(90,95),(74,95)])|poly([(75,57+U),(90,57+U),(90,71+U),(75,71+U)])
keep={v for v,t in tag.items() if t in ('torso','hip','upper','lower','ring','head','fur','ff','ant')}|{v for v,t in tag.items() if t=='arm' and v[0]<78}|{v for v,t in tag.items() if t=='shin' and v[1]>=93}
M={v for v in M if v not in keep and v[1]>=57+U}
store(im,M,'epic-sit-mm2'); print(len(M),grid(['epic-sit-mm2.png','mk.png'],(36,44,100,116),13,'v1.png',2))
