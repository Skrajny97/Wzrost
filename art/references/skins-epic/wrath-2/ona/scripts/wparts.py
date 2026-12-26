# wparts.py: her start frame cut into the layers of the walk (drawing coordinates)
from PIL import Image
from mend_lib import poly,load
from hint2 import lum
K=(0,1,6,255); CL=(0,0,0,0); N4=((1,0),(-1,0),(0,1),(0,-1))
F='fin-W0.png'
NEAR=poly([(41.4,42),(42.6,41.6),(43,39),(44,38),(45.4,37),(47,36),(50,35.6),(51,34.6),(53,33.6),(58,33.6),(59.4,35),(60,35.8),(62,36.4),(63.4,38),(64.4,40),(65.4,41.6),(66.4,44),(66.6,48),(66,50.4),(60,51.6),(52,52),(42.6,52),(42.6,49),(41.4,47.4)])
LOCK=poly([(62.6,27),(64,26),(67.6,26),(67,30),(66.6,36),(67.4,40),(69,43),(69.4,47),(68.6,50),(67.4,53),(67.4,56.6),(70.4,57.4),(70.4,59),(66.4,59),(64.6,56),(64.6,52),(66,49),(66.8,46),(65.6,41.4),(64,38.6),(62.6,36)])
FARC=poly([(74.6,36),(84,36),(84,49.6),(79.6,49.6),(78.4,45),(76.6,42),(75,40)])
FLOCK=poly([(74.2,40),(76.6,41.6),(78.4,44.6),(79,46),(79,48),(77.4,48),(76.4,46.6),(74.6,43)])
HEAD=poly([(56,0),(84,0),(84,24),(78,26),(78,38),(74.6,40),(75.4,44),(75.4,48),(72,50),(69.4,46.6),(67,41),(66.6,34),(67.6,26),(61.6,26),(59.4,21)])
hairlike=lambda c: lum(c)>70 and abs(c[0]-c[2])<44 and not c[0]>c[2]+14
def cut():
    p=load(F).load()
    for v in [(x,y) for x in range(36,43) for y in range(41,46)]:            # crumbs of his broader collar between hair and collar
        if p[v][3] and (lum(p[v])<34 or v in ((41,43),(41,44))) and not (v[0]==42 and v[1]>=45): p[v]=CL
    for v in [(x,y) for x in range(81,86) for y in range(40,50)]: p[v]=CL    # the spur of the far collar
    if p[80,44][3]: p[80,44]=K
    lock={v:p[v] for v in LOCK if p[v][3] and hairlike(p[v]) and lum(p[v])>86}
    near={v:p[v] for v in NEAR if p[v][3] and v not in lock}
    flock={v:p[v] for v in FLOCK if p[v][3] and hairlike(p[v]) and lum(p[v])>110}
    farc={v:p[v] for v in FARC if p[v][3] and v not in flock and v[1]<47}
    head={v:p[v] for v in HEAD if p[v][3] and v not in lock and v not in farc and v not in flock}
    hair={v:p[v] for v in poly([(8,16),(56,16),(58,22.4),(62,22.4),(63,26),(64,36),(60,40),(44,48),(38,52),(8,52)]) if p[v][3] and v not in near and v not in lock and v not in head and lum(p[v])>=40}
    return dict(hair=hair,near=near,lock=lock,farc=farc,flock=flock,head=head)
if __name__=='__main__':
    P=cut(); COL=dict(hair=(90,220,90),near=(230,90,230),lock=(255,150,0),farc=(90,120,255),flock=(255,230,0),head=(255,60,60)); im=load(F); t=im.copy(); u=t.load()
    for n,S in P.items():
        for v in S: u[v]=COL[n]+(255,)
    t.save('mk-parts.png'); print({n:len(S) for n,S in P.items()})
    from grid import grid
    print(grid([F,'mk-parts.png'],(14,4,86,62),15,'v1.png',2))
