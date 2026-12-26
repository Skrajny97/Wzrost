# masks.py: the first masked order of his rider: thigh, knee, the leg into the boot; forearm, sleeve end and fist
from compose import *
from mend_lib import save
from grid import grid
im,tag=compose(); p=im.load()
def grow(S_,n):
    for _ in range(n): S_=S_|{(x+a,y+b) for x,y in S_ for a in (-1,0,1) for b in (-1,0,1)}
    return S_
leg={v for v,t in tag.items() if t=='leg'}
arm_=poly([(66,57.6),(77,56),(92,58),(93,70),(88,78),(77,77),(71,71.4),(66,69.6)])
M=grow(leg,1)|poly([(71,86),(87.6,86),(87.6,98),(75,98)])|arm_
keep={v for v,t in tag.items() if t in ('robe','cloak','inner','collar','head','still','hair') and not (v in arm_ and v[0]>=77)}|{v for v,t in tag.items() if t=='arm' and v[0]<66}|{v for v,t in tag.items() if t=='boot' and v[1]>=98}
M={v for v in M if v not in keep and 0<=v[0]<128 and 0<=v[1]<128}
if __name__=='__main__':
    save(im,M,'sit-m'); os.replace('epic-wrath-sit-m.png','epic-sit-wm.png'); os.replace('epic-wrath-sit-m-mask.png','epic-sit-wm-mask.png')
    t=im.copy(); u=t.load()
    for v in M:
        if (v[0]+v[1])%3==0: u[v]=(255,0,200,255)
    t.save('mk.png'); print(len(M),grid(['epic-sit-wm.png','mk.png'],(36,36,100,116),12,'v1.png',2))
