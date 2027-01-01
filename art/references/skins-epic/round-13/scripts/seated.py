# seated.py <folder>: the two hints for PixelLab's seated figure (seated-1.png: the near hand on the reins; seated-2.png: the near hand on the thigh, the far one in its sleeve on the reins): the walk made to sit, at the walk's own size: its upper body as it is, the near arm raised to the reins, thigh and leg in the same pleated cloth, the walk's boot, the coat shorter; the pattern of the whole seated figure
import sys
from seat import *
from farshade import shade
def legs4():
    D={}; V=poly([(54,75),(67,74.4),(78,75.6),(85.6,78.6),(89,83),(89.4,88.6),(86,91.8),(71,91.6),(58,91),(53.4,85.8)])
    for x,y in V:                                   # two long pleats run along the thigh from the hip to the knee
        top=75.4+max(0,x-76)*.32; u=(y-top)/(91.6-top)
        D[x,y]=H('2a2a2c' if u<.13 else '3d3d3e' if u<.24 else '2a2a2c' if u<.35 else '030304' if u<.41 else '212123' if u<.60 else '1b1a1c' if u<.67 else '030304' if u<.73 else '151518' if u<.9 else '0b0b0d')
    V2=poly([(77.6,89),(89.2,87),(88.6,97),(89.2,106.4),(77,106.4),(77.6,97)])
    for x,y in V2:
        a,b=p.at([(77.6,89),(77.6,97),(77,106)],y),p.at([(89.2,87),(88.6,97),(89.2,106)],y); u=(x+.5-a)/(b-a)
        D[x,y]=H('0b0b0d' if u<.08 else '141417' if u<.24 else '212123' if u<.42 else '030304' if u<.50 else '212123' if u<.62 else '2a2a2c' if u<.72 else '3d3d3e' if u<.83 else '2a2a2c')
    for x,y in seg([(78,90.4),(84,91.2),(89,88.4)]): D[x,y]=H('030304')
    O=V|V2
    for x,y in O:
        if any((x+a,y+b) not in O for a,b in N4): D[x,y]=K
    for v in [v for v in V2 if (v[0],v[1]+1) not in O]: D[v]=K
    return {**move(l.BOOT,78,111),**D}
def rows_out(S,gone):
    """whole rows taken out, what is below moves up: every line stays whole"""
    return {(x,y-sum(g<y for g in gone)):c for (x,y),c in S.items() if y not in gone}
BOTH=(71,73,75,77,79,81,83,85,96,98); LOWER=(104,106,108,110)
def coat4(both=BOTH,lower=LOWER,dx=0):
    f=rows_out(co.fire(),both+lower); c=rows_out(co.cloth(),both); ln=lambda y:dx+.08*max(0,y-70)
    return tuple(lean(move(q,0,2+U),ln) for q in (f,c))
ARMP=[(59,31),(61.6,28),(66,27.4),(69.6,29.6),(71.4,34),(72.6,38),(74,42),(74.4,45),(73.6,46.4),(83,46.4),(84,45),(88,44),(94.6,46),(96,50),(95.4,57.4),(88,60),(82,57.6),(74,57.6),(66,55.6),(64,53.4),(62,49),(60,44),(58.6,40),(57.4,36)]
def rein_arm(dx=-3,dy=15):
    """the near arm held forward on the reins: shoulder, upper arm, bandaged forearm and fist as PixelLab drew them for the rider (r1.png)"""
    A=cut(dic('seat-1.png'),ARMP); A={v:c for v,c in A.items() if not (p.bone(c) and v[1]<45 and v[0]<82)}
    for v in [v for v in A if lum(A[v])<30 and v[1]<45 and v[0]>70]: A.pop(v)
    A=p.skin(A)
    for v,c in list(A.items()):                      # skin on skin: a brown line along the shoulder
        if p.warm(c) and v[1]<44 and any((v[0]+a,v[1]+b) not in A for a,b in ((1,0),(0,-1))): A[v]=H('6d4939')
    F={v:c for v,c in A.items() if v[0]>=82 and not p.bone(c)}; A={v:c for v,c in A.items() if v not in F}      # the fist as big as in the walk
    for x in (82,83):
        for y in range(47,58):
            if (x,y) not in A and (x-1,y) in A and p.bone(A[x-1,y]): A[x,y]=A[x-1,y]
    F=scaled(F,.86,(82.5,52),(83.6,51.8)); A={**A,**F}
    return move(A,dx,dy)
def far_reins():
    """the far arm in the wide sleeve of the robe, held forward to the reins: laid out for PixelLab"""
    D={}; edge=[(80.6,62.6),(80.0,66),(79.0,72),(77.4,79)]
    for x,y in poly([(70,55),(76,56.6),(79,59.6),(81,62.6),(80.4,66),(79.4,72),(77.8,79),(70,79)]):
        r=p.at(edge,y+.5) if y>=62 else 84
        D[x,y]=H('1b1a1c' if x<r-3 else '2a2a2c' if y<64 else '141417')
        if y>=62 and x>=r-1.2: D[x,y]=H('a1a097')
    O=set(D)
    for x,y in O:
        if any((x+a,y+b) not in O for a,b in N4) and x>72: D[x,y]=K if not p.bone(D[x,y]) else D[x,y]
    for y,(a,b_) in {64:(80,83),65:(80,84),66:(79,84),67:(79,84),68:(79,84),69:(79,84),70:(79,83)}.items():
        for x in range(a,b_): D[x,y]=H(('dad7cf','c2beb1','8f8b81')[(x-a)%3] if y<70 else '8f8b81')
    F={v:c for v,c in rein_arm().items() if v[0]>=79 and not p.bone(c)}; X=min(x for x,_ in F); Y=min(y for _,y in F)
    F=shade({(x-X+82,y-Y+61):c for (x,y),c in F.items()}); D.update(F); return D
def seated2():
    L=upper(-9,40); D={}; f,c=coat4(); D.update(far_reins()); D.update(f); D.update(legs4()); D.update(c); D.update(L['trunk'])
    k,a,b=P['tassels']
    for S,g in ((b,lambda y:.62*max(0,y-77)),(a,lambda y:.16*max(0,y-77))):
        q={(x,y-(0 if y<74 else 3)):v for (x,y),v in S.items() if not 74<=y<77}; D.update(lean(move(q,0,2+U),g))
    for n in ('knot','mane'): D.update(L[n])
    A=L['arm']; D.update(A); D.update({v:c for v,c in L['neck'].items() if v not in A})
    for n in ('bead0','bead1','bead2','bead3','bead4','mask'): D.update(L[n])
    return D
def seated():
    L=upper(26,101); D={}; f,c=coat4(); D.update(f); D.update(legs4()); D.update(c)
    D.update(L['trunk'])
    k,a,b=P['tassels']
    for S,g in ((b,lambda y:.62*max(0,y-77)),(a,lambda y:.16*max(0,y-77))):         # the rope ends lie over the thigh, a little shorter
        q={(x,y-(0 if y<74 else 3)):v for (x,y),v in S.items() if not 74<=y<77}; D.update(lean(move(q,0,2+U),g))
    for n in ('knot','mane'): D.update(L[n])
    A=rein_arm(); D.update(A); D.update({v:c for v,c in L['neck'].items() if v not in A})
    for n in ('bead0','bead1','bead2','bead3','bead4','mask'): D.update(L[n])
    return D
if __name__=='__main__':
    for name,D in (('seated-1',seated()),('seated-2',seated2())):
      soft=set(coat4()[0])|set(move(P['mane'],0,2+U+w.LOW))
      for (x,y) in [v for v in D if lum(D[v])>26 and v not in soft]:
        for a,b in N4:
            if (x+a,y+b) not in D: D[x+a,y+b]=K
      for _ in range(2):
        for v in [v for v in D if lum(D[v])<9 and v not in soft and sum((v[0]+a,v[1]+b) in D for a,b in N4)<=1]: D.pop(v)
      pic(D).save(f'{sys.argv[1]}/{name}.png',optimize=True); print(name,pic(D).getbbox())
