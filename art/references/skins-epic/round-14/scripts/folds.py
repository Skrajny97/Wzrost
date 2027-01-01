# folds.py: the folds over the hip of the third rider: those PixelLab drew on the first one, in place of the even dashes left from the pattern
from fist import *
bone=lambda c:c[3] and lum(c)>96 and redness(c)<26
def cloth(im,src,dx,dy,y0=62,y1=77,x1=41):
    p=im.load(); q=src.load(); miss=0; n=0
    for y in range(y0,y1+1):
        for x in range(20,x1+1):
            if (x>=36 and y<=69) : 
                if not bone(p[x,y]) or x+ (69-y)*0.0 > 41: continue
            if not bone(p[x,y]): continue
            if y<=66 and x>=33+(y-60): continue      # the bandage above the coat
            n+=1; c=q[x+dx,y+dy]
            if bone(c): p[x,y]=c
            else: miss+=1
    return n,miss
