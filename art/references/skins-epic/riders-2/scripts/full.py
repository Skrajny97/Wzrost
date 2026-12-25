# full.py: the finished full-size figures: PixelLab's legs and arms, the cloaks' ends rounded, loose specks gone
from compose import *
from collections import deque
def specks(im,least=6):
    """Loose bits smaller than `least` px that touch nothing go."""
    p=im.load(); left={(x,y) for y in range(im.height) for x in range(im.width) if p[x,y][3]}
    while left:
        s=left.pop(); C={s}; Q=deque([s])
        while Q:
            x,y=Q.popleft()
            for a in (-1,0,1):
                for b in (-1,0,1):
                    v=(x+a,y+b)
                    if v in left: left.remove(v); C.add(v); Q.append(v)
        if len(C)<least:
            for v in C: p[v]=CL
GT=([(4,68),(24,68),(24,104),(4,104)],[(30,60),(23,69),(17.4,71.4),(14,75),(13,80),(13.4,86),(14,91),(15,97),(17.6,103),(30,104)])
FT=([(6,74),(24,74),(24,106),(6,106)],[(30,66),(22,76),(17,79.6),(14.4,83),(14,88),(15,92),(16,97),(19,101.4),(26,106),(30,106)])
def full(n,k):
    im=Image.open(f'{n}-sit-{k}.png').convert('RGBA'); p=im.load()
    for y in range(128):
        for x in range(128): p[x,y]=p[x,y][:3]+(255,) if p[x,y][3]>=128 else CL
    if n=='gm': trim(p,*GT)
    if n=='gf': trim(p,*FT)
    for v in {'dm':[(78,69),(77,69),(79,69)],'gm':[],'gf':[]}[n]:
        if p[v][3] and sum(p[v][:3])<60: p[v]=CL
    if n=='dm':                                   # the waterfall's lower edge: its own dark blue outline all along, no black crumbs
        for v in ((45,89),(45,90),(45,91),(44,92),(46,88)):
            if p[v][3] and sum(p[v][:3])<60: p[v]=CL
        S={(x,y) for y in range(86,101) for x in range(24,47) if p[x,y][3]}
        for x,y in {(x+a,y+b) for x,y in S for a,b in N4}-S:
            if y>=88 and x<46 and not p[x,y][3]: p[x,y]=H('16405d') if any(p[x+a,y+b][3] and p[x+a,y+b][2]>120 for a,b in N4) else CL
    if n=='gm' and k==3:                          # the cuff in the walk's own pale grey
        for y in range(54,68):
            for x in range(80,88):
                c=p[x,y]
                if c[3] and c[0]>150 and c[1]>150: p[x,y]=H('b1b4be' if c[0]>200 else '9397a1')
    specks(im); return im
if __name__=='__main__':
    for n,k in (('dm',1),('dm',2),('dm',3),('gm',2),('gm',3),('gm',1),('gf',4),('gf',1),('gf',3)): full(n,k).save(f'full-{n}-{k}.png')
