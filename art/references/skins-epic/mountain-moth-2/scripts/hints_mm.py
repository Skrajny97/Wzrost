# hints_mm.py: hints and masks for the parts of Zmierzchnica, him, on version 3: head with neck and fur, the wings, the trunk and thighs without the near arm
from lib import *
import wings2, shade
B=load('mm-a3.png'); SRC=dic(B)
W2=wings2.both(); FUR=[(39,34),(48,32),(55,32),(64,38),(64,47),(76,46.6),(82,38),(82,51),(74,50),(62,52),(50,52),(39,52)]
def wings_hint():
    im=B.copy(); p=im.load(); body=poly([(56,49),(80,49),(80,101),(60,101),(57,88),(55.4,70)])
    for v in poly([(8,44),(56,44),(58,60),(62,88),(62,100),(56,104),(48,124),(8,124)]):
        if v in SRC and v[1]>=50 and v not in body and not (v[0]>=48 and v[1]>=98 and SRC[v][0]<75): p[v]=CL
    fur={v for v in poly(FUR) if v in SRC and SRC[v][0]>SRC[v][2]+18}
    legs={v for v in poly([(50,96),(80,96),(84,126),(48,126)]) if v in SRC and abs(SRC[v][0]-SRC[v][2])<20 and SRC[v][0]<90}
    for v,c in W2.items():
        if v not in fur and v not in legs and not (v in body and v in SRC and v[0]>=(56 if v[1]<76 else 58 if v[1]<88 else 63)) and v[1]>=48: p[v]=c
    M={v for v in W2 if v not in fur and v not in legs}|{(x+a,y+b) for x,y in W2 for a in (-2,-1,0,1,2) for b in (-2,-1,0,1,2)}
    M={v for v in M if v not in fur and v not in legs and v[1]>=50 and not (v in body and v[0]>=(57 if v[1]<76 else 59 if v[1]<88 else 63)) and v[0]<66}
    return im,M
def head_hint():
    im=B.copy(); p=im.load()
    for v in poly([(74.6,12),(79,12),(79,39),(75,39.4),(74.6,33)]): p[v]=CL          # nothing before the face
    for v in poly([(73,36),(76,36),(76,40),(73,40)]): p[v]=CL
    far=[(74,22),(74,14),(72.6,10),(69,7),(63,5)]; near=[(68,21),(65,16),(62,13),(57,10),(48,10)]
    for v in seg(far): p[v]=H('baa276')
    for i,v in enumerate(seg(far)): p[v]=H(('d4ba94','baa276','9d8665','6a553e')[min(3,i*4//len(seg(far)))])
    for x in (71,72,73): p[x,24]=H('f3e6c4'); p[x,25]=H('ebddc0')
    for y in range(24,34): p[74,y]=H('ebddc0' if y<28 else 'd4ba94')
    for y in range(22,36): p[75,y]=K
    p[75,27]=H('d4ba94'); p[76,27]=K; p[74,30]=H('2a1608'); p[73,31]=H('2a1608')
    for x in range(70,75): p[x,33]=H('ebddc0' if x%2 else '3f2e1b')
    for x in range(70,75): p[x,34]=H('8a4a3a' if x>71 else 'cb8e71')
    for (x,y),h in {(74,35):'eab087',(73,35):'8a4a3a',(72,35):'8a4a3a',(73,36):'eab087',(74,36):'eab087',(73,37):'eab087',(74,37):'cb8e71',(75,36):'000105',(75,37):'000105',(72,38):'cb8e71',(73,38):'97653f',(74,38):'000105'}.items(): p[x,y]=H(h)
    # the hood falls in soft folds over neck and nape into the fur; a strip of bare throat; a close dark collar
    N=poly([(58,31),(63,33),(65,37.4),(68,39),(70,43),(74,47.6),(62,47.6),(57,42),(55,35)])
    for x,y in N: t=(x*1.0-(y-31)*.42)%5; p[x,y]=H('443c63' if t<1.2 else '3d335e' if t<2.6 else '241942' if t<4 else '120c2a')
    for x,y in poly([(68,38.6),(72.6,38.6),(72,42),(73,46),(70.6,44)]): p[x,y]=H('b9805f' if x<71 else '97653f')
    for x,y in seg([(63,35),(65,38),(68,41),(71,45)]): p[x,y]=H('be9d65')
    # fur in tufts: dark clefts between pointed locks
    for a,b in (((44,36),(41,41)),((48,38),(44,45)),((53,38),(50,46)),((57,40),(55,48)),((61,41),(60,48)),((78,42),(77,47))):
        for i,(x,y) in enumerate(seg([a,b])): p[x,y]=H('6a553e' if i>2 else '9d8665'); p[x+1,y]=H('baa276')
    M=poly([(54,17),(68,17),(76,20),(78,30),(78,39),(83,41),(83,52),(74,50.6),(62,53),(50,53),(37,53),(37,33),(48,31),(54,30)])-poly([(76,17),(84,17),(84,38),(78.6,38),(78,30)])
    return im,M
def bare_hint():
    im=B.copy(); p=im.load(); D={}; S=set()
    for v in poly([(56,50),(80,50),(82,76),(82,100),(60,100),(58,88),(55.6,70)]):
        if v in SRC: p[v]=CL
    for v,c in W2.items():                        # the wings go on behind him
        if v in poly([(50,50),(66,50),(66,104),(50,104)]) and not p[v][3]: p[v]=c
    V=shade.VIO; dark=['010005','05030f','0d0a1e','1b1239','241942','2d205a','3e2c69','4a3c75','5a4f86']
    shade.tube(D,(72.4,73),(75.8,93.4),4.2,3.4,dark,.3,.8); shade.tube(D,(65.4,75),(68.8,95),6.2,4.4,V,.28,1,streak=(.18,.62))      # far and near thigh
    shade.tube(D,(76.6,92),(76.8,96),2.7,2.5,dark,.3,.9); shade.tube(D,(70,94.6),(70.4,98.6),3.5,3.3,V,.3,1.05)                   # knees
    shade.plate(D,[(58.6,69),(76.6,69),(77,75),(75,79),(66,79),(60,78)],V,.3,.45)
    shade.plate(D,[(58.6,70.6),(69,70.6),(69.6,76),(67.6,82),(64,88.6),(60.6,83),(58.6,77)],V,.3,.9,hem='be9d65')                  # the hip plate and the front one
    shade.plate(D,[(71.4,70.6),(77,70.6),(77.4,77),(75,85.6),(72.2,79)],V,.35,.8,hem='be9d65')
    shade.plate(D,[(59.4,57),(76.4,57.6),(75.4,64.6),(74.4,69),(60.4,69)],V,.5,.62)                                              # the narrow waist
    for y0 in (61,65):
        for x in range(60,77):
            v=(x,y0+(1 if x>70 else 0))
            if v in D: D[v]=H('010005')
    shade.plate(D,[(57.6,49),(74,48.4),(78.6,51),(79,55.4),(76.6,59.6),(69,61),(59.4,60)],V,.52,1.05,hem='be9d65')                 # the breastplate
    for x in range(59,77):                        # the belt with a small golden clasp
        if (x,69) in D: D[x,68]=H('010005'); D[x,69]=H('be9d65' if x%5 else '9d8665'); D[x,70]=H('3f2e1b'); D[x,71]=H('010005')
    for (x,y),h in {(74,68):'d8a748',(75,68):'ffd878',(74,69):'ffd878',(75,69):'fff2bc',(76,69):'d8a748',(74,70):'d8a748',(75,70):'d8a748'}.items(): D[x,y]=H(h)
    keep={v for v in poly([(60,97),(80,97),(80,126),(50,126)]) if v in SRC and abs(SRC[v][0]-SRC[v][2])<22 and v[1]>=99}; fur={v for v in poly(FUR) if v in SRC and SRC[v][0]>SRC[v][2]+18}
    for v,c in D.items():
        if v not in keep and v not in fur: p[v]=c
    M={(x+a,y+b) for x,y in D for a in (-1,0,1) for b in (-1,0,1)}|poly([(56,50),(80,50),(80,99),(62,99),(57,88)]); M={v for v in M if v not in keep and v not in fur and v[1]>=48}
    return im,M
if __name__=='__main__':
    import subprocess
    for n,f in (('wings',wings_hint),('head',head_hint),('bare',bare_hint)):
        im,M=f(); im.save(f'out/skin2-moth-male-{n}.png'); save_mask(M,f'out/skin2-moth-male-{n}-mask.png'); show_mask(im,M,f'out/show-{n}.png')
    subprocess.run(['python3','view.py','out/v1.png','7','out/skin2-moth-male-head.png:4,0,90,126','out/skin2-moth-male-wings.png:4,0,90,126','out/skin2-moth-male-bare.png:4,0,90,126']); subprocess.run(['python3','view.py','out/v2.png','5','out/show-head.png','out/show-wings.png','out/show-bare.png'])
