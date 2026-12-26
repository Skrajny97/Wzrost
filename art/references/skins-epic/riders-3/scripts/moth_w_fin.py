# moth_w_fin.py <body.png> [face.png]: the moth woman's rider finished: body by /resize, his finished wing in her brighter gold and with her whiter skull, hair and fur in the walk's own pixels, mask, cheek and lips by PixelLab
from headlib import *
import moth_w_head as MH
GOLD={'6f4a22':'8a5a24','ae7126':'d9922a','d19e45':'f4b53c','e5b956':'ffd56d','fff2bc':'fffbe8','f0dcae':'fffbe8','e8c574':'ffeaad','c7954c':'eead38','f8e1a9':'fff3cf'}
WING=[(0,49),(30,49),(33.6,50),(33.6,62),(33,69),(35,73.6),(39,76),(38,82),(34,90),(30,97),(0,97)]
def wing(p):
    z=hard('z-mm.png').load(); AMB=poly96([(30.4,52),(40,52),(40,97),(27.6,97),(29,80)]); done=set()
    for v in poly96(WING):
        c=z[v]
        if not c[3]: 
            if p[v][3] and v[0]<31: p[v]=CL                        # hers would show a pixel or two beside his
            continue
        fur=v[1]<52 and c[0]>c[2]+30 and lum(c)>60
        if fur: c=H('1c1230')
        k='%02x%02x%02x'%c[:3]
        if v[0]>30 and p[v][3] and p[v][2]>p[v][0]+10 and lum(p[v])>34 and v[1]<76: continue   # her hip plate and arm stand before it
        p[v]=H(GOLD[k]) if k in GOLD and v not in AMB else c; done.add(v)
    for y in range(44,52):                           # under the fur the dark root of the wing
        for x in range(22,34):
            if not p[x,y][3]: p[x,y]=H('1c1230')
    return done
def finish(face=None):
    im,M,Hr=MH.head(wing); p=im.load()
    if face:
        h=hard(face).load()
        for v in M: p[v]=h[v]
    return im
def polish(im):
    p=im.load()
    for y in range(46,95):
        for x in range(33,66):
            c=p[x,y]
            if not c[3]: continue
            L_=lum(c); warm=c[0]>c[2]+18 and c[0]>c[1]+8
            if warm and L_>58 and y>49 and not (x<40 and y>72): p[x,y]=H('ffeaad' if L_>205 else 'ffd56d' if L_>168 else 'f4b53c' if L_>132 else 'd9922a' if L_>92 else '8a5a24')
            elif c[0]>c[1]+14 and c[2]>c[1]+4 and L_>95: p[x,y]=H('a59be0' if L_>150 else '8f84cf')
    for y in range(74,95):
        for x in range(48,67):
            c=p[x,y]
            if c[3] and c[2]<c[0]+14 and lum(c)>12: l=lum(c); p[x,y]=H('3b3b46' if l>52 else '2e2e38' if l>40 else '1f1f27' if l>26 else '12121a')
    face_line(p,range(25,46),x0=41,top=60); fill_holes(p,'0d0a1e',most=40,box=(28,48,46,72)); specks(p); MH.antennae(p); reins(p,60,57); return im
if __name__=='__main__':
    im=polish(finish(sys.argv[2] if len(sys.argv)>2 else None)); im.save('z-mw.png'); sizes(im,(43,32)); print(grid(['z-mw.png',MH.BODY],(0,8,70,98),13,'v1.png',2))
