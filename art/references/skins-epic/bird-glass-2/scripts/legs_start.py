# legs_start.py: start frames for PixelLab's walk on the even skeleton: only the near leg is dressed, everything else is plain pink, so that the leg can be cut out of the frames by its colour; the far leg is the same leg half a cycle later
from lib import *
from row import row
PINK=[(0,'0c0008'),(.15,'3c0a2c'),(.4,'9c2874'),(.65,'e050a8'),(.85,'f890cc'),(1,'ffd8f0')]
GREEN=[(0,'010a03'),(.15,'06280f'),(.4,'14702c'),(.65,'38b85a'),(.85,'8ae8a0'),(1,'dcffe4')]
pink=lambda c,R=PINK:ramp(R,.10+lum(c)/255*.95)
def dress(im,leg,top,out,R=PINK):
    """everything below `top` that is not `leg` turns pink"""
    p=im.load()
    for y in range(top,128):
        for x in range(128):
            if p[x,y][3] and (x,y) not in leg: p[x,y]=pink(p[x,y],R)
    im.save(out); return im
def solid(p,S,f):
    for v in S: p[v]=f(*v)
    for x,y in S:
        if any((x+a,y+b) not in S for a,b in N4): p[x,y]=K
def bird():
    im=load('bm-fin.png'); p=im.load()
    for y in range(128):                          # no plume behind, no cloak
        for x in range(0,53):
            if y>50 or y<48 and x<46: p[x,y]=CL
    for v in poly([(44,70),(57,70),(57,88),(62,91),(62,94),(53,107),(44,107)]): p[v]=CL
    far=poly([(50,96),(64,94),(63.4,101),(63.2,122),(50,122)]); body={(x,y) for y in range(50,128) for x in range(128) if p[x,y][3]}
    # the near thigh whole, from the hip to the knee plate
    T=poly([(60,69),(75,69),(75.4,78),(75.6,90),(73,91),(70,92),(68.4,95),(68,99),(64,99),(62.6,92),(60.6,82)])
    D=[(0,'0b0d0f'),(.3,'1f2225'),(.55,'282f30'),(.75,'2f4c45'),(.88,'1a4a40'),(1,'16201f')]
    TN=('0b0d0f','16181b','1f2225','282f30','2f4c45','1d5145','16302b')
    solid(p,T,lambda x,y:H(TN[max(0,min(6,int(((x-60.5-max(0,y-80)*.12)/15+.035*math.sin(y*.42)+.02*math.sin(y*1.3))*7)))]))
    for v in seg([(66,72),(67,77),(66,82)])+seg([(63,84),(65,89)]): p[v]=H('16181b')
    near=T|{(x,y) for x,y in poly([(64,88),(76,88),(76,100),(74,101),(74,108),(72.4,116),(80.4,118),(80.4,124),(62.6,124),(62.6,116),(64,110),(64,99)]) if p[x,y][3]}
    for y in range(69,101):                       # the far thigh stands before it
        for x in range(75,79):
            if (x,y) not in T: p[x,y]=H('1f2225') if x<77 else K
    near-={(x,y) for x,y in near if x>=75 and y<101 and (x,y) not in T}
    return dress(im,near,50,'in/skin2-bird-male-legs.png')
def glass():
    im=load('gm-b2.png'); p=im.load(); src=im.copy().load()
    for y in range(128):
        for x in range(0,53):
            if y>50: p[x,y]=CL
    for v in poly([(44,70),(54,70),(55,112),(44,112)])|poly([(48,84),(80,84),(80,101),(66,101),(65,112),(48,112)])|poly([(70,99),(80,99),(80,112),(71,112)]): p[v]=CL
    for v in poly([(50,108),(62.6,108),(62.6,122),(50,122)]): p[v]=src[v] if src[v][0]>src[v][2]+8 or lum(src[v])<14 else CL
    far=poly([(66,69),(76,69),(78.6,80),(79.4,90),(76,101),(66,101)]); R=[(0,'1e0101'),(.25,'41111e'),(.5,'5a081a'),(.75,'7a172b'),(1,'9a142d')]
    calf=poly([(54,99),(63,99),(60,104),(58,110),(51.4,110)])
    solid(p,far,lambda x,y:ramp(R,.2+(x-66)/40)); solid(p,calf,lambda x,y:ramp(R,.3))
    T=poly([(55.6,69),(72,69),(73.4,82),(74,102),(63,102),(59,86)]); TN=('1e0101','35040f','520810','7a172b','9a142d','7a172b','520810','35040f')
    solid(p,T,lambda x,y:H(TN[max(0,min(7,int(((x-56-(y-69)*.17)/14.6+.03*math.sin(y*.45)+.015*math.sin(y*1.4))*8)))]))
    for v in seg([(60,73),(64,80),(63,87)])+seg([(66,86),(69,93)]): p[v]=H('35040f')
    near=T|{(x,y) for x,y in poly([(63,101),(73,101),(73,108),(72,116),(80.4,118),(80.4,124),(62.6,124),(62.6,112)]) if p[x,y][3] or src[x,y][3]}
    for v in near-T:
        if src[v][3]: p[v]=src[v]
    for x,y in near-T:                            # nothing of the coat's hem on the boot
        c=p[x,y]
        if x<67 and y<113 and lum(c)>16: p[x,y]=H('41111e' if x>64 else '35040f')
        if x in (63,): p[x,y]=K
    CUFF=poly([(62.4,104),(63,99),(66,97.4),(71,93.4),(74,97),(74,103.6),(68,105)]); solid(p,CUFF,lambda x,y:H('e03138' if 68<=x<=70 and y<101 else 'bc1930' if 66<=x<=71 else '7a172b' if x>71 else '9a142d' if y<101 else '7a172b')); near|=CUFF
    for v in ((69,96),(70,96),(69,97)): p[v]=H('f48b93')
    for y in range(106,115):
        if p[68,y][3]: p[68,y]=H('e03138' if y<111 else 'bc1930')
    return dress(im,near,50,'in/skin2-glass-male-legs.png',GREEN)
if __name__=='__main__':
    a,b=bird(),glass(); print(row([a,b],(26,0,90,126),'v1.png',2,10))
