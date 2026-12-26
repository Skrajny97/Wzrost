# final2.py: the two designs after the second mends: every part inside its own mask, the dark outline all round, no crumbs
from PIL import Image
from join import load,CL
from best import specks,gold,K,N4
from mend_lib import poly
from hint2 import lum
def lay(im,f,m):
    p=im.load(); q=load(f).load(); k=Image.open(f'epic-wrath-{m}-mask.png').load()
    for y in range(128):
        for x in range(128):
            if k[x,y]: p[x,y]=q[x,y]
def outline(im,P,top,skip=()):
    p=im.load(); S=set().union(*[poly(q) for q in P]); X=set().union(*[poly(q) for q in skip]) if skip else set()
    E=[v for v in S-X if p[v][3] and any(not(0<=v[0]+a<128 and 0<=v[1]+b<128) or not p[v[0]+a,v[1]+b][3] for a,b in N4)]
    for v in E:
        c=p[v]
        if gold(c): continue
        if lum(c)<top: p[v]=K
        else:                                     # a light border pixel keeps its light; the line goes outside it
            for a,b in N4:
                u=(v[0]+a,v[1]+b)
                if 0<=u[0]<128 and 0<=u[1]<128 and not p[u][3]: p[u]=K
def make(d,top,end,suffix=''):
    im=load(f'dye-{d}.png'); l=d.lower(); lay(im,f'n-{l}-end-{end}.png',f'{l}-end'); lay(im,f'n-{l}-top-{top}.png',f'{l}-top'); dx,dy=(0,0) if d=='A' else (5,1); D=lambda P:[(x+dx,y+dy) for x,y in P]
    specks(im,8)
    outline(im,[D([(38,37),(48,35),(60,34),(66,40),(74,50),(73,58),(38,58)]),D([(74.4,33),(90,33),(90,60),(74.4,60)])],118)      # the collar
    outline(im,[[(0,96),(36,96),(53,100),(53,126),(0,126)]] if d=='A' else [[(0,98),(26,98),(40,106),(42,126),(0,126)]],118)      # the cloud at the hem
    p=im.load()
    for y in range(18,52):                        # hair: a dark slate line under and above the mass, none round the thin ends
        for x in range(0,62+dx):
            c=p[x,y]
            if c[3] and not gold(c) and lum(c)<96 and c[2]>=c[0]-2 and any(not p[x+a,y+b][3] for a,b in N4 if 0<=x+a<128): p[x,y]=(26,28,48,255) if x>34+dx else (74,78,104,255)
    if d=='A':
        for v in poly([(14,90),(33,90),(31,99),(14,99)]):
            if p[v][3] and lum(p[v])<20 and v[0]<30: p[v]=CL
    else:
        for x in range(80,90):
            for y in range(119,125):
                if p[x,y][3] and p[x,y][2]>p[x,y][0]+10: p[x,y]=K
    specks(im,8); im.save(f'fin-{d}{suffix}.png'); return im
if __name__=='__main__':
    make('A',4,2); make('B',3,4)
