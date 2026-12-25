# finish_b.py [face] [armour] [low]: the second glass hero: chosen parts put together, the right fist as a mirror of the left, the light on the ground
import sys,glob
from PIL import Image
from finish_a import part,rgb,O
def fist(im):
    p=im.load(); src={}
    for y in range(28,38):
        for x in range(11,21):
            c=p[x,y]
            if not c[3] or (y>=36 and x<15) or (y==37 and x<16) or (x>=19 and y>=35) or (y>=36 and x>=18) or (y==37): continue
            src[96-x,y-1]=c
    for y in range(26,36):
        for x in range(77,87):
            if (x,y) in ((77,34),(77,35)): continue
            p[x,y]=(0,0,0,0)
    for v,c in src.items(): p[v]=c
    for x,y,c in ((81,35,'080000'),(82,35,'050201'),(83,35,'030304'),(84,35,'0b0604'),(78,35,'170100'),(76,34,'080000'),(77,33,'030304')): p[x,y]=rgb(c)
def light(im,dy=-2):
    """The coloured light under his feet: the patch PixelLab drew for the first hero, orange on the side of the day, blue on the side of the night."""
    a=Image.open(glob.glob('drafts/epic6-glass-e-*-0.png')[0]).convert('RGBA').load(); b=Image.open(glob.glob('drafts/epic6-glass-e-*-2.png')[0]).convert('RGBA').load(); G={}
    ok=lambda c:c[3] and max(c[:3])-min(c[:3])>70 and max(c[:3])>100
    for y in range(110,122):
        for x in range(14,92):
            c=a[x,y] if ok(a[x,y]) else b[x,y] if ok(b[x,y]) else None
            if c: G[x,y]=c
    for y in range(110,122):
        X=[x for x,yy in G if yy==y]
        if X:
            for x in range(min(X),max(X)+1):
                if (x,y) not in G: k=min(X,key=lambda v:abs(v-x)); G[x,y]=G[k,y]
    M={}
    for (x,y),c in G.items():
        r,g,b_,_=c
        if r>g+60 and b_<r and g<90: q=rgb('e86a1c' if r>170 else 'b04a1a' if b_<60 else '8a3a2a')
        elif r>150 and g>90: q=rgb('fcc24a' if r>230 else 'e8982a')
        else: q=c
        M[x-3,y+3+dy]=q
    for _ in range(3):                      # no loose specks inside a patch
        N={}
        for (x,y),c in M.items():
            near=[M[x+i,y+j] for i,j in ((1,0),(-1,0),(0,1),(0,-1)) if (x+i,y+j) in M]; top=max(set(near),key=near.count)
            if near.count(c)<=1 and near.count(top)>=2: N[x,y]=top
        M.update(N)
    p=im.load()
    for (x,y),c in M.items():
        if 0<=x<96 and y<128 and not p[x,y][3]: p[x,y]=c
def oneplate(im):
    """The pane over his stomach is one: without the line down its middle the seams of the armour do not cross."""
    p=im.load(); n=0
    for y in range(44,56):
        c,l,r=p[46,y],p[45,y],p[47,y]; lum=lambda c:.3*c[0]+.59*c[1]+.11*c[2]
        if lum(c)<min(lum(l),lum(r))-12: p[46,y]=max((l,r),key=lum); n+=1
    return n
if __name__=='__main__':
    im=Image.open('base-b.png').convert('RGBA')
    for d,n in zip(sys.argv[1:],('epic-glass-b2-face','epic-glass-b2-armour','epic-glass-b2-low')): 
        if d!='-': part(im,d,n)
    fist(im); light(im)
    if len(sys.argv)>4: part(im,sys.argv[4],'epic-glass-b3-face')
    print('one plate',oneplate(im)); im.save('glass-b-final.png'); print(im.getbbox())
