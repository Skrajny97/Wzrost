# smallhead.py: the one head all riders wear: PixelLab's masked drawing rider7-epic14-death-1-head 1645478537, cut out as one piece (its eye at 43, 33)
from votes import *
def small_head():
    im=Image.open(D+'rider7-epic14-death-1-head-1645478537-0.png').convert('RGBA'); p=im.load(); out={}
    for y in range(20,44):
        for x in range(30,51):
            if not p[x,y][3]: continue
            # the hair over the brow and the skull with its dark rim; not the mane behind, the neck, the beads and the collar
            if y<=26 and x<33: continue
            if 27<=y<=35 and x<36: continue
            if y==36 and x<37: continue
            if y==37 and x<38: continue
            if y in (38,39) and x<38: continue
            if y==40 and x<39: continue
            if y==41 and x<40: continue
            if y>=42 and x<42: continue
            if y>=43 : continue
            out[x,y]=p[x,y]
    B=(3,3,4,255)
    out.pop((34,20),None); out[34,21]=B                    # the horn as high against the hair as on the first frame
    # the mouth: the jagged teeth of the first frame, made smaller with its head, three rows
    V=head(first(),(43,33))
    for y in range(37,40):
        for x in range(40,49):
            if (x,y) in V and (x,y) in out: out[x,y]=V[x,y]
    return out
def put_head(im,eye):
    """on im, its eye on `eye`; the face that was there goes first"""
    p=im.load(); H=small_head(); dx,dy=eye[0]-43,eye[1]-33; ex,ey=eye
    for y in range(ey-13,ey+10):
        for x in range(ex-7,ex+9):
            if (y>=ey+9 and x<ex-2) or (y>=ey+3 and x<ex-5) or not (0<=x<96): continue
            if y>=ey-6 or x>=ex-3: p[x,y]=CL
    for (x,y),c in H.items(): p[x+dx,y+dy]=c
    return im
