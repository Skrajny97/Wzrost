# export.py <birdwalk|glasswalk|…> <name>: the finished frames with their parts: for every part a sheet of eight frames (1024 x 128) that holds only the pixels one sees of it, and the whole parts once, in the start frame's coordinates
import importlib,os,sys
from lib import *
mod,name=sys.argv[1:3]; w=importlib.import_module(mod); O=f'warstwy/{name}'; os.makedirs(O,exist_ok=True)
F=[w.frame(k) for k in range(8)]; names=[]
for f_ in os.listdir(O): os.remove(f'{O}/{f_}')      # only the current parts lie there
for k in range(8):
    for n in w.TAG[k].values():
        if n not in names: names.append(n)
for k,f in enumerate(F):                          # the dark line that was drawn at the end belongs to the part it runs round
    p=f.load(); T=w.TAG[k]
    for v in [v for v in T if not (0<=v[0]<128 and 0<=v[1]<128) or not p[v][3]]: T.pop(v)
    for _ in range(4):
        new={}
        for y in range(128):
            for x in range(128):
                if p[x,y][3] and (x,y) not in T:
                    t=next((T[x+a,y+b] for a,b in N8 if (x+a,y+b) in T),None)
                    if t: new[x,y]=t
        T.update(new)
        if not new: break
for n in names:
    s=Image.new('RGBA',(1024,128),CL); q=s.load(); c=0
    for k,f in enumerate(F):
        p=f.load()
        for (x,y),t in w.TAG[k].items():
            if t==n and 0<=x<128 and 0<=y<128 and p[x,y][3]: q[128*k+x,y]=p[x,y]; c+=1
    if c: s.save(f'{O}/{n}-8.png',optimize=True)
s=Image.new('RGBA',(1024,128),CL)
for k,f in enumerate(F): s.paste(f,(128*k,0))
s.save(f'{O}/all-8.png',optimize=True)
def one(S,n):
    im=Image.new('RGBA',(128,128),CL); p=im.load()
    for (x,y),c in S.items():
        if 0<=x<128 and 0<=y<128: p[x,y]=c
    im.save(f'{O}/part-{n}.png',optimize=True)
for n,S in getattr(w,'PARTS',w.P).items(): one(S,n)
for n,S in getattr(w,'WHOLE',{}).items(): one(S,n)
print(name,len(names),'parts',sorted(os.listdir(O)))
