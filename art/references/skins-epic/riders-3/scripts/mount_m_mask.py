# mount_m_mask.py: green trousers with the steel knee, the steel glove closed to a fist
from headlib import *
from mount_m import *
import sitlib
im,tag=compose(); p=im.load(); hand={v for v,t in tag.items() if t=='arm' and v[0]>=79}
for v in grow(hand,2):
    if v[0]>=79 and tag.get(v) in (None,'arm'): p[v]=CL
sitlib.SKIN.update({'k':'0b1220','a':'b9cede','9':'7f97ae','5':'3d5066','3':'22303f'}); fist(p,79,62,("..kkkkkk.",".kaaaaa9k","kaaaaa99k","kaaaa9955","kaaa99955","kaa9k9k95","k99k9k955",".k5k5k55.","..33333.."))
leg={v for v,t in tag.items() if t=='leg'}
M=grow(leg,1)|poly([(76,74),(92,74),(92,88),(76,88)])|poly([(78,58),(92,58),(92,74),(78,74)])
keep={v for v,t in tag.items() if t in ('torso','hip','fall','deep','foam','ledge-without-boulder','firs','head','hair','beard','boulder')}|{v for v,t in tag.items() if t=='arm' and v[0]<78}|{v for v,t in tag.items() if t=='shin' and v[1]>=88}
M={v for v in M if v not in keep}
store(im,M,'epic-sit-dm2'); print(len(M),grid(['epic-sit-dm2.png','mk.png'],(36,44,100,116),13,'v1.png',2))
