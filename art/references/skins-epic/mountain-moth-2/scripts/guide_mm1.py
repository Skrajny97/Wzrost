# guide_mm1.py: the pattern of the first order for Zmierzchnica, him: the armour and pose of the old start frame (the pose of Gniew A) with clearer violet lights, the head three pixels higher and further back so that he stands upright, the wings of wings.py, long antennae
from lib import *
import wings
O=dic(load('../../gmwt/art/references/walks/start/skin-epic-shadow-male.png')); C={}
cut=lambda D,pts:{v:D[v] for v in poly(pts) if v in D}
mv=lambda D,dx,dy=0:{(x+dx,y+dy):c for (x,y),c in D.items()}
C.update(wings.both())
RAMP=[(0,'000105'),(14,'0d0a1e'),(26,'1b1239'),(40,'2d205a'),(56,'4a3c75'),(74,'6b5ea2'),(96,'8f84c7'),(130,'a59bd4')]
def ramp(L):
    for (a,ca),(b,cb) in zip(RAMP,RAMP[1:]):
        if L<=b: t=(L-a)/(b-a); A,B=H(ca),H(cb); return tuple(round(A[i]+(B[i]-A[i])*t) for i in range(3))+(255,)
    return H(RAMP[-1][1])
body=cut(O,[(55,46),(80,46),(80,74),(84,74),(84,98),(76,102),(76,114),(82,118),(82,126),(48,126),(48,106),(56,101),(56.4,86),(55,70)])
for v,c in body.items():
    if c[2]>c[0]+8 and c[2]>c[1]+8: c=ramp(min(130,(lum(c)-6)*1.12)) if lum(c)>30 else ramp(lum(c)*.8)
    C[v]=c
# the fur: the portrait's own right half, mirrored for the back of the shoulder, tufts apart
P=dic(load('src/mm-portrait.png')); fur=lambda c:c[0]>c[2]+22 and lum(c)>78
F=cut(P,[(49,36),(56,30),(62,25),(66,25),(71,29),(75,37),(74,44),(66,45),(60,42),(52,42)]); F={v:c for v,c in F.items()}
C.update(place(F,(61,36),(54,42),1.16,1.02,flip=True,soft=False))
C.update({v:c for v,c in mv(cut(O,[(74,36),(82,40),(82,50),(75,48)]),0,1).items()})
# neck, then the head with hood and mask, higher and further back
for x in range(63,73):
    for y in range(36,46): C[x,y]=H('0d0a1e') if x<66 else H('241942') if x<68 else H('cb8e71') if y<42 and x<72 else H('0d0a1e')
hd=cut(O,[(56,17),(66,15.6),(74,17),(79,20),(79,38),(74,40),(68,38.6),(62,35),(56,31)]); hd={v:c for v,c in hd.items() if not (v[1]<19 and v[0]>=70 or v[1]<18)}
C.update(mv(hd,-3,-1))
def antenna(L,base,tip):
    for i,v in enumerate(seg(L)): C[v]=H(('e9d8ad','d4ba94','baa276','9d8665','6a553e')[min(4,int(5*i/len(seg(L))))])
antenna([(65,17),(63,12),(59,7),(54,4),(48,3)],0,0); antenna([(70,17),(71,11),(74,6),(79,3)],0,0)
if __name__=='__main__':
    im=pic(C); im.save('out/skin2-moth-guide.png')
    import subprocess; subprocess.run(['python3','view.py','out/v1.png','8','out/skin2-moth-guide.png','src/gniew-A-start.png'])
