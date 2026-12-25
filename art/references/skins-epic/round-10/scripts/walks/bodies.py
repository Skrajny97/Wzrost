# bodies.py: the start frames taken apart: the body without its cloak (PixelLab walks only the body) and the cloak as one drawing of its own, which then hangs behind the body in every frame
import sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art3','/tmp/claude-0/s/948221237035/scratchpad/skins/walk']
from PIL import Image
from finish3 import inside
CL=(0,0,0,0); N4=((1,0),(-1,0),(0,1),(0,-1)); N8=[(a,b) for a in (-1,0,1) for b in (-1,0,1) if a or b]
rgb=lambda h:(*(int(h[i:i+2],16) for i in (0,2,4)),255); HX=lambda c:'%02x%02x%02x'%c[:3]; lum=lambda c:.3*c[0]+.59*c[1]+.11*c[2]; sat=lambda c:max(c[:3])-min(c[:3])
W='/tmp/claude-0/s/948221237035/scratchpad/skins/walk/'
poly=lambda P:{(x,y) for y in range(128) for x in range(128) if inside(P,x+.5,y+.5)}
def parts(p):
    seen=set(); out=[]
    for y in range(128):
        for x in range(128):
            if p[x,y][3] and (x,y) not in seen:
                q=[(x,y)]; seen.add((x,y)); n=[]
                while q:
                    u=q.pop(); n.append(u)
                    for a,b in N8:
                        v=(u[0]+a,u[1]+b)
                        if 0<=v[0]<128 and 0<=v[1]<128 and p[v][3] and v not in seen: seen.add(v); q.append(v)
                out.append(n)
    return sorted(out,key=len,reverse=True)
def seal(im,col='050101'):
    """A dark line round every bright edge that lies open now, and no crumbs."""
    p=im.load()
    for n in parts(p)[1:]:
        for v in n: p[v]=CL
    new=[(x,y) for y in range(1,127) for x in range(1,127) if not p[x,y][3] and any(p[x+a,y+b][3] and lum(p[x+a,y+b])>24 for a,b in N4)]
    for v in new: p[v]=rgb(col)
    return im
BIRD=[(26,46.6),(46.4,46.6),(49,50),(52.2,52),(52.2,61),(52.2,66),(54.6,73),(54.6,84),(55,87.2),(66,87.2),(66,92),(60,95),(55,101),(51.4,106),(49.4,110),(46,120),(26,122)]
GLASS=[(18,36),(49.4,36),(49.4,46),(51,49),(51,58),(52.4,70),(52.4,82),(50,90),(46.2,98),(46.2,102.6),(56,108),(54,110),(49,111),(44,120),(18,120)]
def bird():
    im=Image.open(W+'start-bird.png').convert('RGBA'); p=im.load(); body=lambda c,x,y:y>92 and x>50 and sat(c)<14 and lum(c)>26 or HX(c) in ('ded08c','bca26b','a08250') and x>=55 and y>84
    cloak=Image.new('RGBA',im.size,CL); q=cloak.load()
    for v in poly(BIRD):
        if p[v][3] and not body(p[v],*v): q[v]=p[v]; p[v]=CL
    for v in ((55,82),(56,82),(55,80),(54,82),(54,80)): p[v]=CL
    TEAL=('0a2f33','092627','0f4a42','135548','123a38','1c644f','2e463a','1e3e27','020c06','030b0b','02120c')
    for y in range(50,110):                     # what is left of the lining beside the arm and of the second plume over the far leg
        for x in range(46,68):
            c=p[x,y]
            if c[3] and HX(c) in TEAL and (x<=(53 if 54<=y<=62 else 52) and y<74 or x<=55 and 72<=y<87 or y>=88 and x<=(64 if y<96 else 61) and not (y>104 and x>58)): p[x,y]=CL
    for _ in range(2):
        for y in range(50,112):
            for x in range(46,66):
                if p[x,y][3] and lum(p[x,y])<22 and sum(p[x+a,y+b][3]>0 and lum(p[x+a,y+b])>=22 for a,b in N8)==0: p[x,y]=CL
    for v in poly([(50,100),(54,100),(54,106),(50,106)]):
        if p[v][3] and sat(p[v])>14: p[v]=CL
    return seal(im),cloak
def glass():
    im=Image.open(W+'start-glass.png').convert('RGBA'); p=im.load(); body=lambda c,x,y:c[0]>c[1]+22 or HX(c) in ('4c433f','886b4f','715e4b')
    cloak=Image.new('RGBA',im.size,CL); q=cloak.load()
    for v in poly(GLASS):
        if p[v][3] and not (body(p[v],*v) and v[0]>44): q[v]=p[v]; p[v]=CL
    for y in range(36,112):                     # navy beside the sleeve
        for x in range(44,56):
            c=p[x,y]
            if c[3] and c[2]>c[0]+14 and c[1]>=c[0]-3: p[x,y]=CL
    for _ in range(2):
        for y in range(36,112):
            for x in range(44,56):
                if p[x,y][3] and lum(p[x,y])<22 and sum(p[x+a,y+b][3]>0 and lum(p[x+a,y+b])>=22 for a,b in N8)==0: p[x,y]=CL
    # the near leg stands under the body like the mannequin's, five pixels further back, and the far boot behind it
    L={v:p[v] for v in poly([(61,109),(66,109),(66,100),(74,97.4),(74,112),(82,117),(82,124),(61,124)]) if p[v][3] and HX(p[v]) not in ('4c433f','886b4f','715e4b')}
    for v in L: p[v]=CL
    for (x,y),c in sorted(L.items(),key=lambda t:lum(t[1])):
        u=(x-min(5,round(5*(y-98)/9)),y)
        if u[1]>=109 or not p[u][3]: p[u]=c
    return seal(im,'0f0101'),cloak
if __name__=='__main__':
    for n,f in (('bird',bird),('glass',glass)): a,b=f(); a.save(f'body-{n}.png'); b.save(f'cloak-{n}-raw.png'); print(n,a.getbbox(),b.getbbox())
