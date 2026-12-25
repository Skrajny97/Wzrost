# riders_fix4.py: the riders of round four on the large box (96 x 104, saddle at 42, 67), finished by hand; every head is the head of the walk made smaller by whole rows and columns
import sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art2','/tmp/claude-0/s/948221237035/scratchpad/skins/art3','/tmp/claude-0/s/948221237035/scratchpad/skins/walk']
from PIL import Image
from finish import hx, put
from finish3 import inside, tidy
CL=(0,0,0,0); name=lambda c:'%02x%02x%02x'%c[:3]
def small(start,mask,x0,x1,y0,y1,dropx,dropy,skip=lambda c,x,y:False):
    """The head of a walk's start frame without the rows and columns that repeat their neighbours."""
    s=Image.open(start).convert('RGBA').load(); rows=[y for y in range(y0,y1+1) if y not in dropy]; cols=[x for x in range(x0,x1+1) if x not in dropx]
    im=Image.new('RGBA',(len(cols),len(rows)),CL); p=im.load()
    for j,y in enumerate(rows):
        for i,x in enumerate(cols):
            c=s[x,y]
            if c[3] and inside(mask,x+.5,y+.5) and not skip(c,x,y): p[i,j]=c
    return im,cols,rows
def wipe(p,boxes):
    for x0,y0,x1,y1 in boxes:
        for y in range(y0,y1+1):
            for x in range(x0,x1+1): p[x,y]=CL
def mage_woman():
    im=Image.open('../ruch/final/gniew-niebios-male-rider.png').convert('RGBA'); p=im.load()
    wipe(p,[(30,12,51,28),(34,29,50,36),(41,37,49,38)])          # his crown, hair and face
    # her long robe lies over the knee instead of trousers, its silver hem falls to the boot
    for y in range(62,84):
        for x in range(46,64):
            c=p[x,y]
            if c[3] and c[2]>c[0]+12 and c[2]>c[1] and max(c[:3])>30 and y<76: p[x,y]=hx('676979' if (x+y//3)%5==0 else '585766' if y<69 else '4b4655' if y<72 else '3f4052')
    for (x,y) in ((58,65),(59,66),(60,67),(60,68),(61,69),(61,70),(61,71),(61,72),(60,73),(59,74)):
        if p[x-1,y][3]: p[x-1,y]=hx('c6c9ce')
    h,cols,rows=small('start-mage-woman.png',[(53,4),(80,4),(80,33),(75,38),(72,38),(69,44),(66,44),(62,38),(57,33),(54,33),(54,20)],54,78,7,43,(57,60,64,66,72),(9,13,16,20,25,30,36,40),lambda c,x,y:c[2]>c[0]+14 and y>30)
    im.alpha_composite(h,(47-cols.index(74),32-rows.index(28))); p=im.load()
    # her hair goes on over the cloud, down to the shoulder blades
    lock={32:(33,'83838e b1b4be dee0e2'),33:(32,'83838e c6c9ce f5f7fa dee0e2 b1b4be'),34:(31,'484a53 b1b4be f5f7fa dee0e2 a9abb4 dee0e2'),35:(30,'484a53 a9abb4 f5f7fa c6c9ce b1b4be dee0e2 9397a1'),36:(29,'484a53 a9abb4 dee0e2 f5f7fa a9abb4 dee0e2 b1b4be 83838e'),
          37:(28,'484a53 83838e dee0e2 f5f7fa b1b4be dee0e2 c6c9ce 83838e'),38:(28,'484a53 b1b4be f5f7fa c6c9ce b1b4be f5f7fa 9397a1 484a53'),39:(27,'484a53 a9abb4 f5f7fa dee0e2 a9abb4 dee0e2 b1b4be 484a53'),40:(27,'484a53 b1b4be f5f7fa b1b4be dee0e2 c6c9ce 83838e'),
          41:(26,'484a53 a9abb4 dee0e2 f5f7fa a9abb4 dee0e2 9397a1 484a53'),42:(26,'484a53 b1b4be f5f7fa c6c9ce b1b4be c6c9ce 484a53'),43:(26,'484a53 b1b4be dee0e2 a9abb4 dee0e2 83838e'),44:(26,'484a53 a9abb4 f5f7fa b1b4be b1b4be 484a53'),45:(26,'484a53 83838e dee0e2 b1b4be 83838e'),46:(27,'484a53 b1b4be a9abb4 484a53'),47:(27,'484a53 83838e 83838e'),48:(28,'484a53 484a53')}
    put(p,lock); print('crumbs',tidy(im,3)); return im
def warrior_woman():
    im=Image.open('baked4/skin-epic-warrior-female-1-clean.png').convert('RGBA'); p=im.load()
    put(p,{29:(45,'9eb3bc cb8e71 cb8e71 9eb3bc'),30:(44,'9eb3bc cb8e71 eab087 cb8e71 9eb3bc'),31:(43,'b27460 647c89 708995 647c89 eab087 cb8e71'),32:(42,'97653f cb8e71 0b0f14 0b0f14 0b0f14 eab087 cb8e71'),33:(42,'b27460 eab087 0b0f14 f2fbfc 2f9fe8 eab087 cb8e71'),
           34:(42,'b27460 cb8e71 eab087 b4d8e8 cb8e71 eab087 eab087 010606'),35:(43,'b27460 eab087 eab087 eab087 eab087 b27460 010606'),36:(43,'97653f cb8e71 eab087 eab087 c83a46 a81e2a 010606'),37:(44,'97653f cb8e71 cb8e71 c85a5e b27460'),38:(45,'6d4939 b27460 b27460 010606')})
    print('crumbs',tidy(im,3)); return im
MINI=['.LLL.','LLLLL','L#L#L','L#L#L','.LLL.','.L#L.']
def shadow(n,eye):
    im=Image.open(f'baked4/skin-epic-shadow-male-{n}-clean.png').convert('RGBA'); p=im.load()
    X,Y=(49,32) if n==1 else (54,33)                             # where the eye of the mask lies
    for y in range(17,42):
        for x in range(38,62):
            c=p[x,y]
            if not c[3]: continue
            fur=min(c[:3])>90 and y>Y+1 and x<X-7
            if not fur and (y<Y-3 or x>X-9 and y<Y+7): p[x,y]=CL
    h,cols,rows=small('start-shadow.png',[(58,10),(81,10),(81,40),(70,41),(66,38),(61,36),(58,31),(58,20)],59,79,12,39,(61,64,67,76),(14,18,21,25,33,36),lambda c,x,y:y>31 and x<66 and min(c[:3])>90)
    im.alpha_composite(h,(X-cols.index(71),Y-rows.index(28))); p=im.load()
    # the skull in its ring, drawn clearly at this size
    cx,cy=(30,83) if n==1 else (28,83)
    ring={-7:(-1,1),-6:(-2,2),-5:(-3,3),-4:(-3,3),-3:(-4,4),-2:(-4,4),-1:(-4,4),0:(-4,4),1:(-4,4),2:(-4,4),3:(-4,4),4:(-3,3),5:(-3,3),6:(-2,2),7:(-1,1)}
    for dy,(a,b) in ring.items():
        for x in range(cx+a,cx+b+1):
            y=cy+dy
            if not p[x,y][3]: continue
            edge=x in (cx+a,cx+b) or abs(dy)==7 or (abs(dy)==6)
            p[x,y]=hx(('efc975' if dy<-2 else 'd3af6b' if dy<4 else 'b08a48') if edge else ('3a2f5c' if (x*3+y)%5 else '342a52'))
    for j,row in enumerate(MINI):
        for i,c in enumerate(row):
            if c!='.' and p[cx-2+i,cy-3+j][3]: p[cx-2+i,cy-3+j]=hx(('fff3b0' if j==0 else 'fde987' if j<4 else 'e9c35b') if c=='L' else '2a1226')
    # the reins end just before his hands
    for y in range(50,70):
        for x in range(68,80): p[x,y]=CL
    print('crumbs',tidy(im,3)); return im
if __name__=='__main__':
    for w,g in (('mage-woman',mage_woman),('warrior-woman',warrior_woman),('shadow1',lambda:shadow(1,0)),('shadow2',lambda:shadow(2,0))):
        im=g(); im.save(f'rider-{w}.png'); print(w,im.size,im.getbbox())
