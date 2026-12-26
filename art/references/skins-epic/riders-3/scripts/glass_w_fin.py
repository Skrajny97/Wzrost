# glass_w_fin.py <body.png> <gown draft> <face draft>: the glass queen's rider finished: body by /resize, blades and gown by PixelLab in the mask at this size, crown, shards and hair in the walk's own pixels, mask, cheek and lips by PixelLab
from headlib import *
import glass_w_head as GH, glass_w_low as GL, glass_w_hem as GM
DY=1                                                # the head sits one pixel lower than in the pattern: eye to seat as with all riders
def finish(low,face):
    im,_=GL.lay(hard(GH.BODY)); p=im.load(); q=hard(low).load(); m=Image.open('epic-gw-low-mask.png').load(); body=hard(GH.BODY).load(); W=set()
    for y in range(104):
        for x in range(96):
            if m[x,y]: p[x,y]=q[x,y]; W.add((x,y))
    A=GH.A_,GH.B_; GH.B_=(GH.B_[0],GH.B_[1]+DY); im,M=GH.head(im); GH.B_=A[1]; p=im.load(); h=hard(face).load(); M0=GH.hard('epic-gw-head-mask.png') if False else Image.open('epic-gw-head-mask.png').load(); eye=[]
    F={(x,y) for y in range(20,46) for x in range(34,58) if M0[x,y]}
    out={v for v in F if not h[v][3]}; edge=[v for v in out if any((v[0]+a,v[1]+b) not in F for a,b in N4)]; open_=set(edge); Q=list(edge)
    while Q:
        x,y=Q.pop()
        for a,b in N4:
            u=(x+a,y+b)
            if u in out and u not in open_: open_.add(u); Q.append(u)
    for v in F:
        x,y=v; c=h[v]
        if v in out and v not in open_: c=H('ffffff'); eye.append((x,y+DY))       # PixelLab cut the white glow of the eye out with the background
        p[x,y+DY]=c
    if eye: r=max(eye); l=min(eye); p[l]=H('ffe6c8') if len(eye)>2 else H('ffffff')
    print('eye',sorted(eye)); return im,W
def polish(im,W):
    p=im.load(); skin=lambda x,y:33<=y<=45 and 41<=x<=50 or 53<=y<=61 and 50<=x<=60
    for y in range(44,96):
        for x in range(28,67):
            c=p[x,y]
            if not c[3] or skin(x,y) or (x,y) in W: continue
            if abs(c[0]-c[2])<46 and c[0]>c[2] and 60<lum(c)<215 and c[2]>c[1]*.62: p[x,y]=H('b68656' if lum(c)>120 else '7a5230')
            if c[2]>c[0]+40 and lum(c)>90 and x>32: p[x,y]=H('0c1c55')
    GM.ruby(p,X=(52,68)); GM.skirt(p,W)
    for v in [(x,y) for x in range(51,56) for y in range(27,31)]:      # loose dark points under the crown
        if p[v][3] and lum(p[v])<10: p[v]=CL
    face_line(p,range(27,44),x0=41,top=60); fill_holes(p,'0d1220',most=30,box=(24,26,46,46)); fill_holes(p,'030d2c',most=40,box=(24,44,46,66)); specks(p); reins(p,59,57); return im
if __name__=='__main__':
    im,W=finish(sys.argv[2],sys.argv[3]); im=polish(im,W); im.save('z-gw.png'); sizes(im,(46,32)); print(grid(['z-gw.png',GH.BODY],(0,6,70,98),13,'v1.png',2))
