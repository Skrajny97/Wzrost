# finish_a.py [face draft] [skirt draft]: the first glass hero: chosen parts put together, iron light on the frame of the window, a plain buckle, a clean patch of light
import sys,glob
from PIL import Image
O='/tmp/claude-0/s/948221237035/scratchpad/invwt/art/inputs/skins/'
rgb=lambda h:(*(int(h[i:i+2],16) for i in (0,2,4)),255)
def part(im,draft,name):
    m=Image.open(O+name+'-mask.png').load(); d=Image.open(draft).convert('RGBA').load(); p=im.load()
    for y in range(128):
        for x in range(96):
            if m[x,y]: p[x,y]=d[x,y]
def frame(im):
    p=im.load(); F={(x,y) for y in range(118) for x in range(96) if p[x,y][:3]==(14,14,13) and p[x,y][3]}; D={}
    cur=[v for v in F if any(not (0<=v[0]+i<96 and 0<=v[1]+j<128) or not p[v[0]+i,v[1]+j][3] for i,j in ((1,0),(-1,0),(0,-1)))]
    for v in cur: D[v]=1
    k=1
    while cur:
        k+=1; new=[]
        for x,y in cur:
            for i,j in ((1,0),(-1,0),(0,1),(0,-1)):
                v=(x+i,y+j)
                if v in F and v not in D: D[v]=k; new.append(v)
        cur=new
        if k>5: break
    tone=lambda x,y,soft:rgb(('4c4854' if y<40 else '423f4a' if y<70 else '38353f') if soft and x<50 else ('2e2b35' if soft else ('767280' if y<40 else '625e6a' if y<70 else '504d58') if x<50 else ('4a4754' if y<40 else '3f3c48')))
    H={v for v,k in D.items() if k==2 and v[1]<=111 and any((v[0]+i,v[1]+j) not in D or D[v[0]+i,v[1]+j]==3 for i,j in ((1,0),(-1,0),(0,1)))}
    S={v for v in F if v not in H and v[1]<=111 and D.get(v,9)>=3 and sum((v[0]+i,v[1]+j) in H for i,j in ((1,0),(-1,0),(0,1),(0,-1)))>=2}
    for x,y in H: p[x,y]=tone(x,y,False)
    for x,y in S: p[x,y]=tone(x,y,True)
    return len(H),len(S)
def buckle(im):
    p=im.load(); rows=['080000 080000 080000 080000 080000 080000 080000','070605 696662 8a837a 8a837a 8a837a 696662 070605','050101 8a837a 17110e 17110e 24201d 5f5d5a 050101','050101 696662 17110e 24201d 24201d 45403b 050101','050101 5f5d5a 5f5d5a 45403b 45403b 45403b 050101','050101 050101 050101 050101 050101 050101 050101']
    for j,r in enumerate(rows):
        for i,c in enumerate(r.split()): p[44+i,59+j]=rgb(c)
def ground(im):
    p=im.load()
    for x,y in ((54,123),(55,123),(56,123),(57,123)): p[x,y]=rgb('3344a8')
    p[60,114]=rgb('383a8b')
def scraps(im):
    p=im.load(); p[70,77]=p[71,78]=rgb('1a1a18'); n=0
    for y in range(103,112):                  # one pure green pane between the boots
        for x in range(45,54):
            c=p[x,y]
            if c[3] and c[2]>c[0]+20 and c[2]>=c[1]*.8 and c[1]>70: p[x,y]=rgb('2e7252' if x<49 else '307d57' if y<107 else '2e7252'); n+=1
    for y in range(100,109):                  # no red dots in the iron of the skirt
        for x in range(56,76):
            c=p[x,y]
            if c[:3] in ((0x9a,0x37,0x41),(0x8d,0x2f,0x3a)) : p[x,y]=rgb('534f4f'); n+=1
    return n
def chest(im):
    """The upper pane of the breastplate is one: without the line down its middle the seams do not cross."""
    p=im.load(); lum=lambda c:.3*c[0]+.59*c[1]+.11*c[2]; n=0
    for y in range(35,47):
        for x in (45,46,47):
            c,l,r=p[x,y],p[44,y],p[48,y]
            if lum(c)<min(lum(l),lum(r))-10: p[x,y]=max((l,r),key=lum) if x==46 else (l if x==45 else r); n+=1
    return n
if __name__=='__main__':
    im=Image.open(O+'epic-glass-a2.png').convert('RGBA')
    if len(sys.argv)>1: part(im,sys.argv[1],'epic-glass-a2-face')
    if len(sys.argv)>2: part(im,sys.argv[2],'epic-glass-a2-skirt')
    print('frame',frame(im)); buckle(im); ground(im); print('scraps',scraps(im)); print('chest',chest(im)); im.save('glass-a-final.png'); print(im.getbbox())
