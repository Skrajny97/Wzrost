# moth_walk8.py: the walk of the moth woman: her head, hair, fur and torso from her own start frame on the legs, the arms and the cloak of the accepted man's walk
import glob,sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art2','/tmp/claude-0/s/948221237035/scratchpad/skins/art3','/tmp/claude-0/s/948221237035/scratchpad/skins/walk']
from PIL import Image
from finish import hx
from finish3 import inside
import walk_clean as wc, fix4 as f4
S='/tmp/claude-0/s/948221237035/scratchpad/skins/'; CL=(0,0,0,0); N4=((1,0),(-1,0),(0,1),(0,-1))
D=eval(open(S+'walk/place-shadow.txt').read())          # where the head lies in every frame, against the start frame
lum=lambda c:.3*c[0]+.59*c[1]+.11*c[2]
gold=lambda c:c[3] and c[0]>c[2]+34 and c[0]>90 and c[1]>60
P=lambda pts:(lambda x,y:inside(pts,x+.5,y+.5))
NEAR={1:P([(40,51),(56.4,51),(57,58),(54.4,66),(54,82),(40,82)]),2:P([(50,51),(58.6,51),(59,60),(59,82),(50,82)]),3:P([(53,50),(61.6,50),(62.4,60),(62.4,82),(53,82)]),
      4:P([(58,50),(64.4,50),(66,56.4),(72.6,61),(74,70),(78.6,71.6),(78.6,79),(69,79),(67.6,71),(62,65.6),(58.6,59)]),5:P([(62,51.6),(71.6,52),(73.6,58.6),(84.6,65),(93,65.4),(93,76),(82,76),(79,70.6),(69,65),(66,60.6),(62,57)]),
      6:P([(60,50),(67.6,50),(70,57),(78.6,63.6),(86,70.6),(85,79),(76,79),(72,75),(66.6,68),(62,60),(59.6,55)]),7:P([(57,50),(64.6,50),(66,56.4),(71.6,60.6),(73.4,70),(77,72.6),(77,80),(67,80),(65.6,72),(60,65),(57,57)]),
      8:P([(51,50),(60.4,50),(61.4,60),(61.6,82),(51,82)])}
FAR={1:P([(70.6,55),(94,63),(94,77),(82,77),(71,69)]),2:P([(71.6,56),(80,60),(88,69),(88,79),(75,79),(72,70)]),3:P([(73.4,62),(80,62),(80,81),(73.4,81)]),8:P([(73.6,58),(83,64),(83,80),(73.6,80)])}
no=lambda x,y:False
TORSO=[(62.6,46),(70,44.6),(76,44.6),(81.4,46),(81.4,57),(79,60),(79,70.4),(62.6,70.4)]
BUST=[(40,6),(86,6),(86,47.6),(80,48.4),(75,46.4),(68,46.6),(66.4,48),(64,50.4),(58,51),(49,52),(43,50),(40,42)]
def face(p):
    """Her skin and lips in the colours of the accepted portrait; the mouth small, at the front of the profile."""
    for y,row in {32:(68,'f1af8c'),33:(68,'f1af8c fdcca7 fdcca7 9f5a45'),34:(68,'f1af8c fdcca7 fdcca7 fdcca7 fdcca7 df9173 b23c40 b23c40'),35:(68,'cc7c61 fdcca7 fdcca7 fdcca7 fdcca7 e08a7a cc5a5c'),36:(69,'cc7c61 fdcca7 fdcca7 fdcca7 fdcca7 df9173'),37:(69,'9f5a45 cc7c61 f1af8c f1af8c df9173'),38:(69,'df9173 9f5a45 73372a')}.items():
        for i,c in enumerate(row[1].split()): p[row[0]+i,y]=hx(c)
    for x,y in ((75,35),(74,36)):
        if p[x,y][3] and lum(p[x,y])>30 and (x,y)==(75,35): p[x,y]=hx('050210')
def start():
    im=Image.open(glob.glob(S+'art8/drafts/epic8-moth-torso-2026*-596857400-0.png')[0]).convert('RGBA'); p=im.load()
    for y in range(52,72):                # the lining seen between her arm and her back belongs to the start frame's pose only
        for x in range(60,67):
            c=p[x,y]
            if c[3] and c[0]>c[2]+8 and lum(c)<60: p[x,y]=hx('120b2a' if (x+y)%3 else '0a051c')
    face(p); return im
def frame(k,W):
    im=Image.open(f'g-shadow-{k}.png').convert('RGBA'); p=im.load(); w=W.load(); dx,dy=D[k-1]; near,far=NEAR[k],FAR.get(k,no)
    # the man's head, hood and fur go
    old=[(38,2),(88,2),(88,47),(76,48),(73,46.6),(71,50.6),(60,51.4),(48,52.6),(40,52),(36,40)]
    for y in range(0,60):
        for x in range(30,96):
            c=p[x,y]
            if not c[3] or not inside(old,x-dx+.5,y-dy+.5): continue
            fur=min(c[:3])>88 and c[0]>c[2]
            if y-dy<46 or fur: p[x,y]=CL
    # his golden lines on the belly and the hip become the violet shine of her armour
    for y in range(58,86):
        for x in range(52,74):
            if gold(p[x,y]) and not near(x,y) and not (p[x,y][0]<130 and p[x,y][1]<90 and x<60): p[x,y]=hx('5e478f' if y>70 else '231932')
    # her torso lies behind the near arm and before the far one
    for y in range(44,72):
        for x in range(60,83):
            if not inside(TORSO,x+.5,y+.5): continue
            X,Y=x+dx,y+dy
            if near(X,Y): continue
            if w[x,y][3]: p[X,Y]=w[x,y]
            elif not far(X,Y): p[X,Y]=CL
    # her belt goes on round the back, where the near arm does not hide it
    for x in range(52,64):
        X=x+dx
        for y,c in ((64,'0d0200'),(65,'5f4729'),(66,'9a7434' if x>58 else '7c5a29'),(67,'5f4729'),(68,'0a051c')):
            Y=y+dy; q=p[X,Y]
            if near(X,Y) or not q[3] or q[0]>q[2]+8 or X<{1:55,2:59,3:62,4:55,5:55,6:55,7:55,8:61}[k]: continue
            p[X,Y]=hx(c)
    if k in (4,7):                        # the end of the belt behind the arm: no loose gold
        for y in range(60,72):
            for x in range(70,82):
                if gold(p[x,y]) and not near(x,y): p[x,y]=hx('191228')
    # her head, hair and fur
    for y in range(6,53):
        for x in range(40,86):
            if inside(BUST,x+.5,y+.5) and w[x,y][3]: p[x+dx,y+dy]=w[x,y]
    f4.shoulders(im,(37+dy,50+dy),42+dx,60+dx,f4.SWING[k])
    return im
def finish(F):
    """No holes, no lone pixels, the black line round every edge that lost it."""
    N8=f4.N8
    for k,im in enumerate(F,1):
        p=im.load()
        for _ in range(4):                # warm crumbs of his golden lines that lie on her violet armour
            for y in range(68,86):
                for x in range(54,74):
                    c=p[x,y]
                    if not c[3] or c[0]<=c[2]+6 or NEAR[k](x,y): continue
                    cool=[p[x+a,y+b] for a,b in N8 if p[x+a,y+b][3] and p[x+a,y+b][2]>=p[x+a,y+b][0]]
                    if len(cool)>=5: p[x,y]=max(cool,key=lum) if lum(c)>80 else sorted(cool,key=lum)[len(cool)//2]
        if k==5:
            for v in ((64,52),(65,52),(73,67),(74,67)): p[v]=hx('0a051c')
        f4.close(im)
        for y in range(8,86):
            for x in range(36,96):
                c=p[x,y]
                if c[3] and lum(c)>24 and not (min(c[:3])>88) and any(not p[x+a,y+b][3] for a,b in N4) and y>44 and x>58: p[x,y]=hx('05050b')
    return wc.specks(F,5)
if __name__=='__main__':
    W=start(); W.save('start-moth-woman.png'); F=[frame(k,W) for k in range(1,9)]; print('crumbs',finish(F))
    for k,im in enumerate(F,1): im.save(f'h-moth-{k}.png')
    print('colours',wc.sheet(F,'moth-woman-sheet.png')); boxes=[f.getbbox() for f in F]; print(boxes)
