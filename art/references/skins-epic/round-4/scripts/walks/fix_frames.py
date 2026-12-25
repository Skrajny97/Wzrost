# fix_frames.py: the last repairs of both walks, frame by frame, from f-<who>-<k>.png into g-<who>-<k>.png and one sheet each
import sys,math
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art2','/tmp/claude-0/s/948221237035/scratchpad/skins/art3']
from PIL import Image
from finish import hx, put
from finish3 import inside
import walk_clean as wc
CL=(0,0,0,0); SK={'eab087','cb8e71','b27460','97653f','6d4939','5a3a28'}
name=lambda c:'%02x%02x%02x'%c[:3]
R=range(1,9)
def warrior():
    F=[Image.open(f'f-warrior-{k}.png').convert('RGBA') for k in R]
    for k,im in zip(R,F):
        p=im.load()
        for y in range(48,124):       # skin has no place below the beard: the fur, the belt and the boots take their own colours back
            for x in range(128):
                c=p[x,y]
                if c[3] and name(c) in SK:
                    near=[p[x+a,y+b] for a in (-1,0,1) for b in (-1,0,1) if (a or b) and p[x+a,y+b][3] and name(p[x+a,y+b]) not in SK and max(p[x+a,y+b][:3])>40]
                    p[x,y]=max(near,key=lambda q:-abs(sum(q[:3])-sum(c[:3])))[:3]+(255,) if near else hx('4a3527')
        if k in (1,2):                # the far fist: one dark stone shape, not a dotted ball
            x0,y0,x1,y1=(80,60,94,78) if k==1 else (78,62,88,82)
            for _ in range(2):
                for y in range(y0,y1):
                    for x in range(x0,x1):
                        c=p[x,y]
                        if c[3] and max(c[:3])<26 and all(p[x+a,y+b][3] for a,b in ((1,0),(-1,0),(0,1),(0,-1))) and sum(max(p[x+a,y+b][:3])>26 for a,b in ((1,0),(-1,0),(0,1),(0,-1)))>=3: p[x,y]=hx('2a3d52')
        if k==5:                      # the far hand is behind the cape: nothing of it by the hip
            for y in range(66,84):
                edge=round(52-(y-66)*.12) if y<78 else round(50.5-(y-78)*.5)
                for x in range(38,edge+1):
                    c=p[x,y]
                    if x>=(47 if y<70 else 42 if y<76 else 40) and not (c[2]>c[0]+60 and c[2]>120): p[x,y]=hx('265274' if y<80 else '34698c')
                p[edge,y]=hx('000205')
                if y>70: p[edge+1,y]=hx('2a3d52')
        if k==3:
            for x in (54,55): p[x,112]=CL
    return F
def grow(p,x,y): return [p[x+a,y+b] for a,b in ((1,0),(-1,0),(0,1),(0,-1))]
def mage():
    F=[Image.open(f'f-mage-{k}.png').convert('RGBA') for k in R]
    HANDS={1:[(42,72,54,84),(80,64,94,76)],2:[(49,72,61,84),(78,67,90,79)],3:[(58,73,70,84),(74,70,80,82)],4:[(70,69,84,81)],5:[(80,64,94,77)],6:[(73,68,87,80)],7:[(65,70,79,82)],8:[(54,72,67,83),(74,69,82,80)]}
    TO={'eab087':'ffe48e','cb8e71':'f0b838','b27460':'dca936','97653f':'c08a34','6d4939':'8a6a34','5a3a28':'5a4a3a'}
    for k,im in zip(R,F):
        p=im.load()
        for y in range(40,124):       # lightning is gold, never skin; skin is only on the face, the neck and the hands
            for x in range(1,127):
                c=p[x,y]
                if not c[3] or name(c) not in SK or any(a<=x<=u and b<=y<=d for a,b,u,d in HANDS[k]) or (y<48 and 64<x<76): continue
                gold=any(q[3] and q[0]>q[2]+90 and q[0]>200 for q in [p[x+a,y+b] for a in (-1,0,1) for b in (-1,0,1)])
                p[x,y]=hx(TO[name(c)]) if (gold and y<100) else hx('3a342c') if y>=100 else hx('4b4655')
        if k==5:                      # the far hand stays hidden by the robe
            for y in range(72,83):
                for x in range(44,55):
                    c=p[x,y]
                    if c[3] and (c[0]>c[2]+14 or min(c[:3])>95 and x>46): p[x,y]=hx('2d2c36')
        if k in (1,2,5):              # no cloud on the boot
            for y in range(101,122):
                for x in range(26,58):
                    c=p[x,y]
                    if c[3] and c[2]>c[0]+8 and max(c[:3])>30 and not (k==2 and x<34 and y<105): p[x,y]=hx('2b2620' if (x+y)%3 else '3a342c')
        if k==6:                      # the boot and the cloud meet at a line
            for y in range(100,113):
                x=round(50-(y-100)*.35)
                if p[x,y][3]: p[x,y]=hx('0b0a14')
        if k==8: p[61,121]=hx('05050b')
        for y in range(23,34):        # the lock of hair is silver: no skin and no loose dark crumbs behind it
            for x in range(40,58):
                c=p[x,y]
                if c[3] and name(c) in SK: p[x,y]=hx('9397a1')
        for y in range(29,33):
            for x in range(40,47):
                if p[x,y][3] and max(p[x,y][:3])<130: p[x,y]=CL
        # ends of the lightning that hang loose in the cloud
        for y in range(84,100):
            for x in range(16,50):
                c=p[x,y]
                if c[3] and c[0]>c[2]+60 and sum(q[3]>0 and q[0]>q[2]+60 for q in [p[x+a,y+b] for a in (-1,0,1) for b in (-1,0,1) if a or b])==0: p[x,y]=hx('4a4763')
        # the cloud on the shoulders goes with the near arm
        d={1:-1,2:-1,3:0,4:1,5:2,6:1,7:1,8:0}[k]
        if d:
            src=im.copy().load()
            for y in range(32,47):
                e=d if y>34 else (d if abs(d)==1 and y>33 else int(math.copysign(1,d)) if y>33 else 0)
                if not e: continue
                left=next((x for x in range(36,60) if src[x,y][3]),None)
                if left is None: continue
                for x in range(left-2,66):
                    q=src[x-e,y] if 0<=x-e<128 else CL
                    p[x,y]=q
    return F
def close(F,who):
    """Holes of one pixel inside the figure are filled; loose crumbs go."""
    for im in F:
        p=im.load()
        for y in range(1,127):
            for x in range(1,127):
                if not p[x,y][3] and all(q[3] for q in grow(p,x,y)): p[x,y]=max(grow(p,x,y),key=lambda q:-sum(q[:3]))
    print(who,'crumbs',wc.specks(F,5))
if __name__=='__main__':
    for who,g in (('warrior',warrior),('mage',mage)):
        F=g(); close(F,who); start=Image.open(f'start-{who}.png').convert('RGBA')
        poly=[(68,21),(77,21),(80,24),(80,30),(68,30)] if who=='warrior' else wc.HEAD['mage']
        for k,im in zip(R,F):         # the face of the start frame once more, to the last pixel, and the last crumbs of wrong colour
            (dx,dy),pts=wc.offset(start,im,poly); p=im.load()
            for x,y,c in pts: p[x+dx,y+dy]=c
            for y in range(50,124):
                for x in range(1,127):
                    c=p[x,y]
                    if not c[3]: continue
                    if who=='warrior' and name(c) in SK: p[x,y]=hx('9d9f9a')
                    if who=='mage' and x<56 and 84<y<100 and name(c) in ('c08a34','8a6a34','5a4a3a','97653f','6d4939'): p[x,y]=hx('4a4763')
        for k,im in zip(R,F): im.save(f'g-{who}-{k}.png')
        print(who,'colours',wc.sheet(F,f'{who}-sheet.png'))
