# masks.py: her first masked order: the gown over the thigh and at the flank, knee and shin into the boot, forearm, sleeve end and fist
import os,sys
from compose import *
from mend_lib import save
from grid import grid
im,tag=compose(); p=im.load(); L=im.copy().load()
for x in range(77,92):                            # a small fist instead of the walk's hanging hand
    for y in range(57,70):
        if p[x,y][3] and p[x,y][0]>p[x,y][2]+14 and tag.get((x,y))=='arm': p[x,y]=(12,12,29,255)
for v in [(x,y) for x in range(84,92) for y in range(57,73) if tag.get((x,y))=='arm' or (x,y) not in tag and p[x,y][3]]: p[v]=CL
F=[".kkkkk.","kaaaa9k","kaaaa95","kaaa995","k9a9955",".k9955.","..555.."]; C_={'k':H('5b3324'),'a':H('eab087'),'9':H('cb8e71'),'5':H('8a5a45')}
for j,r in enumerate(F):
    for i,c in enumerate(r):
        if c!='.': p[79+i,60+j]=C_[c]
def grow(S_,n):
    for _ in range(n): S_=S_|{(x+a,y+b) for x,y in S_ for a in (-1,0,1) for b in (-1,0,1)}
    return S_
G={v for v,t in tag.items() if t in ('gown','leg','band')}; A=poly([(63,57.6),(74,56),(90,57),(91,69),(86,74),(74,74),(63,70)])
M=grow(G,1)|poly([(78,86),(89,86),(89,98),(77,98)])|A
keep={v for v,t in tag.items() if t in ('torso','cloak','inner','collar','head','still','hair','lock') and v not in A}|{v for v,t in tag.items() if t=='arm' and v[0]<63}|{v for v,t in tag.items() if t=='torso' and v[1]<69 and v[0]<77}|{v for v,t in tag.items() if t=='boot' and v[1]>=98}|{v for v,t in tag.items() if t=='cloak'}
M={v for v in M if v not in keep and 0<=v[0]<128 and 0<=v[1]<128}
if __name__=='__main__':
    save(im,M,'sit-f'); os.replace('epic-wrath-sit-f.png','epic-sit-wf.png'); os.replace('epic-wrath-sit-f-mask.png','epic-sit-wf-mask.png'); t=im.copy(); u=t.load()
    for v in M:
        if (v[0]+v[1])%3==0: u[v]=(255,0,200,255)
    t.save('mk.png'); print(len(M),grid(['epic-sit-wf.png','mk.png'],(40,40,98,114),13,'v1.png',2))
