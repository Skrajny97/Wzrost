# guide_dm5.py: the strict side view of Duch Gór from the parts of the third round: fall, ridge, shoulder, arm, trunk of version 1, hair, beard and icicles of version 2, the face in profile of his accepted walk; the peaks stand behind and above the near shoulder, the head is free
from lib import *
from ridge import ring
A=dic(load('dm-c1.png')); B=dic(load('dm-c2.png')); O=dic(load('../../gmwt/art/references/walks/start/skin-epic-warrior-male.png'))
cut=lambda D,pts:{v:D[v] for v in poly(pts) if v in D}
mv=lambda D,dx,dy=0:{(x+dx,y+dy):c for (x,y),c in D.items()}
blue=lambda c:c[2]-c[0]>62; C={}
RX=-19                                            # the ridge: how far back it stands
def build():
    # the fall, and deep water behind the back
    F=cut(A,[(42,48),(58,48),(58,60),(59,78),(60,92),(54,94),(52,108),(48,113),(44,122),(12,122),(12,102),(26,102),(36,80)]); F={v:c for v,c in F.items() if blue(c) or min(c[:3])>170 or lum(c)<30 and v[0]<48}
    C.update(mv(F,-4))
    for x,y in poly([(46,50),(60,50),(62,80),(61,100),(54,112),(42,113),(46,90)]):
        if (x,y) not in C: s=(x*2-y//3)%11; C[x,y]=H('20507c') if s>3 else H('2a608d') if s>1 else H('4483aa')
    # ridge
    PK=cut(A,[(69.5,7),(78,18),(79,22),(70,25),(62,28),(58,37),(50,37),(49,30),(55,17),(60,17)]); C.update(mv(PK,RX,2)); C.update(mv(PK,RX,-3))
    slope=poly([(56+RX+4,30),(62+RX,24),(70+RX,16),(79+RX,20),(66,36),(66,46),(34,46)])
    for x,y in slope:
        if (x,y) not in C: k=((x*2+y)//3)%5; C[x,y]=H(('2a3d52','445b6f','3c4f62','1f2e39','556b7c')[k])
    for v in ring({q:0 for q in slope}):
        if v not in C: C[v]=K
    # legs in pose two
    dk=lambda c:(int(c[0]*.60),int(c[1]*.62),int(c[2]*.70),255); nb=lambda D:{v:c for v,c in D.items() if not blue(c)}
    far=nb(cut(A,[(48,92),(57,92),(62,88),(71,90),(71,101),(66,106),(63,114),(64,122),(46,122),(46,104)])); C.update({v:dk(c) for v,c in mv(far,6,-3).items()})
    for x,y in poly([(66,82),(76,80),(78.6,88),(77.6,96),(72,99),(66,96)]): C[x,y]=H('313c2b') if (x+y)%6 else H('273527')          # far thigh before the near one
    kn=nb(cut(A,[(89,87),(97,87),(97,97),(90,97)])); C.update({v:dk(c) for v,c in mv(kn,-19,3).items()})
    near=nb(cut(A,[(82,93),(90,92),(90,97),(98,97),(98,103),(97,110),(108,110),(108,122),(88,122),(88,106),(82,104)])); N={}
    for (x,y),c in near.items(): N[x-24-round(max(0,y-99)*.13),y]=c
    TH=poly([(57.6,76),(70,76),(74,86),(74,97),(61,98.4),(58,90)])
    for x,y in TH: s=(x-58-(y-76)*.12); C[x,y]=H('273527') if s<3 or (x*3+y*2)%23<3 else H('445640') if s<6 else H('5d694b') if s<11 else H('445640') if s<13 else H('313c2b')
    for x,y in TH:
        if any((x+a,y+b) not in TH for a,b in N4): C[x,y]=K
    C.update(N); C.update(mv(kn,-23,4))
    # trunk: its near half, the middle line is his front
    T=nb(cut(A,[(64,49),(84,49),(84.6,58),(84,64),(86.4,65),(86.4,72),(84,74),(83.4,93),(79,90),(75,80),(74,76),(66,78),(60,70)])); D={}
    for (x,y),c in T.items():
        if 72<=x<77: continue
        X=x-(5 if x>=77 else 0); d=-3 if y<55 else -2 if y<58 else -1 if y<60 else 1 if y<63 else 2 if y<72 else 1 if y<76 else 0
        if X>=70 and d<0:
            D[X-d,y]=c
            for q in range(70,70-d): D.setdefault((q,y),c if X==70 else (68,91,111,255))
        else: D[X-d if X>=70 else X,y]=c
    hp=nb(cut(A,[(60,71),(74,71),(75,76),(72,84),(66,86.6),(59,86)])); D={**mv(hp,-1),**D}
    C.update(D)
    for x,y in list(D):
        if (x+1,y) not in C and x>70: C[x+1,y]=K
    AR=nb(cut(A,[(54,49),(66,49),(66,60),(65,71),(72,74),(72,84),(62,85.6),(56,80),(52,68),(53,58)])); C.update(mv(AR,1))
    # hair of version 2, twelve pixels further back, with a few tips flying over the ridge
    HR=cut(B,[(58,25),(62,22),(70,21.6),(75,21),(76,29),(76,40),(71,37),(66,35.6),(60,34)]); HR={v:c for v,c in HR.items() if lum(c)>74 and not blue(c)}
    h=mv(HR,-12); C.update({(x+a,y+b):H('1f2e39') for x,y in h for a,b in N4 if (x+a,y+b) not in h and y<34}); C.update(h)
    for L in ([(50,25),(45,24),(40,25),(37,27)],[(49,28),(44,28),(39,30),(36,33)],[(49,31),(45,32),(41,35)]):
        for i,(x,y) in enumerate(seg(L)):
            C[x,y]=H('f2fbfc' if i<6 else 'd4ddde' if i<10 else 'a8b3b6')
            if i<9: C[x,y+1]=H('bfcacd' if i<5 else '7e8c92')
    # the face in profile, beard of version 2
    HD=cut(O,[(61.6,30),(62.4,22),(66,17),(72,16),(77,18.6),(78.6,24),(78.6,34),(79.4,39),(74,41),(68,38),(64,35)]); BD=cut(B,[(74,40),(77,36),(86,38.6),(90,42),(90,50),(86,55),(82,63),(75,63),(72,55),(74,48)]); BD={v:c for v,c in BD.items() if lum(c)>92 and not blue(c)}
    b=mv(BD,-12,0); C.update({(x+a,y+q):K for x,y in b for a,q in N4 if (x+a,y+q) not in b and y>40}); C.update(b); C.update(mv(HD,-3,2))
    # shoulder armour with firs and icicles
    S=cut(A,[(41,46),(44,42),(42,38),(44,28),(49,24),(54,34),(58,33.6),(64,33.6),(70,38),(74.6,46),(73,50.4),(66,50.4),(58,48),(50,49),(43,52)]); S={v:c for v,c in S.items() if not (min(c[:3])>95 and v[1]<35 and v[0]>62) and not blue(c)}
    C.update(mv(S,-8,1))
    for x,y,n in ((38,52,4),(43,51,3),(49,50,5),(55,51,3),(60,52,4)):
        for i in range(n): C[x,y+i]=H(('e3fafd','cef7fd','a9e5f7','7cc8e4','4c94bb')[min(4,i*5//n)])
    C.update({v:c for v,c in b.items() if v[0]>=67})
    im=pic(C); specks(im,24); return im
if __name__=='__main__':
    im=build(); im.save('out/skin2-mountain-guide-3.png')
    import subprocess; subprocess.run(['python3','view.py','out/v1.png','8','out/skin2-mountain-guide-3.png','dm-c2.png','src/gniew-A-start.png'])
