# fix5.py: the hunter's walk frame by frame, from f-hunter-<k>.png into g-hunter-<k>.png and hunter-sheet.png:
# one drawing of the folded wing (its lower end swings with the step like a cloak), one of the skull (on a smooth path with the arm), one of the head
import sys,math,collections
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art2','/tmp/claude-0/s/948221237035/scratchpad/skins/art3','/tmp/claude-0/s/948221237035/scratchpad/skins/walk']
from PIL import Image
from finish import hx, put
import walk_clean as wc, clean4 as c4
from fix4 import close, behind, thin, feet, common, lum
from skull5 import SK, bone
CL=(0,0,0,0); N4=((1,0),(-1,0),(0,1),(0,-1)); N8=[(a,b) for a in (-1,0,1) for b in (-1,0,1) if a or b]; R=range(1,9); name=lambda c:'%02x%02x%02x'%c[:3]
START=Image.open('start-hunter.png').convert('RGBA'); S=START.load()
def line(pts,y):
    for (y0,x0),(y1,x1) in zip(pts,pts[1:]):
        if y0<=y<=y1: return x0+(x1-x0)*(y-y0)/(y1-y0)
    return pts[0][1] if y<pts[0][0] else pts[-1][1]
EDGE=[(16,50.9),(21,48),(22,46.5),(34,46.5),(36,43),(46,42.2),(52,41),(70,41),(80,41.9),(88,43.4),(95,44.9),(100,45.9),(108,47.4)]     # the right side of the near wing on the start frame
WING=[(x,y,S[x,y]) for y in range(16,108) for x in range(24,52) if S[x,y][3] and x+.5<=line(EDGE,y) and not (y>=99 and x<43 and x>36) and not (y>=104 and x<42)]
import start5
BACK=start5.hunter(False).load()     # the start frame without the skull: the tops of both wings
DY=[1,0,-1,0,2,0,-1,-1]; SWAY=[0,2,5,3,0,2,5,3]; SKULL=[(-1,1),(0,0),(2,-1),(5,-1),(7,1),(7,0),(5,-1),(2,-1)]; DRAWN=[(-1,1),(0,0),(1,-1),(6,-1),(7,1),(7,0),(6,-1),(0,-1)]
pale=lambda c:c[3] and lum(c)>84 and not (c[0]-c[2]>70 and c[0]>170)          # bone, skin or grey light, not an ember
def sway(k,Y): return round(SWAY[k-1]*max(0,(Y-38)/68)**1.35)
def hunter(k,im,F):
    p=im.load(); dy=DY[k-1]
    # crumbs of bone where there is none: behind the thighs, at the heels
    if k==7:
        for y in range(90,102):
            for x in range(47,57):
                if p[x,y][3] and not (x>=55 and y>=98 and p[x,y][0]<40 and y>99): p[x,y]=CL
    for x0,y0,x1,y1 in {1:[(54,96,59,103)],5:[(54,96,58,102)]}.get(k,[]):
        for y in range(y0,y1):
            for x in range(x0,x1):
                if p[x,y][3] and (pale(p[x,y]) or x>=x0+1): p[x,y]=CL
    for _ in range(3):
        for y in range(74,124):
            for x in range(20,92):
                c=p[x,y]
                if pale(c) and not (x<48 and y<110 and k not in (1,5)): p[x,y]=common(p,x,y,lambda q:not pale(q) and lum(q)>12) or hx('1b1816' if y<98 else '2e0a0c')
    # the drawn wing goes, the one of the start frame comes, a little nearer to the body when the legs pass
    for y in range(16+dy-2,108+dy):
        Y=y-dy; b=line(EDGE,Y)
        for x in range(20,int(b+1.6)):
            c=p[x,y]
            if not c[3]: continue
            if Y<95 or (k not in (1,5) and (Y<103 or pale(c) or c[0]>120)): p[x,y]=CL
            elif pale(c): p[x,y]=hx('2e0a0c')
    last={}
    for x,y,c in WING:
        X=x+sway(k,y); p[X,y+dy]=c; last[y+dy]=max(last.get(y+dy,0),X)
    for y,x in last.items():          # the dark inner side of the wings reaches to the body
        if 34<=y-dy<=88:
            j=x+1
            while j<62 and (not p[j,y][3]): p[j,y]=hx('22080b'); j+=1
    # the skull: the drawn one goes, the accepted drawing comes on its smooth path
    ox,oy=DRAWN[k-1]; old={(x+ox,y+oy) for x,y in SK}; grey=lambda c:max(c[:3])-min(c[:3])<34 and 26<max(c[:3])<130
    zone={(x,y) for y in range(19+oy,54+oy) for x in range(45+ox,66+ox)}
    gone={(x,y) for x,y in zone if p[x,y][3] and (bone(p[x,y]) or (x,y) in old and (grey(p[x,y]) or lum(p[x,y])<22 or c_eye(p[x,y])) or grey(p[x,y]) and y<36+oy)}
    head=c4_head(k); gone-=head
    for x,y in gone: p[x,y]=(1,2,3,255)
    for x,y in sorted(gone):          # what lies behind: wing on the left, scales on the right
        left=x<54+ox; q=None
        for d in range(1,14):
            X=x-d if left else x+d
            if (X,y) not in gone and p[X,y][3] and p[X,y][:3]!=(1,2,3): q=p[X,y]; break
        p[x,y]=q if q and lum(q)<74 and not c_eye(q) else hx('22080b' if y>30+oy else '060201')
    # the tops of the wings behind him, the same in every frame
    for y in range(15,34):
        for x in range(47,64):
            if (x,y+dy) in head or x+.5<=line(EDGE,y): continue
            c=BACK[x,y]
            if x>=61 and y>22: continue
            p[x,y+dy]=c
    if k not in (1,5):                # the outline that the old claw left
        for y in range(99+dy,110+dy):
            for x in range(36,48):
                if p[x,y][3] and lum(p[x,y])<16 and not any(p[x+a,y+b][3] and lum(p[x+a,y+b])>=16 for a,b in N8): p[x,y]=CL
    nx,ny=SKULL[k-1]
    for (x,y),c in SK.items(): p[x+nx,y+ny]=c
    # the fists that were lost
    if k in (1,8):
        a=F[2].load(); dx,dd=(-7,1) if k==1 else (3,0)
        for y in range(70,82):
            for x in range(51,61):
                c=a[x,y]
                if c[3] and (y>72 or 52<=x<=58): p[x+dx,y+dd]=c
def embers(k,im):
    """The breastplate and the front plate of the skirt from the start frame wherever they show: the ember always runs along the same edges."""
    p=im.load(); dy=DY[k-1]; nx,ny=SKULL[k-1]; cover={(x+nx,y+ny) for x,y in SK}; before=im.copy().load()
    red=lambda c:c[3] and (c[0]>c[1]*1.6 and c[0]>c[2]*1.6 or lum(c)<20)
    x0,y1={1:(63,62),2:(63,62),3:(66,62),8:(65,62),4:(72,62),5:(73,54),6:(73,56),7:(73,60)}[k]
    for y in range(40,y1+1):
        for x in range(x0,77):
            c=S[x,y]; q=before[x,y+dy]
            if (x,y+dy) in cover or (x,y+dy) in c4_head(k) or not c[3] or not red(q): continue
            p[x,y+dy]=c
    if True:
        for y in range(71,89):
            for x in range(69,78):
                c=S[x,y]; q=before[x,y+dy]
                if c[3] and q[3] and red(q) and red(c) and lum(c)>14: p[x,y+dy]=c
def teeth(k,p):
    for y in range(60,74):
        for x in range(50,82):
            c='%02x%02x%02x'%p[x,y+DY[k-1]][:3]
            if c in TOOTH: p[x,y+DY[k-1]]=hx(TOOTH[c])
TOOTH={'eab087':'ccba97','cb8e71':'b3a082','b27460':'997f64','97653f':'7b6550'}
def rim(im,box):
    """The black line where the edge has lost it."""
    p=im.load(); x0,y0,x1,y1=box; add=[(x,y) for y in range(y0,y1+1) for x in range(x0,x1+1) if not p[x,y][3] and any(p[x+a,y+b][3] and lum(p[x+a,y+b])>30 for a,b in N4)]
    for q in add: p[q]=hx('060201')
def ground(im,x0,y0=113):
    """The foot that carries him stands on the ground: the boot is one pixel longer."""
    p=im.load()
    for x in range(x0,96):
        for y in range(123,y0,-1): p[x,y]=p[x,y-1]
def c_eye(c): return c[0]>150 and c[0]-c[2]>110
def c4_head(k): return {(x+D[k-1][0],y+D[k-1][1]) for x,y,_ in PTS}
if __name__=='__main__':
    D=eval(open('place-hunter.txt').read()); s,PTS=c4.head('hunter'); F={k:Image.open(f'f-hunter-{k}.png').convert('RGBA') for k in R}; O=[]
    for k in R:
        im=F[k].copy(); hunter(k,im,F); embers(k,im); teeth(k,im.load()); close(im); feet(im.load(),110); rim(im,(48,90,60,106)) if k in (1,5) else thin(im,(28,99,41,109)); ground(im,{5:64,6:64,8:34}[k]) if k in (5,6,8) else None; thin(im,(34,98,48,109)) if k in (3,7) else None; behind(im,PTS,D[k-1],(17,34,62)); c4.lay('hunter',im,PTS,D[k-1]); O.append(im)
    print('crumbs',wc.specks(O,5),'colours',wc.sheet(O,'hunter-sheet.png'))
    for k,im in zip(R,O): im.save(f'g-hunter-{k}.png')
