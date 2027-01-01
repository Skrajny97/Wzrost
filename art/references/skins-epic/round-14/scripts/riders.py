# riders.py: riders 1 and 3 for stage B: the two changes of colour (tint.py) and no chequered pixels on beads, bandage and rope:
# rider 1 wears the bandage of PixelLab's masked pass of the same rider; single pixels that stand alone against all their neighbours take the shade beside them
from riders_a import *
from tint import tint,box
from rim import rim
def calm(im,R,far=26,rounds=2,keep=()):
    """in the region R (a set of places): a bone pixel without a like neighbour takes the middle shade of its bone neighbours; rows of light and grey stay"""
    p=im.load(); bone=lambda c:c[3] and lum(c)>58 and redness(c)<26; n=0
    for _ in range(rounds):
        W_={}
        for x,y in R:
            c=p[x,y]
            if not bone(c) or (x,y) in keep: continue
            N=[p[x+a,y+b] for a,b in N4 if bone(p[x+a,y+b])]
            if len(N)>=2 and all(abs(lum(u)-lum(c))>far for u in N): W_[x,y]=sorted(N,key=lum)[len(N)//2]
        for v,c in W_.items(): p[v]=c; n+=1
        if not W_: break
    return n
rect=lambda a,b,c,d:{(x,y) for y in range(b,d+1) for x in range(a,c+1)}
def one():
    """the bandage of rider 1: the banded forearm PixelLab drew on rider 2, turned a quarter about the elbow (no pixel lost), the underside one shade darker"""
    im=rider_a(1); p=im.load(); q=rider_a(2).load(); bone=lambda c:c[3] and lum(c)>58 and redness(c)<26
    for X in range(42,50):
        for Y in range(54,59):
            c=q[31+(58-Y),57+(X-42)]
            if not bone(c): c=q[33,57+(X-42)]
            if Y==58: c=near(tuple(int(v*.8) for v in c[:3])+(255,),BONE)
            if bone(p[X,Y]) or p[X,Y][3]: p[X,Y]=c
    n=calm(im,rect(32,38,46,46)),calm(im,rect(28,59,48,72)); print('calmed 1',n)
    return rim(tint(im,box((24,36,47,62),(48,50,60,60)),box((0,66,46,104))),1)
def three():
    im=rider_a(3); n=calm(im,rect(41,56,51,63),20,3),calm(im,rect(30,56,41,67)),calm(im,rect(36,38,52,48)); print('calmed 3',n)
    return rim(tint(im,box((28,36,50,60),(56,50,66,61),(37,61,47,71)),box((0,66,36,104),(30,73,46,104))),3)
if __name__=='__main__':                          # riders.py [folder]
    import sys; out=sys.argv[1]+'/' if len(sys.argv)>1 else N+'finals/'; one().save(out+'smierc-on-jezdziec-1-gra.png',optimize=True); three().save(out+'smierc-on-jezdziec-2-gra.png',optimize=True)
