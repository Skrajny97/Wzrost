# fix4.py <who>: the last repairs of round four's walks, frame by frame, from f-<who>-<k>.png into g-<who>-<k>.png and one sheet each
import sys,math,collections
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art2','/tmp/claude-0/s/948221237035/scratchpad/skins/art3','/tmp/claude-0/s/948221237035/scratchpad/skins/walk']
from PIL import Image
from finish import hx, put
import walk_clean as wc, clean4 as c4, emblem4 as em
CL=(0,0,0,0); R=range(1,9); name=lambda c:'%02x%02x%02x'%c[:3]; N4=((1,0),(-1,0),(0,1),(0,-1)); N8=[(a,b) for a in (-1,0,1) for b in (-1,0,1) if a or b]
SK={'eab087','cb8e71','b27460','97653f','6d4939','5a3a28'}; LIPS={'c83a46','d8505a','b02c3a','a81e2a','c85a5e'}
lum=lambda c:.3*c[0]+.59*c[1]+.11*c[2]
HAIR=[(62.5,15.5),(81.5,15.5),(81.5,29.5),(78.5,35.5),(72,35.5),(69.5,34),(66,31.5),(62,29),(61.5,26),(62.5,21)]
CROWN={(61,19):'dee0e2',(66,19):'dee0e2',(65,19):'b1b4be',(72,19):'dee0e2',(61,20):'fff3b0',(62,20):'ffe98e',(71,20):'ffe98e',(72,20):'fff3b0',(62,21):'ffe98e',(67,21):'ffe98e',(65,17):'4a4763',(66,17):'4a4763',(67,17):'4a4763',(71,17):'4a4763',(71,18):'b1b4be',(72,18):'4a4763',(61,18):'4a4763'}
def headof(who):
    if who=='warrior-woman': c4.WHO[who]=(*c4.WHO[who][:2],HAIR,None)
    s,pts=c4.head(who)
    if who=='mage-woman': pts=[(x,y,hx(CROWN[x,y]) if (x,y) in CROWN else c) for x,y,c in pts]
    return s,pts
def behind(im,pts,d,rows):
    """What the animation drew just outside the head's own outline goes."""
    p=im.load(); dx,dy=d; last={}; first={}
    for x,y,_ in pts: last[y]=max(last.get(y,0),x); first[x]=min(first.get(x,999),y)
    for y,x in last.items():
        if rows[0]<=y<=rows[1]:
            for a in range(1,5): p[x+dx+a,y+dy]=CL
    for x,y in first.items():
        if x>=rows[2]:
            for a in range(1,6):
                if y+dy-a>=0: p[x+dx,y+dy-a]=CL
def shoulders(im,rows,left,right,d):
    """What lies on the shoulders goes forward and back with the near arm."""
    if not d: return
    src=im.copy().load(); p=im.load(); y0,y1=rows
    for y in range(y0,y1+1):
        e=d if y>y0+1 else int(math.copysign(1,d)) if y>y0 else 0
        x0=next((x for x in range(left,left+26) if src[x,y][3]),None)
        if not e or x0 is None: continue
        for x in range(x0-2,right): p[x,y]=src[x-e,y]
def common(p,x,y,test,r=1):
    n=collections.Counter(p[x+a,y+b] for a in range(-r,r+1) for b in range(-r,r+1) if (a or b) and 0<=x+a<128 and 0<=y+b<128 and p[x+a,y+b][3] and test(p[x+a,y+b])); return n.most_common(1)[0][0] if n else None
def feet(p,frm=114):
    """Bright crumbs on the soles and the edges of the boots become the black line."""
    for y in range(frm,127):
        for x in range(1,127):
            c=p[x,y]
            if c[3] and lum(c)>34 and any(not p[x+a,y+b][3] for a,b in N4): p[x,y]=hx('05050b')
SWING={1:-1,2:-1,3:0,4:1,5:2,6:1,7:1,8:0}
def warrior_woman(k,im):
    p=im.load(); blue=lambda c:c[2]-c[0]>=38
    for _ in range(2):
        for y in range(47,120):       # no grey in the water
            for x in range(4,66):
                c=p[x,y]
                if c[3] and lum(c)>88 and not blue(c) and min(c[:3])<215 and sum(p[x+a,y+b][3]>0 and blue(p[x+a,y+b]) for a,b in N8)>=5:
                    q=common(p,x,y,blue); p[x,y]=q or c
    for y in range(44,124):
        for x in range(1,127):
            c=p[x,y]
            if c[3] and (name(c) in SK or name(c) in LIPS): p[x,y]=common(p,x,y,lambda q:name(q) not in SK|LIPS and lum(q)>30) or hx('4a3527')
    green=lambda q:q[1]>=q[0] and q[1]>q[2]+6
    for _ in range(2):
        for y in range(70,100):
            for x in range(46,84):
                c=p[x,y]
                if c[3] and c[0]>c[1]+3 and max(c[:3])<100 and sum(p[x+a,y+b][3]>0 and p[x+a,y+b][0]>p[x+a,y+b][1]+3 and max(p[x+a,y+b][:3])>40 for a,b in N8)<=3 and sum(p[x+a,y+b][3]>0 and green(p[x+a,y+b]) for a,b in N8)>=3: p[x,y]=common(p,x,y,green) or c
    for y in range(20,42):
        for x in range(42,50):
            c=p[x,y]
            if c[3] and lum(c)>58 and any(not p[x+a,y+b][3] for a,b in N4): p[x,y]=hx('05050b')
    box={1:(80,60,95,80),2:(76,62,92,82),3:(72,66,83,80),8:(74,66,87,82)}.get(k)
    if box:                           # the far fist is one dark stone shape
        for _ in range(3):
            for y in range(box[1],box[3]):
                for x in range(box[0],box[2]):
                    c=p[x,y]
                    if c[3] and max(c[:3])<28 and all(p[x+a,y+b][3] for a,b in N4) and sum(max(p[x+a,y+b][:3])>28 for a,b in N8)>=4: p[x,y]=hx('2a3d52')
    feet(p); thin(im,(36,10,60,30)); thin(im,(46,96,64,118))
    for y in range(100,116):          # the end of the waterfall closes with the black line
        for x in range(18,64):
            c=p[x,y]
            if c[3] and lum(c)>34 and any(not p[x+a,y+b][3] for a,b in N4): p[x,y]=hx('05050b')
ROBE={'676979','83838e','9397a1','a9abb4','b1b4be','c6c9ce','dee0e2','f5f7fa','fefcd1','fffff0','fdfce6','494a57','484a53','4a4b52','61606f','3f4052','8c89a7','5a5b68','757684','45464f'}
def slit(k,im):
    """Frames 2, 7 and 8: the opening is taken from frames 3 and 4, where the drawing has it."""
    p=im.load(); a=F3.load(); b=F4.load()
    if k==2:
        for y in range(69,108):
            dx=-2 if y<=96 else -1
            for x in range(69,77 if y<91 else 78):
                X=x+dx
                if X>=(67 if y>90 else 68) and p[X,y][3] and a[x,y][3]: p[X,y]=a[x,y]
        for y in range(69,87): p[69,y]=hx('676979')
        for y in range(88,91): p[75,y]=hx('676979')
    if k==7:
        for y in range(82,106):
            for x in range(69,77):
                q=a[x,y+2]
                if q[3] and p[x,y][3]: p[x,y]=q
        for y in range(68,72): p[72,y]=hx('b1b4be'); p[73,y]=hx('010106'); p[74,y]=hx('83838e')
    if k==8:
        L=lambda y:72 if y<71 else 71 if y<74 else 70 if y<78 else 69
        Q=lambda y:73 if y<72 else 74 if y<75 else 75 if y<79 else 76
        for y in range(69,82):
            for x in range(L(y),Q(y)+1):
                if name(p[x,y]) in ROBE or max(p[x,y][:3])>80 and abs(p[x,y][0]-p[x,y][2])<20: p[x,y]=hx('c6c9ce' if x==L(y) else 'a9abb4' if x==Q(y) else '010106' if x==L(y)+1 else '1f1f32')
        e=68
        for y in range(82,105):
            e=next((x for x in range(61,70) if b[x,y][3] and lum(b[x,y])>125 and abs(x-e)<=2),e)
            for x in range(e,81):
                if y<102 or x>=72:
                    if b[x,y][3] or y>=102: p[x,y]=b[x,y]
                elif b[x,y][3] and y<104: p[x,y]=b[x,y]
        for y in range(100,106): p[81,y]=hx('05050b') if y<104 and p[80,y][3] else CL; p[82,y]=CL
        for x in range(65,72):
            if p[x,104][3] and max(p[x,104][:3])<40: p[x,104]=hx('2b2620')
def mage_woman(k,im):
    p=im.load(); H={1:[(42,70,54,84),(80,62,95,76)],2:[(49,70,62,84),(76,66,90,80)],3:[(57,72,71,85),(74,68,81,82)],4:[(66,68,82,82)],5:[(78,62,95,78)],6:[(70,66,87,82)],7:[(64,68,80,83)],8:[(53,70,67,85),(74,68,83,82)]}[k]
    TO={'eab087':'ffe48e','cb8e71':'f0b838','b27460':'dca936','97653f':'c08a34','6d4939':'8a6a34','5a3a28':'5a4a3a'}
    for y in range(40,124):
        for x in range(1,127):
            c=p[x,y]
            if not c[3]: continue
            hand=any(a<=x<=u and b<=y<=d for a,b,u,d in H)
            if name(c) in LIPS: p[x,y]=hx('cb8e71' if hand else 'c08a34' if y<100 else '3a342c'); continue
            if hand and c[0]>c[2]+60 and name(c) not in SK: p[x,y]=hx('b27460' if lum(c)<150 else 'cb8e71'); continue
            if name(c) not in SK or hand or (y<50 and 64<x<76): continue
            gold=any(p[x+a,y+b][3] and p[x+a,y+b][0]>p[x+a,y+b][2]+90 and p[x+a,y+b][0]>200 for a,b in N8); p[x,y]=hx(TO[name(c)] if gold and y<100 else '3a342c' if y>=100 else '4b4655')
    if k==5:                          # the far hand stays hidden
        for y in range(70,84):
            for x in range(44,55):
                c=p[x,y]
                if c[3] and (c[0]>c[2]+14 or min(c[:3])>95 and x>46): p[x,y]=hx('2b2946')
    for y in range(104,122):          # no cloud on the boots
        for x in range({1:27,2:42,5:27}.get(k,47),70):
            c=p[x,y]
            if c[3] and c[2]>c[0]+8 and max(c[:3])>30 and k in (1,2,5,8) and sum(p[x+a,y+b][3]>0 and p[x+a,y+b][0]>=p[x+a,y+b][2] for a,b in N8)>=2: p[x,y]=hx('2b2620' if (x+y)%3 else '3a342c')
    for y in range(84,100):           # ends of the lightning that hang loose in the cloud
        for x in range(8,52):
            c=p[x,y]
            if c[3] and c[0]>c[2]+40 and sum(p[x+a,y+b][3]>0 and p[x+a,y+b][0]>p[x+a,y+b][2]+60 for a,b in N8)==0: p[x,y]=hx('4a4763')
    slit(k,im)
    if k==4:
        for q in ((46,115),(47,115),(47,114),(47,113),(48,113)): p[q]=hx('2b2946')
    if k==2: p[54,73]=hx('dee0e2')
    shoulders(im,(32,46),36,64,SWING[k]); feet(im.load())
def edge(p,box):
    """Pale crumbs on the lower edge of the lining."""
    for y in range(box[1],box[3]):
        for x in range(box[0],box[2]):
            c=p[x,y]
            if c[3] and lum(c)>84 and any(not p[x+a,y+b][3] for a,b in N4): p[x,y]=hx('05050b')
RINGS={1:(22.5,90.5,42,2),2:(30.5,95,30,1),3:(39,100.5,15,0),4:(36,98.5,21,1),5:(22,90.5,42,2),6:(31,95.5,33,1),7:(37,99.5,15,0),8:(35.5,99,24,1)}
def shadow(k,im):
    p=im.load()
    for y in range(44,124):           # skin only in the face: elsewhere it was the gold of the edges or the lining
        for x in range(1,127):
            c=p[x,y]
            if c[3] and name(c) in SK|LIPS: p[x,y]=hx({'eab087':'efc975','cb8e71':'d3af6b','b27460':'9a7434'}.get(name(c),'5f4729'))
    warm=lambda c:c[3] and c[0]>c[2]+18
    if k in (4,6,8):                  # no lining between the legs: it would blink with every step
        for y in range(84,112):
            for x in range(60,76):
                if warm(p[x,y]): p[x,y]=CL
    if k==6:                          # a pale stain under the hand
        for y in range(72,84):
            for x in range(70,82):
                c=p[x,y]
                if c[3] and lum(c)>92: p[x,y]=hx('2c2149')
    if k in (4,6,8): thin(im,(59,84,69,110))
    if k in (4,8):                    # and none left on the edge of the near boot
        for y in range(94,112):
            for x in range(55,64):
                c=p[x,y]
                if c[3] and c[0]>c[2]+12 and c[0]>40: p[x,y]=hx('05050b' if not p[x+1,y][3] else '191819')
    em.draw(p,*RINGS[k]); edge(p,(40,97,60,112))
    shoulders(im,(33,49),42,62,SWING[k]); feet(im.load(),110)
def thin(im,box,light_only=False):
    """One-pixel lines and burrs left hanging in the air inside the box go."""
    p=im.load(); x0,y0,x1,y1=box
    for _ in range(5):
        gone=[]
        for y in range(y0,y1+1):
            for x in range(x0,x1+1):
                if not p[x,y][3]: continue
                up,dn,lf,rt=(p[x,y-1][3],p[x,y+1][3],p[x-1,y][3],p[x+1,y][3]); n=sum(p[x+a,y+b][3]>0 for a,b in N8)
                if n<=2 or (not up and not dn): gone.append((x,y))
        if not gone: break
        for q in gone: p[q]=CL
def close(im):
    p=im.load()
    for y in range(1,127):
        for x in range(1,127):
            if not p[x,y][3] and all(p[x+a,y+b][3] for a,b in N4): p[x,y]=max((p[x+a,y+b] for a,b in N4),key=lambda q:-sum(q[:3]))
if __name__=='__main__':
    for who in sys.argv[1:]:
        F=[Image.open(f'f-{who}-{k}.png').convert('RGBA') for k in R]; D=eval(open(f'place-{who}.txt').read()); s,pts=headof(who); ROWS={'warrior-woman':(17,28,63),'mage-woman':(24,34,99),'shadow':(17,31,99)}[who]
        F3,F4=F[2].copy(),F[3].copy()
        for k,im,d in zip(R,F,D): globals()[who.replace('-','_')](k,im); close(im); behind(im,pts,d,ROWS); c4.lay(who,im,pts,d)
        print(who,'crumbs',wc.specks(F,5),'colours',wc.sheet(F,f'{who}-sheet.png'))
        for k,im in zip(R,F): im.save(f'g-{who}-{k}.png')
