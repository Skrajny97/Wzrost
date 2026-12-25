# fin.py: the riders finished. Only colours and edges: the skin in the walk's own shades, a black outline as on the walk, brownish specks out of the cloaks, short reins.
# No feature of a face is drawn here: every eye, nose, mouth and ray is PixelLab's
import sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/ride2']
from PIL import Image
from odd import odd,N8
CL=(0,0,0,0); K=(1,1,6,255); H=lambda h:tuple(int(h[i:i+2],16) for i in (0,2,4))+(255,); N4=((1,0),(-1,0),(0,1),(0,-1))
lum=lambda c:(3*c[0]+6*c[1]+c[2])/10
def gold(c): r,g,b=c[:3]; return (r-b>105 and b<82) or (g>.86*r and r>200 and r-b>40)
def skin(c): r,g,b=c[:3]; return r>g>b and r-b>=24 and not gold(c) and r-g>=12
RAMP=((190,'eab087'),(146,'cb8e71'),(118,'b27460'),(92,'97653f'),(60,'6d4939'))
R={
 'duch-gor-on-1':dict(f='dm-face-a1',n='dm',head=(31,21,50,53),reins=(59,56)),
 'duch-gor-on-2':dict(f='dm-face-b2',n='dm',head=(31,21,50,53),reins=(60,56)),
 'gniew-niebios-on-1':dict(f='gm-face-a2',n='gm',head=(23,13,50,42),lock=(25,34),reins=(61,55)),
 'gniew-niebios-on-2':dict(f='gm-face-b1',n='gm',head=(23,13,50,42),lock=(25,34),reins=(61,55)),
 'gniew-niebios-ona-1':dict(f='gf-face-a2',n='gf',head=(29,12,49,43),reins=(58,55)),
 'gniew-niebios-ona-2':dict(f='gf-face-b2',n='gf',head=(29,12,49,43),reins=(59,55)),
}
def edge(p,x,y): return any(not(0<=x+a<96 and 0<=y+b<104) or not p[x+a,y+b][3] for a,b in N4)
def fix(name,p):
    if name=='gniew-niebios-ona-2':               # her forehead without the grey curl: the pixels PixelLab drew for version 1
        q=finish('gniew-niebios-ona-1').load()
        for y in range(28,32):
            for x in range(43,50): p[x,y]=q[x,y]
    if name=='gniew-niebios-ona-1':               # the crown in the walk's own bright gold
        for y in range(12,28):
            for x in range(32,48):
                c=p[x,y]
                if c[3] and gold(c): h='%02x%02x%02x'%c[:3]; L=lum(c); p[x,y]=H('fffde8' if L>=245 else 'fff3b4' if L>=226 else 'fde77e' if L>=205 else 'fdd84a' if L>=140 else 'a0701c')
        for v in ((5,61),(1,71)): p[v]=K
    if name=='gniew-niebios-on-2': p[38,26]=H('a0701c'); p[39,26]=H('a0701c')
    if name.startswith('gniew-niebios-on-'):      # no brown in the gap between the cloak and the coat
        for y in range(60,74):
            for x in range(24,34):
                c=p[x,y]
                if c[3] and c[0]>c[2]+14 and not gold(c) and lum(c)>70: p[x,y]=H('4b4655')
    if name=='duch-gor-on-1': p[64,91]=K          # the toe's outline
    if name.startswith('gniew-niebios-ona'):      # her boot in its own browns
        for y in range(86,93):
            for x in range(54,66):
                c=p[x,y]
                if c[3] and lum(c)<30: p[x,y]=K
                elif c[3] and (c[0]-c[1]>24 or c[2]>c[0]+4 or lum(c)>104): p[x,y]=H('5c514c' if lum(c)>60 else '35302c')
    if name=='gniew-niebios-ona-2':
        for y in range(50,58):                    # her fist in the walk's shades, the clasp without pink
            for x in range(52,60):
                c=p[x,y]
                if c[3] and skin(c) and lum(c)>=60: p[x,y]=H(next(h for t,h in RAMP if lum(c)>=t))
        for y in range(44,54):
            for x in range(43,49):
                c=p[x,y]
                if c[3] and c[0]>150 and c[2]>150 and c[0]>c[1]+8: p[x,y]=H('a9abb4')
_P={}
def snap(im,n,far=9):
    """Shades that cannot be told apart become the walk's own colour (same lightness and same hue); every other stays as drawn."""
    if n not in _P:
        look={'dm':'skin-mountain-spirit-male','gm':'skin-wrath-of-heavens-male','gf':'skin-wrath-of-heavens-female'}[n]; from collections import Counter
        w=Image.open(f'/tmp/claude-0/s/948221237035/scratchpad/invwt/src/client/art/walkers/{look}.png').convert('RGBA'); C=Counter(c[:3] for c in w.get_flattened_data() if c[3]); _P[n]=[c for c,k in C.items() if k>=12]
    p=im.load(); hue=lambda c:(c[0]-c[2],c[1]-(c[0]+c[2])/2); d=lambda a,b: abs(lum(a)-lum(b))+.5*abs(hue(a)[0]-hue(b)[0])+.8*abs(hue(a)[1]-hue(b)[1]); M={}
    for y in range(im.height):
        for x in range(im.width):
            c=p[x,y]
            if not c[3]: continue
            if c not in M: q=min(_P[n],key=lambda t:d(t,c)); M[c]=q+(255,) if d(q,c)<=far else c
            p[x,y]=M[c]
    return im
def own_crown(name,f,band):
    """Number 3: the finished rider with the walk's own crown, as PixelLab drew it, in the walk's bright gold."""
    im=finish(name); p=im.load(); q=Image.open(f).convert('RGBA').load(); x0,x1,y1=band
    for y in range(6,y1):
        for x in range(x0,x1):
            c=q[x,y]; c=c[:3]+(255,) if c[3]>=128 else CL
            if c[3] and c[0]>c[2]+45:
                L=lum(c); c=H('fffde8' if L>=236 else 'fff3b4' if L>=218 else 'fde77e' if L>=192 else 'fdd84a' if L>=152 else 'f0b83a' if L>=128 and y<y1-1 else 'a0701c')
            elif c[3] and lum(c)<60 and edge(q,x,y): c=K
            p[x,y]=c
    return im
def finish(name):
    F=R[name]; im=Image.open(F['f']+'.png').convert('RGBA'); p=im.load(); x0,y0,x1,y1=F['head']; n=F['n']
    for y in range(104):
        for x in range(96): p[x,y]=p[x,y][:3]+(255,) if p[x,y][3]>=128 else CL
    for y in range(y0,y1):
        for x in range(x0,x1):
            c=p[x,y]
            if not c[3]: continue
            if skin(c) and lum(c)>=60: p[x,y]=H(next(h for t,h in RAMP if lum(c)>=t))
            elif lum(c)<92 and not gold(c) and edge(p,x,y): p[x,y]=K
    if n!='dm':                                   # brown specks between the clouds
        face={(x,y) for x in range(x0,x1) for y in range(y0,y1)}|{(x,y) for x in range(50,64) for y in range(48,60)}; q=im.copy(); t=q.load(); o=odd(q,face)
        for v,(a,b) in o.items():
            near=[p[v[0]+i,v[1]+j] for i,j in N8]
            if a[0]>a[2]+8 and not any(c[3] and gold(c) for c in near): p[v]=b
    if F.get('lock'):                             # the black line over his streaming lock, as on the walk
        a,b=F['lock']; S=[(x,y) for x in range(a,b) for y in range(27,34) if not p[x,y][3] and p[x,y+1][3] and lum(p[x,y+1])>70]
        for v in S: p[v]=K
    fix(name,p)
    x,y=F['reins']
    for i,(a,b) in enumerate(((0,0),(1,0),(2,1),(3,1),(4,2),(5,2),(-1,2),(0,3),(1,3),(2,4),(3,4),(4,5))):
        if not p[x+a,y+b][3]: p[x+a,y+b]=H(('6b4430','4a2d1f')[i%2])
    return im
if __name__=='__main__':
    for n in R: im=snap(finish(n),R[n]['n']); im.save(f'z-{n}.png'); print(n,im.getchannel('A').getbbox(),'colours',len(set(im.get_flattened_data())))
    for n,b,f,band in (('gniew-niebios-on-3','gniew-niebios-on-1','gm-crown-2.png',(30,53,27)),('gniew-niebios-ona-3','gniew-niebios-ona-1','gf-crown-1.png',(29,52,28))): im=snap(own_crown(b,f,band),R[b]['n']); im.save(f'z-{n}.png'); print(n,im.getchannel('A').getbbox())
