# nearleg.py: the near leg cut out of PixelLab's frames by its colour (all the rest of the figure is pink or green there)
from walklib import *
pinkish=lambda c:c[0]-c[1]>12 and c[2]-c[1]>4
greenish=lambda c:c[1]>c[0]+8 and c[1]>c[2]+4
def cut(im,other,top=64):
    """{pixel: colour}: the big group of dressed pixels and the dark line round it"""
    p=im.load(); own={(x,y) for y in range(top,127) for x in range(16,100) if p[x,y][3] and not other(p[x,y]) and lum(p[x,y])>=15}; dark={(x,y) for y in range(top,127) for x in range(16,100) if p[x,y][3] and lum(p[x,y])<15}
    best=[]; left=set(own)
    while left:
        s=left.pop(); g={s}; Q=[s]
        while Q:
            x,y=Q.pop()
            for a,b in N8:
                v=(x+a,y+b)
                if v in left: left.remove(v); g.add(v); Q.append(v)
        best.append(g)
    best.sort(key=len,reverse=True); G=set(best[0])
    for g in best[1:]:                             # knee plate, greave and boot may be parted by a line
        if len(g)>=6 and min(abs(x-u)+abs(y-w) for x,y in g for u,w in list(G)[::3])<=5: G|=g
    line=set()
    for _ in range(2):
        for x,y in G|line:
            for a,b in N4:
                v=(x+a,y+b)
                if v in dark: line.add(v)
    # of the dark pixels only those within one step of the leg, and the ones closed in by it
    line={v for v in line if any((v[0]+a,v[1]+b) in G for a,b in N8)}
    return {v:p[v] for v in G|line}
if __name__=='__main__':
    import sys
    from row import row
    for w,oth,seeds,out in (('bird',pinkish,('1222302620','814097497','841220489'),'v1.png'),('glass',greenish,('376809336','550522960'),'v2.png')):
        F=[]
        for s in seeds: F+=[draw(cut(f,oth)) for f in frames(f'skin2-{w}-male-legs',s)]
        print(row(F,(22,62,94,126),out,8,4))
