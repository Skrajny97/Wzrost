# glasswbase.py: the glass woman put together from PixelLab's drawings: head, trunk, shoulder of shards and arm from the first, the gown from the third (both mirrored), in the coordinates of the walk's first frame
from lib import *
M0=load('gf-m0.png').load(); M2=load('gf-m2.png').load()
UP=(-4,2); GO=(-4,1)
navy=lambda c:c[2]>c[0]+4 and c[2]>c[1]+2 and not c[0]>c[1]+14
def take(p,P,no=()): return {v:p[v] for v in (poly(P) if not isinstance(P,set) else P) if p[v][3] and v not in no}
def edge(S,dark=24):
    """dark pixels only where they touch something lit of the same part"""
    lit={v for v,c in S.items() if lum(c)>=dark}; return {v:c for v,c in S.items() if v in lit or any((v[0]+a,v[1]+b) in lit for a,b in N8)}
def shift(S,d): return {(x+d[0],y+d[1]):c for (x,y),c in S.items()}
def upper():
    head=take(M0,[(68.6,20),(80,20),(80,31),(78,34.8),(74.6,35.6),(72,35),(70,33),(69.4,30),(68.6,28)]); head={v:c for v,c in head.items() if not navy(c)}
    neck=take(M0,[(67.4,33.4),(69,30.6),(72,34),(75,35),(79,36),(79,41.8),(66.6,41.8),(66.6,37)]); neck={v:c for v,c in neck.items() if v not in head and not navy(c)}
    paul=edge({v:c for v,c in take(M0,[(50.6,31),(62,30.6),(66,34),(68,37),(68.4,41),(67,46.6),(53,47),(50.6,41)]).items() if not navy(c) and not (v[1]>=46 and c[0]>c[2]+20 and lum(c)>40)})
    trunk={v:c for v,c in take(M0,[(64.6,41),(69,41),(70,40),(76,40),(81,43.6),(82.4,46),(82.4,50),(80,51.4),(80,62),(80,65.4),(62.6,65.4),(62.6,60),(64.6,58)]).items() if not navy(c) and v not in paul}
    arm=edge({v:c for v,c in take(M0,[(54,46.4),(66,46),(64.6,51),(62.6,56),(60,61),(57,69),(55,72),(55.4,79),(51,82.6),(45.6,79),(45.6,73),(50,69),(50.4,62),(53,56),(54,50)]).items() if not navy(c)})
    return dict(head=head,neck=neck,paul=paul,trunk=trunk,arm=arm)
def gown():
    """the over-gown with its golden front edge and the folds behind it; the violet under-skirt in front; the strip of glass"""
    G=take(M2,[(56,62.6),(80,62.6),(82,68),(84,75),(85,84),(87,90),(87,99),(93,113),(93,118),(86,118),(82,122.4),(50,122.4),(50,118),(36,108),(36,104),(47,98),(57,80)])
    G={v:c for v,c in G.items() if not (v[0]>=78 and v[1]>=117 and c[0]>c[2]+20) and not (v[1]>=116 and v[0]<=52 and c[0]>c[2]+12 and lum(c)>14) and not (v[1]>=121 and v[0]<61)}
    front=[(74.6,62),(74.4,70),(74,76),(73.4,85),(71,92),(68.6,99),(66,104),(63,110),(60.8,114),(58.6,119)]
    fx=lambda y:next(a[0]+(b[0]-a[0])*(y-a[1])/(b[1]-a[1]) for a,b in zip(front,front[1:]) if a[1]<=y<=b[1]) if y<119 else 58.6
    strip=[(74.8,66),(77,64),(80.4,64),(82,69),(83.4,74),(83.4,80),(85,83),(86.4,88),(86.4,97),(84,98.6),(81,98.6),(77.6,95),(76.6,90),(75.4,84)]
    S=take(M2,strip); S={v:c for v,c in S.items() if v[0]+.5>fx(v[1]+.5)}
    O={v:c for v,c in G.items() if v[0]+.5<=fx(v[1]+.5)+.6 and v not in S}; U={v:c for v,c in G.items() if v not in O and v not in S and v[1]>=78}
    def main(Q):
        left=set(Q); G_=[]
        while left:
            q=left.pop(); g={q}; st=[q]
            while st:
                x,y=st.pop()
                for i,j in N8:
                    u=(x+i,y+j)
                    if u in left: left.remove(u); g.add(u); st.append(u)
            G_.append(g)
        k=max(G_,key=len); return {v:Q[v] for v in k}
    U={v:c for v,c in U.items() if not (v[0]>=84 and v[1]<=99 and lum(c)<14)}; O={v:c for v,c in O.items() if not (v[1]>=117 and c[0]>c[2]+14 and v[0]<57)}
    return dict(over=main(edge(O)),under=main(edge(U)),strip=main(S))
if __name__=='__main__':
    from row import row
    I=[]; A={**upper(),**gown()}
    def pic(L,d=(0,0)):
        im=Image.new('RGBA',(128,128),CL); p=im.load()
        for S in L:
            for (x,y),c in S.items():
                if 0<=x+d[0]<128 and 0<=y+d[1]<128: p[x+d[0],y+d[1]]=c
        return im
    for n,S in A.items(): I.append(pic([S])); print(n,len(S),end='; ')
    U,G=upper(),gown(); I.append(pic([shift(G['under'],GO),shift(G['strip'],GO),shift(G['over'],GO),shift(U['trunk'],UP),shift(U['neck'],UP),shift(U['head'],UP),shift(U['arm'],UP),shift(U['paul'],UP)]))
    print(row(I,(30,16,96,126),'v1.png',5,6))
