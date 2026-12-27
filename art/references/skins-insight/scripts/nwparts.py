# nwparts.py: the Narrator's woman taken apart (PixelLab, nw-a1): every part one drawing; what lies hidden goes on in the colours beside it
from fin import *
from book import book
a=load('nw-a1.png').load()
gold=lambda c:c[0]>c[2]+24 and c[0]>c[1]+4 and lum(c)>70
hairy=lambda c:c[0]>c[2]+30 and c[0]>c[1]+12
EDGE=[(70,46.4),(69,47.4),(65.4,49),(63,51),(60,53.4),(57,55.6),(54.6,58),(52,60.6),(50,63.6),(48.6,65.6),(46.4,69),(44,71.6),(41.4,74.6),(38,77.6),(35.6,81.4),(33,84.4),(31,88),(29,91),(27.4,95),(26.4,99.6),(25.6,103),(25.6,109)]
def edge(y):
    for (x0,y0),(x1,y1) in zip(EDGE,EDGE[1:]):
        if y0<=y<=y1: return x0+(x1-x0)*(y-y0)/(y1-y0)
    return 70 if y<46 else 25.6
def cut(P,no=()): return {v:a[v] for v in (poly(P) if not isinstance(P,set) else P) if a[v][3] and v not in no}
def outer():
    out={}
    for y in range(41,111):
        G=[x for x in range(18,72) if a[x,y][3] and gold(a[x,y]) and abs(x-edge(y))<3.4]; g=max(G) if G else round(edge(y)); X=[]
        for x in range(12,g+1):
            c=a[x,y]
            if c[3] and not (hairy(c) and y<66 and x<62 and not (gold(c) and abs(x-edge(y))<3.4 and y>47)) and not (y<48 and (c[0]>c[2]+6)) and x>=edge(y)-24: out[x,y]=c; X.append(x)
        if y<47: g=69
        else: out[g+1,y]=H('07070f')
        if y<66:                                  # where the hair lies on it the cloak goes on
            lo=min([x for x in X if lum(out[x,y])>9] or [g]); far=round({41:58,44:55,48:53,52:50.6,56:48.6,60:46.4,65:44.4}.get(y,0) or 58-(y-41)*.58)
            for x in range(far,g):
                if (x,y) not in out or x<=lo+1 and lum(out[x,y])<9 and x>far: out[x,y]=H('161632' if x>far+1 else '222347')
            out[far-1,y]=K
    for v in ((17,94),): out.pop(v,None)
    im=draw(out); p=im.load()
    for g in groups(p)[1:]:
        for v in g: out.pop(v,None)
    return out
def lining():
    out={}
    for y in range(47,111):
        for x in range(25,71):
            c=a[x,y]
            if x>edge(y)+.6 and c[3] and not (gold(c) and abs(x-edge(y))<2.4): out[x,y]=c
    blue=lambda c:c[2]>c[0]+10 or lum(c)>150 or gold(c)
    hid=poly([(53.6,52),(71,46),(71,104),(66,108.6),(50,108.6),(38,106.4),(47,97),(52,92),(50.6,86),(53,82),(52.6,70),(55,64)])
    for x,y in hid:                               # under coat, book, arm and legs: the same night in long folds, a few stars
        if not (out.get((x,y)) and blue(out[x,y]) and x<50 and y<104 or out.get((x,y)) and blue(out[x,y]) and 63<=x<=69 and 95<=y<=107 and out[x,y]!=K):
            q=(x+(y-60)*.30)%9; out[x,y]=H('1b1c3c' if 2<=q<5.4 else '161734' if q<2 or q<7 else '10112a')
    for v,c in {(54,97):'8d8d97',(48,102):'c5c4cb',(56,88):'8d8d97',(61,97):'ebd7a3',(52,106):'8d8d97',(64,90):'c5c4cb',(58,103):'c5c4cb'}.items():
        if v in hid: out[v]=H(c)
    for v in [v for v in out if v[1]>105 and v[0]<50 and not blue(out[v])]: out.pop(v)
    for y in range(47,102):
        x0=min((x for x,yy in out if yy==y),default=None)
        if x0:
            for i in range(1,6): out.setdefault((x0-i,y),H('10112a'))
    for y in range(94,110):                       # the far golden edge
        x=round(70-max(0,y-102)*.3); out[x,y]=H('a28859' if y%3 else 'c0a46a')
        for q in range(x+1,74): out.pop((q,y),None)
    for x in range(26,72):                        # one dark line under the hem
        Y=[y for y in range(90,111) if (x,y) in out]
        if Y and lum(out[x,max(Y)])>9: out[x,max(Y)]=H('07070f')
    return out
FACE=poly([(63,31),(66,29),(69,27),(72,23),(79,22),(79,38.6),(76,39),(69,42),(69,40),(63,38)])
def head():
    S=cut([(51,24),(60,18),(72,18),(79,21),(79,38.6),(76,39.4),(71.6,39.6),(70,41),(66,41.6),(63,38.4),(53,38.4),(53,30),(51,29.6)])
    S.update({(73,30):H('dff5ec'),(74,30):H('5fd0c4'),(75,30):H('2d9d93')})     # the eye in the colours of her portrait
    return {v:c for v,c in S.items() if not (hairy(c) and v[0]<62) and not (v[1]>=37 and v[0]<62 and lum(c)<60 and c[0]>c[2])}
def hairback():
    S={v:c for v,c in cut([(33,36.6),(58,36.6),(63,37.6),(67,34),(71,31),(72,40),(68,42.6),(60,43),(56,48),(50,58),(48,63),(45,66),(33,64)]).items() if c[0]>c[2]+14 and c[0]>c[1]+6 and not (v[0]>=69 and lum(c)>150)}
    S={v:c for v,c in S.items() if not (gold(c) and v[0]<66 and v[1]>=57 and v[0]>=53)}
    return S
def lock(): return {v:c for v,c in cut([(74.4,38.8),(77,39.4),(79,42),(82,44),(82,60),(77,60),(76,56),(77,50),(75.4,46),(74.4,42)]).items() if c[0]>c[2]+14 and v!=(80,45)}
def throat():
    S=cut([(66.4,40.6),(70,38.6),(74.6,38.6),(75.6,44),(75.6,48),(69,48),(68,45),(66.4,43)]); return {v:c for v,c in S.items() if not (hairy(c) and v[0]>=75 and v[1]<43 and lum(c)<130)}
def trunk():
    T={}
    for y in range(44,67):
        for x in range(56,76):
            c=a[x,y]; inside_=x>=round(edge(y))+1 if y>46 else True
            vis=c[3] and x>=64 and not hairy(c) and y>=48 and not (gold(c) and x<70)
            if vis: T[x,y]=c
            else:
                t=(x-56)/9; T[x,y]=H('0d0d12' if t<.12 else '14131a' if t<.34 else '1c1a22' if t<.62 else '28252c' if t<.9 else '1c1a22')
    for y in range(48,67): T[56,y]=K; T[57,y]=H('0d0d12')
    for y in range(63,66):                        # the belt runs on to her back
        for x in range(57,66): T[x,y]=a[66,y] if y!=64 else H('302e33')
    for y in range(56,66): T[75,y]=K
    return T
def skirt():
    S=cut([(50.4,87),(52,80),(55,70),(57,66),(69.6,66),(70.6,71),(70.6,84),(69.6,93.6),(60,93),(52,90)])
    for x,y in poly([(57,66),(69,66),(70,70),(69.4,84),(66,86),(54,86),(53,82),(55,72)]):
        c=S.get((x,y))
        if c is None or y<84 and 53<=x<=69 or c[0]>c[2]+14:
            t=(x-53)/16; q=(x-(80-y)*.12)%6.2; S[x,y]=H('0d0d12' if t<.06 else '1c1a22' if t<.3 or q<1.1 else '28252c' if t<.6 else '302e33' if t<.86 else '1c1a22')
    for y in range(66,87):
        X=[x for x,yy in S if yy==y]; S[min(X),y]=K
    for y in range(68,86): S[70 if y<81 else 69,y]=H('8d8d97')
    for y in range(68,81): S[71,y]=K
    return S
def farfront():
    S=cut([(70.6,66),(76,66),(76,76),(77,82),(80,88),(80,94),(69.6,95),(69.6,80)]); S={v:c for v,c in S.items() if not (v[0]>=76 and v[1]<81) and not (v[0]>=77 and v[1]<83) and c[0]<=c[2]+20}
    for x,y in poly([(66,66),(74,66),(75,80),(77,92),(68,93)]): S.setdefault((x,y),H('14151d'))
    return S
def arm():
    S=cut([(54.6,54),(57,50),(64,50),(64,66),(64,71),(66,75),(66.4,81),(65,84),(60,84),(58,80),(58,72),(56,66),(54.6,62)])
    S={v:c for v,c in S.items() if v[0]>=round(edge(v[1]))+2 or v[1]>66}
    hand={v for v,c in S.items() if v[1]>=74 and c[0]>c[2]+26 and c[0]>c[1]+20}
    S={v:c for v,c in S.items() if v[1]<75 or v in hand or v[1]<=75 and lum(c)<30}
    S={v:c for v,c in S.items() if not (hairy(c) and v[1]<74 and v[1]>66)}
    for x,y in list(hand):
        for i,j in N4:
            v=(x+i,y+j)
            if v not in S and v[1]>75: S[v]=H('150803')
    for y in range(40,58):
        for x,c in zip(range(56,64),('050506','14131a','1c1a22','28252c','302e33','28252c','1c1a22','050506')): S.setdefault((x,y),H(c))
    return S
def parts(): return dict(outer=outer(),lining=lining(),head=head(),hairback=hairback(),lock=lock(),throat=throat(),trunk=trunk(),skirt=skirt(),farfront=farfront(),arm=arm())
if __name__=='__main__':
    from row import row
    L=parts(); I=[]
    for n,S_ in L.items(): I.append(draw(S_)); print(n,len(S_),end='; ')
    print(row(I,(12,16,84,114),'b.png',5,5))
