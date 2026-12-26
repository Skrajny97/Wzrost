# hint.py: hints for PixelLab on the head of the new Gniew Niebios (walk scale): five thin broken bolts on a narrow band, the middle ones the tallest, and where the golden eye and the vein are
CL=(0,0,0,0); H=lambda h:tuple(int(h[i:i+2],16) for i in (0,2,4))+(255,)
def seg(P):
    out=[]
    for (x0,y0),(x1,y1) in zip(P,P[1:]):
        n=max(abs(x1-x0),abs(y1-y0))
        for i in range(n+1):
            v=(round(x0+(x1-x0)*i/n),round(y0+(y1-y0)*i/n))
            if v not in out: out.append(v)
    return out
BOLTS=[[(62,23),(62,20),(61,19),(61,16),(60,15),(60,13)],[(65,23),(65,18),(66,17),(66,12),(65,11),(65,8)],[(69,23),(69,17),(70,16),(70,10),(69,9),(69,3)],[(72,23),(72,18),(73,17),(73,12),(72,11),(72,7)],[(75,23),(75,20),(76,19),(76,16),(77,15),(77,12)]]
def head(p,dx=0,dy=0):
    S=set()
    for y in range(0,25):                         # the old crown goes, the hair under it stays
        for x in range(56,82):
            c=p[x+dx,y+dy]
            if c[3] and (y<20 or (c[0]>c[2]+22)): p[x+dx,y+dy]=CL
    for x in range(62,78):
        for y,h in ((24,'f3d770' if x%3 else 'fff6cf'),(25,'c99a34'),(26,'7d5a1e')):
            p[x+dx,y+dy]=H(h); S.add((x+dx,y+dy))
    for x in range(63,76):
        for y in (21,22,23):
            if not p[x+dx,y+dy][3] and (y>21 or 65<x<74): p[x+dx,y+dy]=H('c9ccda' if y>21 else '8d909f'); S.add((x+dx,y+dy))
    for B in BOLTS:
        L=seg(B)
        for i,(x,y) in enumerate(L):
            p[x+dx,y+dy]=H('f0c64a'); S.add((x+dx,y+dy))
            if i<len(L)-2: p[x+1+dx,y+dy]=H('fffbe6'); S.add((x+1+dx,y+dy))
    for (x,y),h in {(70,29):'3a2418',(71,29):'3a2418',(72,29):'3a2418',(73,29):'3a2418',(74,30):'3a2418',(71,31):'fffbe6',(72,31):'fffbe6',(73,31):'e8a51c',(74,31):'3a2418',(70,31):'c98a62',(70,32):'dda07a',(71,32):'dda07a',(72,32):'dda07a',(73,32):'dda07a',(71,30):'c98a62',(72,30):'c98a62',(73,30):'c98a62',(69,33):'f0c64a',(69,34):'f0c64a',(68,35):'f0c64a',(68,36):'fff0a8',(67,37):'f0c64a',(70,33):'dda07a',(70,34):'dda07a',(70,35):'dda07a',(69,35):'dda07a',(69,36):'dda07a'}.items(): p[x+dx,y+dy]=H(h); S.add((x+dx,y+dy))
    return S
