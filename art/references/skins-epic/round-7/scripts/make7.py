# make7.py: the finished portraits of round seven put together from their chosen parts
import glob,sys
from inputs7 import *
rgb=lambda h:(*(int(h[i:i+2],16) for i in (0,2,4)),255)
lum=lambda c:.3*c[0]+.59*c[1]+.11*c[2]
draft=lambda order,seed:glob.glob(f'drafts/{order}-2026*-{seed}-0.png')[0]
def part(im,file,mask):
    m=Image.open(O+mask+'-mask.png').load(); d=Image.open(file).convert('RGBA').load(); p=im.load()
    for y in range(128):
        for x in range(96):
            if m[x,y]: p[x,y]=d[x,y]
def specks(im,box=(0,0,96,128)):
    """Lone light pixels at the outline and pieces smaller than four pixels go."""
    p=im.load(); n=0
    for y in range(box[1],box[3]):
        for x in range(box[0],box[2]):
            c=p[x,y]
            if not c[3]: continue
            near=[p[x+i,y+j] for i in (-1,0,1) for j in (-1,0,1) if (i or j) and 0<=x+i<96 and 0<=y+j<128]
            if sum(1 for q in near if q[3])<=1: p[x,y]=(0,0,0,0); n+=1
    return n
def autumn(head='53072204',leaves='908334944'):
    im=Image.open('autumn-base.png').convert('RGBA'); part(im,draft('epic7-autumn-leaves',leaves),'epic-autumn7-leaves')
    if head: part(im,draft('epic7-autumn-head',head),'epic-autumn7-head')
    print('specks',specks(im)); return im
def sap(im):
    """Golden sap in the grain of the bow, and a string of light: the same gold as in his armour."""
    p=im.load(); hx=lambda c:'%02x%02x%02x'%c[:3]; string={'7c6251','875645'}; n=0
    line=lambda y:24+(y-19)*.058
    S={(x,y) for y in range(17,110) for x in range(23,31) if p[x,y][3] and (hx(p[x,y]) in string or (hx(p[x,y])=='805c41' and abs(x-line(y))<1.6)) and abs(x-line(y))<2.2}
    for x,y in S: p[x,y]=rgb('ffe9a8' if y%9 in (0,1) else 'e8b85a'); n+=1
    wood={(x,y) for y in range(8,119) for x in range(12,31) if (x,y) not in S and hx(p[x,y]) in ('805c41','614634','533c2b','4a3527') and p[x,y][3] and not (53<=y<=64) and not (x>=24 and 40<=y<=62)}
    for x,y in wood:
        left=(x-1,y) not in wood
        if hx(p[x,y])=='805c41' or (left and hx(p[x,y])=='614634'): p[x,y]=rgb('f0b64a' if (y//4)%3 else 'ffd97a'); n+=1
        elif hx(p[x,y]) in ('614634','533c2b'): p[x,y]=rgb('8a5a2a'); n+=1
        else: p[x,y]=rgb('5c3a1c'); n+=1
    return n
def wyrm(head='677013931',dragon='1979106894'):
    im=Image.open('wyrm-base.png').convert('RGBA'); part(im,draft('epic7-wyrm-dragon',dragon),'epic-wyrm7-dragon'); part(im,draft('epic7-wyrm-head',head),'epic-wyrm7-head'); return im
def irises(im):
    """The two irises a little brighter, so that their green is seen at the game's size."""
    p=im.load(); n=[]
    for y in range(16,21):
        for x in range(44,56):
            c=p[x,y]
            if c[3] and c[1]>c[0]+25 and c[1]>c[2]+8 and lum(c)<70: p[x,y]=rgb('1f9a5a'); n.append((x,y))
    return n
def fist(im):
    """The clear fist on the belt and the golden buckle of the neighbouring version."""
    q=Image.open(sorted(glob.glob('drafts/epic7-archer-wyrm3-2026*.png'))[1]).convert('RGBA').load(); p=im.load()
    for y in range(56,67):
        for x in range(41,61):
            if q[x,y][3]: p[x,y]=q[x,y]
    return im
def outline(im,dark='1c0b04'):
    """The bell gets the same dark line round it as every figure of the game."""
    p=im.load(); m=Image.open(O+'epic-bell7-mask.png').load()
    specks(im)
    ring=[(x,y) for y in range(128) for x in range(96) if m[x,y] and p[x,y][3] and any(not (0<=x+i<96 and 0<=y+j<128) or not p[x+i,y+j][3] for i,j in ((1,0),(-1,0),(0,1),(0,-1)))]
    for v in ring: p[v]=rgb(dark)
    return len(ring)
def crumbs(im):
    """Pieces of the old bell of up to five pixels that hang on his outline turn dark, so that tidy() can take them away."""
    p=im.load(); m=Image.open(O+'epic-bell7-mask.png').load(); N=((1,0),(-1,0),(0,1),(0,-1)); seen=set(); n=0
    ok=lambda v:0<=v[0]<96 and 0<=v[1]<128 and p[v][3] and not m[v] and lum(p[v])>24
    for y in range(8,62):
        for x in range(16,82):
            if (x,y) in seen or not ok((x,y)): continue
            st=[(x,y)]; seen.add((x,y)); q=[]
            while st:
                v=st.pop(); q.append(v)
                for i,j in N:
                    w=(v[0]+i,v[1]+j)
                    if w not in seen and ok(w): seen.add(w); st.append(w)
            if len(q)<=5 and any(0<=a+i<96 and m[a+i,b+j] for a,b in q for i in range(-2,3) for j in range(-2,3)) and not any(44<=a<=55 for a,_ in q):
                for v in q: p[v]=rgb('0b0402'); n+=1
    return n
def tidy(im):
    """One even dark line round the man: what lies outside it, left from the cut, becomes the metal of the bell behind him."""
    p=im.load(); m=Image.open(O+'epic-bell7-mask.png').load(); N=((1,0),(-1,0),(0,1),(0,-1)); man=lambda v:0<=v[0]<96 and 0<=v[1]<128 and p[v][3] and not m[v]
    def solid(v):
        c=p[v]
        if c[2]>c[0]+5 and lum(c)>13: return True                      # blue cloth and steel
        olive=c[1]>=c[0]-4 and c[1]>c[2]+6 and lum(c)<110
        return lum(c)>30 and not olive
    st=[v for v in ((x,y) for y in range(8,102) for x in range(3,94)) if man(v) and not solid(v) and any(m[v[0]+i,v[1]+j] and p[v[0]+i,v[1]+j][3] for i,j in N)]; seen=set(st)
    while st:
        x,y=st.pop()
        for i,j in N:
            w=(x+i,y+j)
            if w not in seen and man(w) and not solid(w): seen.add(w); st.append(w)
    # dark lines inside the man stay: only what is reached within two steps of the bell is looked at
    near={v for v in seen if any(0<=v[0]+i<96 and 0<=v[1]+j<128 and m[v[0]+i,v[1]+j] for i in range(-2,3) for j in range(-2,3) if abs(i)+abs(j)<=2)}
    line={v for v in near if any(man((v[0]+i,v[1]+j)) and solid((v[0]+i,v[1]+j)) for i,j in N)}
    for v in line: p[v]=rgb('0b0402')
    rest=near-line; bellpix=lambda v:m[v] and p[v][3] and lum(p[v])>40
    while rest:
        done=[]
        for v in rest:
            q=[(v[0]+i,v[1]+j) for i,j in ((-1,0),(1,0),(0,-1),(0,1)) if bellpix((v[0]+i,v[1]+j))]
            if q: done.append((v,p[q[0]]))
        if not done: break
        for v,c in done: p[v]=c; m[v]=255
        rest-={v for v,_ in done}
    # and where a solid part of him touches the bell without a line, the bell gives one pixel for it
    gap=[(x,y) for y in range(8,102) for x in range(3,94) if m[x,y] and p[x,y][3] and any(man((x+i,y+j)) and solid((x+i,y+j)) for i,j in N)]
    for v in gap: p[v]=rgb('0b0402')
    return len(line),len(gap)
def glow(im):
    """Bright golden light out of the open mouth of the bell: brightest in the middle, deep amber at the edges."""
    p=im.load(); m=Image.open(O+'epic-bell7-mask.png').load(); n=0; R=[(12,'ffe27a','ffd24a'),(20,'ffcf48','fcb42e'),(28,'fbb02c','ee9a20'),(35,'e8921e','d47c16'),(41,'c06a12','a8560e'),(60,'8c440c','743608')]
    for y in range(84,101):
        for x in range(4,93):
            if not (m[x,y] and p[x,y][3]): continue
            e=((x+.5-48.6)/42.6)**2+((y+.5-91.6)/7.6)**2
            if e>1 or lum(p[x,y])<14: continue
            d=abs(x+.5-48.6); hi,lo=next((a,b) for t,a,b in R if d<t); p[x,y]=rgb(lo if (y<88 and e>.55) else hi); n+=1
    return n
def organ(head='1143855693',low='223807581'):
    im=Image.open('organ-base.png').convert('RGBA'); part(im,draft('epic7-organ-low',low),'epic-organ7-low'); part(im,draft('epic7-organ-head',head),'epic-organ7-head'); return im
def bell(b='843138194'):
    return Image.open(draft('epic7-bell',b)).convert('RGBA')
if __name__=='__main__':
    from PIL import ImageOps
    im=autumn(); sap(im); im.save('fin-autumn.png')
    im=wyrm(); irises(im); im=ImageOps.mirror(fist(im)); specks(im); im.save('fin-wyrm.png')
    im=bell('843138194'); outline(im); crumbs(im); tidy(im); glow(im); specks(im); part(im,draft('epic7-bell-head','359917190'),'epic-bell7-head'); im.save('fin-bell.png')
    im=organ(); specks(im); im.save('fin-organ.png')
