# check8.py: the Zmierzchnica woman's tones: only her skin changes, no alpha, no skin pixel of the drawing left behind, eyes and lips kept
from PIL import Image
T=['pale','light','tan','brown','dark','golden','yellow','grey']; SK={'fdcca7','f1af8c','df9173','cc7c61','9f5a45','73372a','cb8e71','bb6d56','b27460'}; LIP={'b23c40','cc5a5c','cc6a5c','e08a7a'}; EYE={'ffc83c','fffbe0','ffb02e','8a4a10'}
hx=lambda c:'%02x%02x%02x'%c[:3]
for d,n in (('portraits','skin-moth-female'),('walkers','skin-moth-female'),('riders','skin-moth-female'),('riders','skin-moth-female-2')):
    D=Image.open(f'src/client/art/{d}/{n}.png').convert('RGBA'); p=D.load(); U={}; a=0
    for t in T:
        g=Image.open(f'src/client/art/{d}/{n}-{t}.png').convert('RGBA').load()
        for y in range(D.height):
            for x in range(D.width):
                if p[x,y]!=g[x,y]: U.setdefault((x,y),0); U[x,y]+=1; a+=p[x,y][3]!=g[x,y][3]
    c={}
    for v in U: c[hx(p[v])]=c.get(hx(p[v]),0)+1
    left=[(x,y,hx(p[x,y])) for y in range(D.height) for x in range(D.width) if p[x,y][3] and hx(p[x,y]) in SK and (x,y) not in U]
    print(d,n,'changed',len(U),'alpha',a,'colours',c); print('   lips changed',sum(c.get(k,0) for k in LIP),'eyes changed',sum(c.get(k,0) for k in EYE),'skin colours left',len(left),left[:14])
