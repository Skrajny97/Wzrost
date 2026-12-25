# join.py: the summer oak: PixelLab's first tree of round two with the low round stone and book of the third one, cleaned of stray dots
import sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art3']
from PIL import Image
from finish3 import inside
CL=(0,0,0,0); N4=((1,0),(-1,0),(0,1),(0,-1)); N8=[(a,b) for a in (-1,0,1) for b in (-1,0,1) if a or b]; lum=lambda c:.3*c[0]+.59*c[1]+.11*c[2]; sat=lambda c:max(c[:3])-min(c[:3]); HX=lambda c:'%02x%02x%02x'%c[:3]
H=lambda h:(*(int(h[i:i+2],16) for i in (0,2,4)),255)
poly=lambda P,w=140,h=140:{(x,y) for y in range(h) for x in range(w) if inside(P,x+.5,y+.5)}
STONE=[(50,87),(68,87),(70,88),(71,89.4),(72,91),(72,96),(74,96),(76,98.4),(76,104),(74.4,106),(70.4,108),(68,109),(50,109),(47,108),(44,106),(42,103),(42,98),(44,96),(46,96),(46,90),(47,89),(48.4,88)]
def summer():
    a=Image.open('c2-0.png').convert('RGBA'); p=a.load(); s=Image.open('c2-2.png').convert('RGBA').load()
    old=[v for v in poly([(50,84),(70,84),(74.4,88),(74.4,98),(70,101),(69,110),(50,110),(49,101),(46.6,97),(46.6,90)]) if v[0]<a.width and v[1]<a.height and p[v][3]]
    wood=lambda c:c[0]>c[2]+34 and c[0]-c[1]>26 and lum(c)<175
    for v in old:
        if v[1]>=88 or not wood(p[v]) or 51<=v[0]<=67: p[v]=CL
    for x in range(48,71):                       # behind the table the trunk goes on, in its shade
        for y in range(84,89):
            if not p[x,y][3]:
                c=p[x,83] if p[x,83][3] else p[x,82]; k={84:.72,85:.55,86:.4,87:.3,88:.3}[y]; p[x,y]=tuple(max(16,int(v*k)) for v in c[:3])+(255,)
    P=poly(STONE); R={}
    for x,y in P:
        c=s[x,y]
        if c[3]: R[x+1,y]=c
    for v,c in R.items(): p[v]=c
    return a,R
def clean(a):
    p=a.load(); n=0
    seen=set(); best=[]
    for y in range(a.height):
        for x in range(a.width):
            if p[x,y][3] and (x,y) not in seen:
                q=[(x,y)]; seen.add((x,y)); L=[]
                while q:
                    u=q.pop(); L.append(u)
                    for i,j in N8:
                        v=(u[0]+i,u[1]+j)
                        if 0<=v[0]<a.width and 0<=v[1]<a.height and p[v][3] and v not in seen: seen.add(v); q.append(v)
                best.append(L)
    best.sort(key=len); print('pieces',[len(L) for L in best])
    for L in best[:-1]:
        for v in L: p[v]=CL
    return a
def finish(a):
    """A dark line round every bright edge that still lies open, as on the houses, and no stray light dots."""
    W=Image.new('RGBA',(a.width+2,a.height+2),CL); W.paste(a,(1,1)); p=W.load(); w,h=W.size; I=lambda v:0<=v[0]<w and 0<=v[1]<h
    dots=[]
    for y in range(h):
        for x in range(w):
            c=p[x,y]
            if not c[3] or y>=86 and 43<=x<=79: continue
            n=[p[x+i,y+j] for i,j in N8 if I((x+i,y+j)) and p[x+i,y+j][3]]
            if min(c[:3])>120 and sat(c)<90 and n and sum(min(q[:3])>120 for q in n)<=1: dots.append((x,y,HX(c))); m=sorted(n,key=lum); p[x,y]=m[len(m)*2//3]
    print('light dots',dots)
    for x,y in [(x,y) for y in range(96,109) for x in range(43,79)]:          # crumbs of root and leaf in the stone
        c=p[x,y]
        if c[3] and (c[1]>c[0]+6 or c[0]>c[2]+40 and lum(c)<95 and lum(c)>30):
            n=[p[x+i,y+j] for i,j in N8 if I((x+i,y+j)) and p[x+i,y+j][3] and sat(p[x+i,y+j])<60 and lum(p[x+i,y+j])>50]
            if len(n)>=4: print('stone crumb',(x,y),HX(c)); p[x,y]=sorted(n,key=lum)[len(n)//2]
    dark={'amber':H('2a1206'),'blue':H('0a1430'),'olive':H('141c08'),'brick':H('1e0406'),'else':H('0c0606')}
    def edge(c):
        if c[2]>c[0]+10: return dark['blue']
        if c[1]>c[0]+4: return dark['olive']
        if c[0]>c[1]*2.1 and c[0]>c[2]*2: return dark['brick']
        if c[0]>c[2]+60: return dark['amber']
        return dark['else']
    new={}
    for y in range(h):
        for x in range(w):
            if p[x,y][3]: continue
            n=[p[x+i,y+j] for i,j in N4 if I((x+i,y+j)) and p[x+i,y+j][3] and lum(p[x+i,y+j])>34]
            if n: new[x,y]=edge(max(n,key=lum)) if y<74 else dark['else']
    print('open edges closed',len(new))
    for v,c in new.items(): p[v]=c
    for x,y in [(x,y) for y in range(84,101) for x in range(44,80)]:           # pinholes between stone and roots
        if not p[x,y][3] and sum(p[x+i,y+j][3]>0 for i,j in N4)>=3: p[x,y]=dark['else']
    return W.crop(W.getchannel('A').getbbox())
if __name__=='__main__':
    a,R=summer(); clean(a); a.save('summer-raw.png'); a=finish(a); a.save('summer.png'); print(a.size,a.getchannel('A').getbbox(),'colours',len(a.getcolors(9999)))
