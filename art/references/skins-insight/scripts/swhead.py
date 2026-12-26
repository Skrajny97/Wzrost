# swhead.py: the head of the System's woman: his visor and light in her size of face, a finer mouth and chin, her long hair from the brow back; and the mask for PixelLab
from sysdye import *
D=-6
def head():
    im=load('sw-b1.png'); p=im.load(); h=load('sm-h1.png').load()
    for v in poly([(64.6,12),(78,12),(78,38.4),(73,38.4),(71,39),(66,38),(64.6,35)]): p[v]=CL
    for y in range(14,39):
        for x in range(68 if y>=20 else 66,83):
            c=h[x,y]
            if c[3] and not (y>=37 and x<70) and not (y>=38 and x<75): p[x+D,y]=c
    HR=['04080b','08131a','0d2129','14353c','1f5559','2e7f80']
    for y in range(16,38):                        # behind the visor the hair sweeps back in bows
        for x in range(56,64 if y>=20 else 67):
            r=math.hypot(x-70,(y-34)*.92); q=(r*.62+math.atan2(34-y,70-x)*.9)%2.6; t=max(0,1-abs(q-1.3)/1.3); lit=max(0,1-abs(math.atan2(34-y,70-x)-1.02)/.62); p[x,y]=H(HR[min(5,int(t*(1.5+3.2*lit)))])
    F={(69,32):'dfa288',(70,32):'e5ac93',(71,32):'e5ac93',(72,32):'d4a18e',(73,32):'3d1c1a',(69,33):'dfa288',(70,33):'e5ac93',(71,33):'e5ac93',(72,33):'c4746a',(73,33):'3d1c1a',(69,34):'c88f7a',(70,34):'e5ac93',(71,34):'c4746a',(72,34):'a34f49',(73,34):'3d1c1a',(70,35):'e5ac93',(71,35):'e5ac93',(72,35):'d4a18e',(73,35):'3d1c1a',(70,36):'dfa288',(71,36):'e5ac93',(72,36):'3d1c1a',(70,37):'d4a18e',(71,37):'d4a18e',(72,37):'3d1c1a',(70,38):'3d1c1a',(71,38):'3d1c1a'}
    for x in range(72,77):
        for y in range(33,39): p[x,y]=CL
    for v,c in F.items(): p[v]=H(c)
    for v in ((64,38),(65,38),(66,38),(67,38),(68,38),(69,38)): p[v]=H('10191e')
    p[64,37]=H('10191e')
    M=poly([(55.6,13),(72,13),(76.6,20),(76.6,33),(74,39),(66,39.4),(60,37),(55.6,36)])
    return im,M
if __name__=='__main__':
    im,M=head(); save(im,M,'skin2-system-female-head')
    from grid import grid
    print(grid([im,show('skin2-system-female-head')],(48,11,80,43),'a.png',24))
