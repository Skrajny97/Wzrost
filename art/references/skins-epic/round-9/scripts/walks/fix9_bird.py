# fix9_bird.py: the bird man's walk frame by frame, from f-bird-<k>.png into g-bird-<k>.png and bird-sheet.png: crisp fists, clean golden rims, one drawing of the peacock eye turning with the plume,
# and the plume of the passing step in frame 7 (PixelLab drew it one frame late)
import math,sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art3','/tmp/claude-0/s/948221237035/scratchpad/skins/walk']
from PIL import Image
from finish3 import inside
import walk_clean as wc, clean9 as c9
CL=(0,0,0,0); N4=((1,0),(-1,0),(0,1),(0,-1)); N8=[(a,b) for a in (-1,0,1) for b in (-1,0,1) if a or b]
rgb=lambda h:(*(int(h[i:i+2],16) for i in (0,2,4)),255); HX=lambda c:'%02x%02x%02x'%c[:3]; lum=lambda c:.3*c[0]+.59*c[1]+.11*c[2]; sat=lambda c:max(c[:3])-min(c[:3])
D=eval(open('place-bird.txt').read()); poly=lambda P:{(x,y) for y in range(128) for x in range(128) if inside(P,x+.5,y+.5)}
SKIN={'O':'050101','H':'eab087','M':'cb8e71','N':'97653f','D':'6d4939'}; FARS={'O':'050101','H':'c08a69','M':'a5704f','N':'7a5038','D':'543627'}
HANG=['...OOOO..','.OOHMMOO.','OMHHHHMMO','OHHHHHNMO','NHHHHHNMO','NHHHHHNMO','ONHNHNHNO','ONHNHNHNO','.ODDDDDO.']
SWING=['..OOOO...','.OHHHMOO.','OHHHHHMMO','OHHHHNNNO','OMHHHHMMO','OMHHHNNNO','ONMHHMMO.','.ONNNNO..','..OOOO...']
#        near hand: centre and drawing          far hand
NEAR={1:(47,77,HANG),2:(54,76,HANG),3:(60,76,HANG),4:(73,74,SWING),5:(86,70,SWING),6:(80,72,SWING),7:(71,75,SWING),8:(58,76,HANG)}
FAR={1:(87,70,SWING),2:(81,72,SWING),8:(76,74,SWING)}
skinny=lambda c:c[3] and c[0]>c[2]+26 and c[0]>c[1]+16 and lum(c)>44
def hand(p,x,y,rows,pal,r=6):
    old=[(a,b) for a in range(x-r,x+r+1) for b in range(y-r,y+r+1) if p[a,b][3] and skinny(p[a,b]) and (a-x)**2+(b-y)**2<=(r+.6)**2]
    for v in old: p[v]=(1,2,3,255)
    for j,row in enumerate(rows):
        for i,ch in enumerate(row):
            if ch!='.': p[x-4+i,y-4+j]=rgb(pal[ch])
    left=[v for v in old if p[v]==(1,2,3,255)]
    for _ in range(6):                          # what the smaller fist leaves free takes what lies round it
        for v in left:
            if p[v]!=(1,2,3,255): continue
            n=[p[v[0]+a,v[1]+b] for a,b in N8]; out=sum(not c[3] for c in n)
            if out>=2: p[v]=CL; continue
            n=[c for c in n if c[3] and c!=(1,2,3,255) and not skinny(c)]
            if n: p[v]=max(set(n),key=lambda c:(n.count(c),-lum(c)))
    for v in left:
        if p[v]==(1,2,3,255): p[v]=rgb('050101')
CLOAK={3:[(45,45),(53,46),(52.4,66),(51,84),(52,86),(58,90),(51,98),(45,104),(38,106),(33,113),(28,114),(21,112),(21,96),(32,74),(42,54)],
       4:[(47,45),(55.6,46),(55.4,62),(54,70),(48,84),(52,86),(55,92),(50,100),(40,104),(34,104),(28,110),(20,111),(15,108),(15,94),(30,76),(40,60)],
       7:[(46,46),(55,46),(55,58),(55.6,66),(50,84),(50,86),(58,87),(57,92),(50,100),(44,104),(34,104),(30,107),(24,111),(16,111),(16,92),(30,76)],
       8:[(43,46),(53,46),(52.6,58),(51.4,66),(50,84),(58,86),(58,88),(55,92),(53,98),(47,106),(45,108),(41,104),(38,112),(32,115),(24,113),(24,90),(33,76),(42,54)]}
def green(c): return c[3] and c[1]>=c[0]+8 and c[1]>=c[2]-6 and sat(c)>=24 or HX(c) in ('0a2f33','092627','020c06','030b0b','0b342a','0f4a42','123a38','135548')
def cloak(im,k):
    """The pixels of the cloak: plume, lining and the second plume behind the legs."""
    p=im.load(); body=lambda c:sat(c)<16 and 24<lum(c)<70
    return {v:p[v] for v in poly(CLOAK[k]) if p[v][3] and not body(p[v]) and not (c9.keep('bird',v[0]-D[k-1][0],v[1]-D[k-1][1]) and v[1]<47 and v[0]>48)}
def swap(im,k,src,j):
    """Frame k gets the cloak of frame j."""
    p=im.load(); old=cloak(im,k)
    for v in old: p[v]=CL
    seen=set(); parts=[]                        # crumbs of the old outline
    for y in range(128):
        for x in range(128):
            if p[x,y][3] and (x,y) not in seen:
                q=[(x,y)]; seen.add((x,y)); n=[]
                while q:
                    u=q.pop(); n.append(u)
                    for a,b in N8:
                        v=(u[0]+a,u[1]+b)
                        if 0<=v[0]<128 and 0<=v[1]<128 and p[v][3] and v not in seen: seen.add(v); q.append(v)
                parts.append(n)
    for n in sorted(parts,key=len)[:-1]:
        if len(n)<160 and min(y for _,y in n)>44:
            for v in n: p[v]=CL
    for y in range(86,118):
        for x in range(10,46):
            if p[x,y][3] and lum(p[x,y])<22 and x<(46 if y<100 else 44): p[x,y]=CL
    new=cloak(src,j)
    for v,c in new.items():
        if not p[v][3]: p[v]=c
    for y in range(46,92):                      # the lining closes the gap between the plume and the body
        L=[x for x in range(20,60) if (x,y) in new and p[x,y][3]]
        if not L: continue
        x=max(L)+1
        while x<64 and not p[x,y][3] and any(p[a,y][3] for a in range(x+1,min(x+12,70))): p[x,y]=rgb('0a2f33'); x+=1
    for y in range(48,86):                      # no black specks inside the lining
        for x in range(44,58):
            if p[x,y][3] and lum(p[x,y])<24 and sum(HX(p[x+a,y+b]) in ('0a2f33','092627') for a,b in N8)>=5: p[x,y]=rgb('0a2f33')
    return im
EYE=[(1.32,'c8c479'),(1.0,'726ebc'),(.74,'6869c9'),(.5,'2f287a')]
def eye(p):
    """One peacock eye, leaning with the plume."""
    core=[(x,y) for y in range(84,112) for x in range(8,48) if HX(p[x,y]) in ('2f287a','6869c9','726ebc','706ba4') and p[x,y][3]]; cx=sum(x for x,_ in core)/len(core)+.5; cy=sum(y for _,y in core)/len(core)+.5
    a=math.atan2(cx-47.5,cy-50); ca,sa=math.cos(a),math.sin(a); A,B=3.7,4.6
    for y in range(int(cy-9),int(cy+10)):
        for x in range(int(cx-9),int(cx+10)):
            c=p[x,y]
            if not c[3] or lum(c)<16: continue
            dx,dy=x+.5-cx,y+.5-cy; u=dx*ca-dy*sa; w=dx*sa+dy*ca; r=math.hypot(u/A,(w-(.25 if w>0 else 0))/B)
            t=next((h for q,h in reversed(EYE) if r<=q),None)
            if t: p[x,y]=rgb(t)
            elif r<1.9 and (HX(c) in ('706ba4','726ebc','c8b7a3','d0b67a','acae6a','a8c78f','c8c479','b6866d','dbab8c','8e7454','b08a48','bca26b') or c[2]>c[1]+4): p[x,y]=rgb('68ba65')
    return round(cx,1),round(cy,1),round(math.degrees(a))
SECOND={1:(28,84,41,97),2:(33,86,47,100),3:(38,86,55,104),4:(34,86,52,103),5:(28,84,41,98),6:(32,84,52,100),7:(38,86,55,104),8:(34,86,52,103)}
def rims(p,k,skip):
    """Golden rims without brown, feathers without grey, the lining without olive patches."""
    dx,dy=D[k-1]
    for y in range(34,126):
        for x in range(8,96):
            c=p[x,y]
            if not c[3] or (x,y) in skip: continue
            if y-dy<40 and x-dx>66: continue                      # the face
            l=lum(c); x0,y0,x1,y1=SECOND[k]
            if x0<=x<=x1 and y0<=y<=y1 and c[0]>c[2]+10 and c[0]>c[1]-8 and HX(c) not in ('c8c479','d0b67a') and not any(p[x+a,y+b][3] and lum(p[x+a,y+b])>110 and p[x+a,y+b][1]>p[x+a,y+b][0] for a,b in N8): p[x,y]=rgb('123a38' if l<70 else '1c644f'); continue
            if c[0]>c[2]+18 and c[0]>c[1]+2 and l>26 and HX(c) not in ('c8c479','d0b67a','ded08c'):
                p[x,y]=rgb('ded08c' if l>172 else 'd0b67a' if l>140 else 'bca26b' if l>104 else '8e7454' if l>72 else '51432a' if l>40 else '1f1c14')
            elif y>84 and x<58 and sat(c)<44 and 40<l<96 and c[1]>=c[0] and x<50+0*dx: p[x,y]=rgb('123a38' if l<70 else '1c644f')
            elif y-dy<50 and 40<l and HX(c) in ('70996c','7fab6a','a8c78f','acae6a','51603b'): p[x,y]=rgb({'70996c':'4f9456','7fab6a':'4f9456','a8c78f':'c8c479','acae6a':'c8c479','51603b':'24613d'}[HX(c)])
def tidy(im):
    """Loose pixels, spurs of one pixel and holes."""
    p=im.load(); n=wc.specks([im],6)
    for _ in range(2):
        for y in range(1,127):
            for x in range(1,127):
                if p[x,y][3] and y>40 and sum(p[x+a,y+b][3]>0 for a,b in N8)<=1: p[x,y]=CL; n+=1
                elif not p[x,y][3] and sum(p[x+a,y+b][3]>0 for a,b in N4)==4: p[x,y]=rgb('050101'); n+=1
    return n
JAW={'dbab8c':'eab087','b6866d':'cb8e71','976a4e':'97653f','d7936c':'cb8e71','c27853':'b27460','8d4f39':'97653f'}
def jaw(p,box):
    """The face in the very colours of the hands and of the portrait."""
    for y in range(box[1],box[3]):
        for x in range(box[0],box[2]):
            if p[x,y][3] and HX(p[x,y]) in JAW: p[x,y]=rgb(JAW[HX(p[x,y])])
def fix(k,F):
    im=F[k].copy(); 
    if k==7: im=swap(im,7,F[3],3)
    if k==8: im=swap(im,8,F[4],4)
    p=im.load()
    if k==5:
        for y in range(70,81):
            for x in range(44,52):
                if p[x,y][3] and p[x,y][0]>p[x,y][2]+8 and p[x,y][0]>40: p[x,y]=rgb('0a2f33')
    for x,y,rows in ([FAR[k]] if k in FAR else []): hand(p,x,y,rows,FARS)
    x,y,rows=NEAR[k]; hand(p,x,y,rows,SKIN); keep={(a,b) for a,b in ((x+i,y+j) for i in range(-6,7) for j in range(-6,7))}
    if k in FAR: x,y,_=FAR[k]; keep|={(x+i,y+j) for i in range(-6,7) for j in range(-6,7)}
    for v in {7:[(75,119),(76,119),(74,119),(76,118)],8:[(59,119),(60,119),(58,119)]}.get(k,[]):
        if p[v][3] and lum(p[v])>50: p[v]=CL
    rims(p,k,keep); jaw(p,(64+D[k-1][0],32+D[k-1][1],78+D[k-1][0],40+D[k-1][1])); e=eye(p); n=tidy(im); print(k,'eye',e,'tidied',n,im.getbbox()); return im
if __name__=='__main__':
    F={k:Image.open(f'f-bird-{k}.png').convert('RGBA') for k in range(1,9)}; G=[fix(k,F) for k in range(1,9)]
    for k,g in enumerate(G): g.save(f'g-bird-{k+1}.png')
    print('colours',wc.sheet(G,'bird-sheet.png'))
