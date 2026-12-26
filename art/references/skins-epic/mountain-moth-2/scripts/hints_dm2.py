# hints_dm2.py: the second hints of Duch Gór, him: the head with hair and beard over the new ridge; the heavy near arm
from lib import *
from ridge import ring
from join_dm import join
import shade
D2=dic(load('dm-d2.png')); BASE=join(1,3); P0=dic(BASE)
def lock(D,L,w0,w1,cols=('f2fbfc','d4ddde','a8b3b6','7e8c92')):
    """one lock of hair along the points L, from w0 wide to a point; light above, shade below"""
    Q=[]; 
    for (x0,y0),(x1,y1) in zip(L,L[1:]):
        for i in range(12): Q.append((x0+(x1-x0)*i/12,y0+(y1-y0)*i/12))
    n=len(Q)
    for i,(x,y) in enumerate(Q):
        w=w0+(w1-w0)*(i/n)**1.3
        for j in range(int(math.ceil(w))): D[int(x),int(y-w/2+j)]=H(cols[min(3,int(j/max(1,w)*4))])
def head_hint():
    im=BASE.copy(); p=im.load()
    for v in poly([(40,17),(67,17),(68,40),(58,41),(44,44)]): pass
    D={}
    # three locks flying back from the temple in the wind, waving, apart only at their ends; the peaks stay free above them
    lock(D,[(69,23.4),(62,24.4),(56,26.6),(51,25.4),(47.6,26.6)],4.2,1.0); lock(D,[(68,28.4),(61,29.6),(54.6,32),(49.4,30.6),(45.4,32.2)],4.8,1.0); lock(D,[(67,33.4),(61,35),(56,37.4),(51.6,36.8)],4.6,1.0)
    R={v:c for v,c in ring(D).items() if v in D or (v[0]<66 and v in P0)}
    for v,c in R.items():
        if 0<=v[0]<128 and v[1]<41: p[v]=c if v in D else H('1f2e39')
    for v in poly([(66,24),(67.4,21),(76,20),(81.6,25),(82,38),(74,40),(69,40),(66.6,34)]):      # skull and face of version 2 before the locks
        if v in P0 and not (v[0]<69 and v[1]>24 and v in D): p[v]=P0[v]
    for (x,y),h in {(72,30):'e1dfd8',(73,30):'f2fbfc',(74,30):'f2fbfc',(75,30):'f2fbfc',(76,30):'e1dfd8',(77,31):'e1dfd8',(72,31):'97653f',(73,31):'5a3a28',(74,31):'5a3a28',(75,31):'5a3a28',(76,31):'97653f',(73,32):'cb8e71',(74,32):'ffffff',(75,32):'2f7fd0',(76,32):'1b4f8c',(77,32):'cb8e71',(74,33):'cb8e71',(75,33):'cb8e71',(76,33):'cb8e71',(73,33):'eab087'}.items(): p[x,y]=H(h)
    M=poly([(43,22),(52,22),(61,21),(65,19),(70,17.6),(82,17.6),(83,30),(83,38),(86.4,47),(86.4,58),(83,63),(70,64.6),(67.4,56),(69.4,51),(68,46),(65,41),(58,38.6),(52,41),(44,37),(42,30)])
    return im,M
def arm(dx=0,dy=0):
    """(upper arm with elbow plate, forearm with gauntlet)"""
    S=['05090f','1a2733','2a3d52','445b6f','5f788b','7896a8','9dbfcb','cfe3ea','f2fbfc']; U={}; F={}
    shade.tube(U,(64.4,50),(63.4,62),6.2,5.2,S,.30,1.0,streak=(.30,.80))
    for x,y in poly([(57,60),(63,61.4),(61,64),(57,64)]): 
        if (x,y) in U: U[x,y]=H('416239') if (x+y)%3 else H('5d694b')
    E_={}; shade.tube(E_,(62.6,65.4),(62.8,66.6),5.0,5.0,S,.25,1.1)
    shade.tube(F,(63.6,68),(67.6,81),7.0,5.6,S,.30,1.1,cap=False,streak=(.10,.86))
    for v in seg([(57,69),(62,68),(70,67)]): F[v]=H('cfe3ea')
    for v in seg([(62,82),(67,82),(73,80)]): F[v]=H('cfe3ea')
    for v in list(F):
        if v[0]<=60+((v[1]-68)*.3) and F[v]!=H(S[0]) and (v[0]+v[1])%4: F[v]=H('324b2f') if (v[0]*2+v[1])%3 else H('416239')
    G={}; shade.tube(G,(68.6,86),(69.6,89),6.2,5.6,S,.18,1.25)
    for x,y0 in ((65,89),(68,90),(71,90),(74,89)):        # fingers
        for y in range(y0,y0+5):
            if (x,y) in G: G[x,y]=H('0d1921')
    for x in range(64,75):
        if (x,87) in G and G[x,87]!=H(S[0]): G[x,87]=H('9dbfcb') if x%3 else H('0d1921')
    F={**G,**F}; mv=lambda D:{(x+dx,y+dy):c for (x,y),c in D.items()}
    return mv({**U,**E_}),mv(F)
def arm_hint():
    im=BASE.copy(); p=im.load(); U,F=arm(); A={**F,**U}; keep={v for v in P0 if v[1]<56 and v in poly([(50,40),(70,40),(70,54.6),(64,55.4),(58,54),(50,52)])}
    A={v:c for v,c in A.items() if v not in keep and v[1]>=52}
    lay(p,A); M={(x+a,y+b) for x,y in A for a in (-1,0,1) for b in (-1,0,1)}; M={v for v in M if v not in keep and v[1]>=52}; return im,M
if __name__=='__main__':
    import subprocess
    for n,f in (('head',head_hint),('arm',arm_hint)):
        im,M=f(); im.save(f'out/skin2-mountain-male-{n}.png'); save_mask(M,f'out/skin2-mountain-male-{n}-mask.png'); show_mask(im,M,f'out/show-d{n}.png')
    BASE.save('dm-e0.png')
    subprocess.run(['python3','view.py','out/v1.png','8','dm-e0.png:10,0,94,126','out/skin2-mountain-male-head.png:10,0,94,126','out/skin2-mountain-male-arm.png:10,0,94,126']); subprocess.run(['python3','view.py','out/v4.png','5','out/show-dhead.png','out/show-darm.png'])
