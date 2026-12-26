# legs4.py: her legs cut out of PixelLab's frames (row 4, seed 1928921388) with his outlines; what the outlines miss goes to the leg it touches
from lib import *
import walk_mm as m
SRC='lf%d-%d.png'
green=lambda c:c[1]>c[0]+12 and c[1]>c[2]+8
def raw(k,row=4):
    p=dic(load(SRC%(row,k+1))); G={n:{v:p[v] for v in poly(m.LEGS[k][n][0]) if v in p} for n in m.LEGS[k]}
    if 'far' in G: G['far']={v:c for v,c in G['far'].items() if v not in G['near']}
    left={v for v in p if v[1]>=85 and not any(v in g for g in G.values()) and not green(p[v])}
    for _ in range(6):
        for v in sorted(left):
            for n in G:
                if any((v[0]+a,v[1]+b) in G[n] for a,b in N4): G[n][v]=p[v]; left.discard(v); break
    return p,G,left
def heel(S):
    lo=max(y for _,y in S); X=[x for x,y in S if y>=lo-1]; r=[]
    for x in sorted(set(X)):
        if r and x-r[-1][1]<=2: r[-1][1]=x
        else: r.append([x,x])
    return max(r,key=lambda q:q[1]-q[0]),lo
if __name__=='__main__':
    for row in (4,3,2):
        print('row',row)
        for k in range(8):
            p,G,left=raw(k,row); print(k+1,{n:heel(g) for n,g in G.items()},'left',len(left))
