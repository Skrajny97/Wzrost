# legs_dm.py: the start frame for the legs of Duch Gór, him: no ridge, no fall, no long hair; olive trousers up to the belt, knee plates, fur cuffs, greaves, boots; trunk and arm magenta (they are cut out of the frames)
from lib import *
P=dic(load('dm-c1full.png')); D2=dic(load('dm-d2.png')); T3=dic(load('dm-t3.png'))
from legs_mm import ramp
MAG=[(0,'14020e'),(.25,'4a0a36'),(.6,'a81c7e'),(1,'f06cc8')]; OL=['0d1510','1d2a1e','273527','313c2b','445640','5d694b','6b7758']
cut=lambda D,pts:{v:D[v] for v in poly(pts) if v in D}
SH=-8
def build():
    import shade
    C={}
    head=cut(P,[(66,19),(82,19),(82,38),(85,46),(84,52),(76,56),(70,54),(69,44),(64,38),(64,26)]); C.update(head)
    trunk=poly([(60,48),(70,46),(84,50),(87,58),(83,66),(83,76),(62,76),(60,62)])
    for v in trunk:
        if v not in head: c=T3.get(v,(0,0,0,255)); C[v]=ramp(MAG,min(1,lum(c)/170)) if v[1]>49 else ramp(MAG,.3)
    for v in trunk:
        if any((v[0]+a,v[1]+b) not in trunk and (v[0]+a,v[1]+b) not in head for a,b in N4): C[v]=K
    # far thigh, far knee, far boot
    ft=poly([(73,75),(82,75),(85.4,88),(85,99),(78,100)])
    for x,y in ft: s=(x-74-(y-75)*.2)/9; C[x,y]=H(OL[2] if s<.5 else OL[3] if s<.8 else OL[1])
    for v in ft:
        if any((v[0]+a,v[1]+b) not in ft for a,b in N4): C[v]=K
    dk=lambda c:(int(c[0]*.72),int(c[1]*.72),int(c[2]*.76),255)
    kn=cut(D2,[(71.6,95.6),(78.4,95.6),(78.4,104),(71.6,104)]); C.update({(x+7,y-2):dk(c) for (x,y),c in kn.items()})
    far=cut(D2,[(56,106),(68,106),(68,121),(62,121),(56,113)]); C.update({v:c for v,c in far.items() if c[2]-c[0]<62})
    # near thigh
    nt=poly([(61.6,75),(79,75),(80,88),(79.6,102),(64,102.6),(61,92)])
    for x,y in nt:
        s=(x-61.6-(y-75)*.05)/18; g=max(0,1-abs(s-.56)*1.9); f=.5+.5*math.sin(x*.9-y*.42); C[x,y]=H(OL[max(0,min(6,int(round((.22+.72*g)*(.80+.20*f)*6))))])
    for v in nt:
        if any((v[0]+a,v[1]+b) not in nt for a,b in N4) and v[1]>75: C[v]=K
    low=cut(D2,[(63,101.6),(72,101.6),(72,95.6),(79,95.6),(79,117),(88,117),(88,124),(67,124),(67,108),(63,108)]); C.update({v:c for v,c in low.items() if c[2]-c[0]<62})
    # a clearer greave: a steel plate with one light, moss on its edge
    G=poly([(70.4,107),(76.6,107),(76.6,115),(78,118),(71,118)])
    for x,y in G: s=(x-70)/7; C[x,y]=H('2a3d52' if s<.2 else '445b6f' if s<.38 else '9dbfcb' if s<.55 else '7896a8' if s<.72 else '445b6f' if s<.88 else '1f2e39')
    for v in ((71,109),(71,110),(72,110),(71,113),(72,114)): C[v]=H('416239')
    for v in G:
        if (v[0]+1,v[1]) not in G or (v[0]-1,v[1]) not in G: C[v]=K
    # near arm of version 1, magenta
    k=Image.open('out/skin2-mountain-male-arm-mask.png').load(); A={v:c for v,c in P.items() if k[v] and v in poly([(57,53),(70,53),(70,64),(73,70),(75,82),(76,92),(70,96),(62,94),(59,80),(57,66)])}
    C.update({v:(ramp(MAG,min(1,lum(c)/190)) if lum(c)>14 else K) for v,c in A.items()})
    return {(x+SH,y):c for (x,y),c in C.items()}
if __name__=='__main__':
    im=pic(build()); specks(im,10); im.save('out/dm-legs-start.png'); import subprocess; subprocess.run(['python3','view.py','out/v1.png','9','out/dm-legs-start.png:30,10,94,126','dm-c1full.png:38,10,102,126','src/mannequin-2.png:30,10,94,126'])
