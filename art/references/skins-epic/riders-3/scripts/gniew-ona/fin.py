# fin.py: her rider finished: PixelLab's body and head, his cloak with bolt and cloud, hair tips from the walk's own strands; only edges, crumbs, metal shades and the short reins are set here
import sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/ride6']
from headlib import *
HIS=S+'jezdzcy3/gniew-niebios-on.png'
def finish(face,crown=None):
    im=hard('p-wf.png'); p=im.load(); h=hard(face).load(); cr=hard(crown or face).load(); m=Image.open('epic-wf-head-mask.png').load(); full=hard('full-wf-1.png')
    for y in range(104):
        for x in range(96):
            if m[x,y]: p[x,y]=(cr if y<28 else h)[x,y]
    for y in range(28,37):                        # no ear looks out of her hair, as on the walk
        for x in range(35,42):
            c=p[x,y]
            if c[3] and c[0]>c[2]+24: p[x,y]=H('8f92a4' if x%2 else 'c1c4d2')
    T=votes(full,(0,20,24,52))                    # the thin ends of the hair
    for y in range(20,52):
        for x in range(0,24):
            if (x,y) in T or x<20: p[x,y]=T.get((x,y),CL)
    q=hard(HIS).load(); C=poly96([(0,49),(31.6,49),(31.8,60),(31.6,76),(31,84),(33,93),(0,96)])      # his cloak, its bolt and the cloud
    for v in C:
        if q[v][3] and not (v[0]>=30 and lum(q[v])<8): p[v]=q[v]
        elif v[0]<30: p[v]=CL
    return im
def polish(im):
    p=im.load()
    for y in range(44,95):                        # silver stays silver, gold stays gold after the resize
        for x in range(32,66):
            c=p[x,y]
            if not c[3]: continue
            if lum(c)>150 and c[2]>c[0]+10: p[x,y]=H('ced1db' if lum(c)>185 else 'b4b7c4')
            elif 42<=x<=52 and 44<=y<=55 and c[0]>c[2]+30 and c[2]<c[0]*.52 and lum(c)>62: p[x,y]=H('fbd98a' if lum(c)>200 else 'f0b83a' if lum(c)>150 else 'd9992e' if lum(c)>105 else '9a6420')
            elif y>75 and x<48 and c[0]>c[2]+30 and lum(c)>50: p[x,y]=H('ecb74c' if lum(c)>150 else 'c98f30' if lum(c)>95 else '86561c')
    face_line(p,range(28,41),top=118); specks(p); reins(p,61,57); return im
if __name__=='__main__':
    im=polish(finish(*(sys.argv[1:3] or ['epic-wf-head.png']))); im.save('z-wf.png'); sizes(im,(45,32)); print(grid(['z-wf.png','p-wf.png'],(0,8,70,98),13,'v1.png',2))
