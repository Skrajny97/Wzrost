# head.py <folder>: the head once more, as a hint for a masked drawing: the demon's skull of the portrait in strict profile (one point, a slanted brow, one eye, the red mark before it, two rows of teeth), the neck, the big beads, the hair over the brow
import os,sys; sys.path[:0]=[os.path.join(os.path.dirname(os.path.abspath(__file__)),d) for d in ('..','.')]
from lib import *
B3=dic('b-3.png'); A2=dic('a-2.png')
PAL=dict(W='f0ebe5',L='e5e2db',w='dad7cf',v='d2ccbf',g='c2beb1',h='afaa9f',G='999589',M='807c71',d='67615c',D='4f4d46',K='030304',n='121215',r='581a1a',R='872525',E='c8282e',F='ff6a50',k='290a0a')
MASK=("..K..............",
      ".KWK.............",
      ".KWwK............",
      "..KLwKKKKKKKK....",
      "..KgWwwWWRWWLKK..",
      "...KgwLWWRRWWWLK.",
      "...KGgwLWWRRWWWK.",
      "...KMGgwwLLRRWWWK",
      "...KMGKKgwwLRWWWK",
      "....KdKnKKKwRRwgK",
      "....KMKnkEFKKRgK.",
      "....KGgKKrrKKwK..",
      "....KGwgKKKKwwK..",
      "....KGwWLwggwKnK.",
      ".....KGgwLLwwgKnK",
      ".....KdMggwwwwLLK",
      "......KnKLKLKLKLK",
      "......KnKLKLKLKK.",
      "......KdKKKKKKKK.",
      ".......KgKLKLKwK.",
      ".......KMgKgKgwK.",
      "........KMGggwK..",
      ".........KKKKK...")
def bead(C,cx,cy,r=2.05):
    for x in range(int(cx-4),int(cx+5)):
        for y in range(int(cy-4),int(cy+5)):
            u,v=x+.5-cx,y+.5-cy; q=math.hypot(u,v)
            if q<=r+.85: C[x,y]=K if q>r else H('f0ebe5') if u+v<-.9 else H('e5e2db') if u+v<.2 else H('c2beb1') if u+v<1.5 else H('8f8b81')
def skin(t): return ramp([(0,'5e3427'),(.16,'7c4b3f'),(.34,'96655b'),(.5,'b67a69'),(.68,'d0937d'),(.84,'dc9e84'),(1,'e2ae92')],t)
def build():
    C=dict(B3)
    old=poly([(57,12),(80,12),(80,38),(77,42),(70,41),(64,40),(58,33),(57,20)])
    for v in old: C.pop(v,None)
    # hair: the crown over the mask, drawn on from the mane
    cap=cut(A2,[(60,8),(79,8),(79,17),(76,19),(71,19),(68,17),(66,20),(66,30),(61,34),(58,30)]); cap={v:c for v,c in cap.items() if lum(c)<70}
    for v in poly([(57,18),(64,17),(66,24),(66,34),(62,38),(57,36)]): C[v]=H('050506')
    C.update(move(cap,-6,4))
    for v in poly([(61,15),(70,14.6),(74,17),(75,19.6),(62,19.6)]): C.setdefault(v,H('121215'))
    # neck
    for x,y in poly([(62.6,31),(70,35),(72.6,39),(75.6,43),(70,44),(63,41),(61,36)]): C[x,y]=skin(.30+(x-61)*.030-(1 if y<37 else 0)*.10)
    C.update(rows(59,15,MASK,PAL))
    for cx,cy in ((60.6,36.5),(63.6,40.3),(67.5,43.1),(71.8,45.2),(75.8,47.6)): bead(C,cx,cy)
    return C
if __name__=='__main__': pic(build()).save(sys.argv[1]+'/head.png')
