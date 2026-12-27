# rcompose.py: the riders with PixelLab's heads in their masks
from ride import *
PICK=dict(sm=1,sw=1,nm=1,nw=2); REINS=dict(sm=(60,57),sw=(58,56),nm=(58,57),nw=(57,56))
def rider(k,v=None,raw=False):
    im=Image.open(f'in/insight-head-{k}.png').convert('RGBA'); p=im.load(); h=load(f'rh-{k}{v or PICK[k]}.png').load(); m=Image.open(f'in/insight-head-{k}-mask.png').load()
    for y in range(104):
        for x in range(96):
            if m[x,y]: p[x,y]=h[x,y]
    if raw: return im
    G=sorted(groups(p,96,104),key=len)            # crumbs away
    for g in G[:-1]:
        for v in g: p[v]=CL
    for y in range(1,103):                        # a dark pixel that hangs on by one corner only
        for x in range(1,95):
            if p[x,y][3] and lum(p[x,y])<14 and sum(1 for a,b in N8 if p[x+a,y+b][3])<=1: p[x,y]=CL
    x,y=REINS[k]                                  # short reins from the hand, as with every rider
    for i,(a,b) in enumerate(((0,0),(1,0),(2,1),(3,1),(4,2),(5,2),(-1,2),(0,3),(1,3),(2,4),(3,4),(4,5))):
        if not p[x+a,y+b][3]: p[x+a,y+b]=H(('6b4430','4a2d1f')[i%2])
    return im
if __name__=='__main__':
    NAME=dict(sm='skin-system-male',sw='skin-system-female',nm='skin-narrator-male',nw='skin-narrator-female')
    from grid import grid
    I=[]
    for k in FIG: im=rider(k); im.save(f'rider-{NAME[k]}.png'); I.append(im); print(k,im.getbbox(),{c[3] for _,c in im.getcolors(9999)},len(im.getcolors(9999)))
    print(grid(I[:2],(4,16,72,98),'a.png',12)); print(grid(I[2:],(4,16,72,98),'b.png',12))
