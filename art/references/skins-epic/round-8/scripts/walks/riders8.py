# riders8.py: the moth woman's two riders on the large box (96 x 104, saddle at 42, 67): the colours of her walk, the burning eye and the lips of the walk's head, one clear skull in its ring, no pale noise on the armour
import subprocess,sys,math
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art2','/tmp/claude-0/s/948221237035/scratchpad/skins/art3','/tmp/claude-0/s/948221237035/scratchpad/skins/walk']
from PIL import Image
from finish import hx, put
from finish3 import inside, tidy
import walk_clean as wc, emblem4 as em
CL=(0,0,0,0); N4=((1,0),(-1,0),(0,1),(0,-1)); N8=[(a,b) for a in (-1,0,1) for b in (-1,0,1) if a or b]
nm=lambda c:'%02x%02x%02x'%c[:3]; lum=lambda c:.3*c[0]+.59*c[1]+.11*c[2]
SKIN={'efbd9c':'fdcca7','cc9580':'df9173','8c5f57':'9f5a45','8d5057':'9f5a45','a97d73':'cc7c61','8d2b2f':'b23c40','8f293c':'b23c40','bd7766':'cc7c61','995e4c':'9f5a45'}
VIOLET={'33263a':'3a2f5c','3c314e':'443c63','211726':'231932','161120':'191228','140c17':'110a1b','2f1a47':'322652','3e2c69':'4a3c75','342259':'3a2f5c','744fa7':'5e478f','68539a':'5e478f','23154a':'251d3d','1b1239':'1b1331','957dd0':'65528c','877bb8':'65528c','3d2f43':'2d2343'}
def ring(p,cx,cy,deg,A,B,rows,below):
    """The golden ring with her skull, drawn clearly at this size and leaning with the wing."""
    c,s=math.cos(math.radians(deg)),math.sin(math.radians(deg)); ins=set(); near=set()
    for y in range(int(cy-B-5),int(cy+B+6)):
        for x in range(int(cx-B-5),int(cx+B+6)):
            dx,dy=x+.5-cx,y+.5-cy; u,v=dx*c+dy*s,-dx*s+dy*c; r=math.hypot(u/A,v/B)
            if r<=1: ins.add((x,y))
            elif math.hypot(u/(A+1.8),v/(B+1.8))<=1: near.add((x,y))
    for v in near:
        q=p[v]
        if q[3] and q[0]>q[2]+6 and q[0]>70: p[v]=hx('2d2343')
    for x,y in ins:
        if not p[x,y][3]: continue
        rim=any((x+a,y+b) not in ins for a,b in N4); t=(y+.5-cy)/B
        p[x,y]=hx('efc975' if t<-.42 else 'd3af6b' if t<.42 else 'b08a48') if rim else hx('3a2f5c' if (x*3+y)%5 else '342a52')
    w,h=len(rows[0]),len(rows); ox,oy=round(cx-w/2),round(cy-h/2)
    for j,row in enumerate(rows):
        for i,ch in enumerate(row):
            if ch!='.' and p[ox+i,oy+j][3]: p[ox+i,oy+j]=hx('2a1226' if ch=='#' else 'fff3b0' if j<1 else 'fde987' if j<h-2 else 'e9c35b')
def rider(n):
    im=Image.open(f'baked8/skin-epic-shadow-female-{n}.png').convert('RGBA'); p=im.load()
    for y in range(104):
        for x in range(96):
            c=p[x,y]
            if not c[3]: continue
            m=nm(c)
            if m in SKIN and 30<=y<=42 and x>=44: p[x,y]=hx(SKIN[m]); continue
            if m in VIOLET: p[x,y]=hx(VIOLET[m]); continue
            if y>44 and lum(c)>120 and abs(c[0]-c[2])<50 and c[2]>=c[0]-14 and x>36: p[x,y]=hx('5e478f' if (x+y)%2 else '4a3c75')     # pale noise on the armour
    if n==1:
        put(p,{31:(47,'1d0f07 ffc83c fffbe0 1d0f07'),32:(47,'1d0f07 ffb02e 8a4a10 3f2e1b')}); p[49,37]=hx('cc5a5c')
        ring(p,29.5,84.5,0,4.6,7.4,em_small,0)
    else:
        put(p,{32:(50,'1d0f07 ffc83c fffbe0'),33:(50,'1d0f07 ffb02e 8a4a10')}); p[52,38]=hx('cc5a5c')
        for x,y in ((32,35),(33,35),(31,35),(34,35)):
            if lum(p[x,y])>120: p[x,y]=hx('5e478f')
        ring(p,23.5,77.0,24,5.4,7.8,em_mid,1)
        for y in range(74,93):                  # the boot without its golden sparks
            for x in range(54,70):
                c=p[x,y]
                if c[3] and c[0]>c[2]+30 and lum(c)>50: p[x,y]=hx('2b2a27')
    for y in range(50,70):                      # the reins end just before her hands
        for x in range(66,82):
            if p[x,y][3]: p[x,y]=CL
    print(n,'crumbs',tidy(im,3),im.getbbox()); return im
def second(a,b):
    """The second rider: the clean body of the first under her own head, blowing hair and patterned wings."""
    A,B=a.load(),b.load(); im=Image.new('RGBA',a.size,CL); p=im.load()
    body=[(39.4,45),(54,45),(56,51),(67,51),(67,64),(54,61),(63,66),(63,80),(67,94),(52,94),(52,76),(50.6,72),(38,71),(38,61),(39.4,55)]
    for y in range(104):                        # her wings, two pixels back, behind everything
        for x in range(96):
            X=x+2
            if X<96 and B[X,y][3] and y>=46 and (X<42 or (y>=68 and X<51)) and not (X>=39 and 46<=y<=69 and B[X,y][2]>B[X,y][0]+12 and X>40): p[x,y]=B[X,y]
    for y in range(104):
        for x in range(96):
            if A[x,y][3] and inside(body,x+.5,y+.5): p[x,y]=A[x,y]
    for y in range(0,52):                       # her head, hair and fur, three pixels back
        for x in range(93):
            q=B[x+3,y]
            if not q[3]: continue
            X=x+3
            if y<46 or (X<44 and not (q[0]>q[2]+30 and q[0]<150 and y>49)): 
                if y>=46 and X>=38 and q[2]>q[0]+6: continue
                p[x,y]=q
    for v in ((29,35),(30,35),(29,36),(30,36)):
        if p[v][3] and lum(p[v])>120: p[v]=hx('5e478f')
    return im
em_small=['.LLL.','LLLLL','L#L#L','L#L#L','.LLL.','.L#L.']
em_mid=['..LLL.','.LLLLL','LLLLLL','L##L#L','L##L#L','.LLLL.','.L#L..']
if __name__=='__main__':
    a,b=rider(1),rider(2); a.save('rider-moth1.png'); c=second(a,b); print('second crumbs',tidy(c,3),c.getbbox()); c.save('rider-moth2.png')
