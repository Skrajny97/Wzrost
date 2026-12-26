# join.py: a design from its masked parts: every part only inside its own mask
from PIL import Image
CL=(0,0,0,0)
def load(f):
    im=Image.open(f).convert('RGBA'); p=im.load()
    for y in range(im.height):
        for x in range(im.width): p[x,y]=p[x,y][:3]+(255,) if p[x,y][3]>=128 else CL
    return im
def join(base,parts):
    im=load(base); p=im.load()
    for f,m in parts:
        q=load(f).load(); k=Image.open(f'epic-wrath-{m}-mask.png').load()
        for y in range(128):
            for x in range(128):
                if k[x,y]: p[x,y]=q[x,y]
    return im
if __name__=='__main__':
    import itertools
    for h,c in ((1,3),(2,3),(3,1),(4,4)): join('a-3.png',[(f'm-a-head-{h}.png','a-head'),(f'm-a-cloak-{c}.png','a-cloak')]).save(f'A-{h}{c}.png')
    for h,t in ((1,1),(2,3),(3,2),(4,4)): join('b-1.png',[(f'm-b-head-{h}.png','b-head'),(f'm-b-train-{t}.png','b-train')]).save(f'B-{h}{t}.png')
