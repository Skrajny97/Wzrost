# shrink.py <folder>: PixelLab's two seated figures (seat-big-1, -2) made ready for its own /resize (orders rider6-epic13-death-male-75 and -2-76): on the colours of the walk, no stray points, the first one's fist as big as in the walk
import sys
from riders import *
def first():
    D=dic('seat-big-1.png')
    for v in [v for v in D if 48<=v[0]<=52 and 109<=v[1]<=113 and lum(D[v])>60]: D[v]=H('050102')     # a white speck in the fire
    F={v:c for v,c in D.items() if v[0]>=85 and 57<=v[1]<=77 and not p.bone(c)}                          # the fist
    for v in F: D.pop(v)
    for v in [v for v in D if 84<=v[0]<=86 and 60<=v[1]<=73 and lum(D[v])<20]: D.pop(v)
    f=scaled(F,.80,(85.5,67),(85.6,66.4)); return dye({**f,**D})
def second():
    D=dic('seat-big-2.png')
    for v in [v for v in D if (43<=v[0]<=47 and 108<=v[1]<=112 or 74<=v[0]<=76 and 91<=v[1]<=93) and lum(D[v])>60]: D[v]=H('050102')
    return dye(D,lambda v:v[0]>=88 and 56<v[1]<76)
if __name__=='__main__':
    for n,D in ((1,first()),(2,second())): pic(D).save(f'{sys.argv[1]}/big-{n}.png',optimize=True); print(n,pic(D).getbbox())
