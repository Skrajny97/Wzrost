# finish4.py <name_x> …: round four's chosen drawings finished by hand into ocena4/
import sys,math
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art4','/tmp/claude-0/s/948221237035/scratchpad/skins/art2','/tmp/claude-0/s/948221237035/scratchpad/skins/art3']
import finish as f
from finish import hx, skin, put, named, recolour
from finish3 import inside, tidy
from PIL import Image
f.O=f.S+'skins/ocena4/'
CORAL={'dda2a1':'ff8f86','e7c1b5':'ffc4b0','f1ded9':'fff1e8','8c5b5d':'d0525c','674241':'8c3040','502e2f':'561a2a','c67e89':'e86a78','bc9c90':'e89482','9c8079':'c06a62','76665e':'94484a','5a3a3c':'6a2434'}
def glebiny_a():
    im=named('epic4-cleric-deep',2); p=im.load()
    for y in range(2,23):           # living coral, not old bone
        for x in range(36,64):
            c='%02x%02x%02x'%p[x,y][:3]
            if p[x,y][3] and c in CORAL and not (y>20 and 43<x<53): p[x,y]=hx(CORAL[c])
    H={'e7c1b5':'eab087','bc9c90':'eab087','9c8079':'cb8e71','76665e':'b27460','5f5549':'97653f','4c453e':'6d4939'}
    skin(p,[(15,50,22,59),(75,47,88,60)],H)
    put(p,{21:(43,'04141a 97653f b27460 cb8e71 cb8e71 cb8e71 cb8e71 cb8e71 b27460 97653f 04141a'),
           22:(43,'04141a cb8e71 eab087 eab087 eab087 eab087 eab087 eab087 eab087 cb8e71 04141a'),
           23:(43,'04141a 0c2230 0c2230 cb8e71 eab087 eab087 cb8e71 0c2230 0c2230 0c2230 04141a'),
           24:(43,'04141a 6d4939 14424e 0c2230 cb8e71 eab087 0c2230 14424e 14424e 6d4939 04141a'),
           25:(43,'04141a f0ffff 18d8f8 6d4939 eab087 cb8e71 6d4939 f0ffff 18d8f8 6d4939 04141a'),
           26:(43,'04141a b4dcd0 a8c8b8 cb8e71 eab087 b27460 cb8e71 b4dcd0 a8c8b8 b27460 04141a'),
           27:(43,'04141a cb8e71 eab087 eab087 eab087 b27460 eab087 eab087 cb8e71 97653f 04141a'),
           28:(43,'04141a b27460 cb8e71 97653f cb8e71 97653f cb8e71 cb8e71 b27460 6d4939 04141a'),
           29:(43,'456978 9fd6db d3f9f7 d3f9f7 b1f2ee b1f2ee d3f9f7 d3f9f7 9fd6db 5d8b9a 456978'),
           30:(43,'456978 87bcc4 b1f2ee 9fd6db 8a4a3c 8a4a3c 9fd6db b1f2ee 87bcc4 5d8b9a .'),
           31:(45,'9fd6db b1f2ee 87bcc4 87bcc4 b1f2ee 9fd6db 7cabb5')})
    # the pearl shines, and a row of small lights runs along the bell of the jellyfish
    for y in range(17,25):
        for x in range(14,22):
            c=p[x,y]
            if c[3] and min(c[:3])>165: d=math.hypot(x-17,y-20); p[x,y]=hx('ffffff' if d<1.6 else 'e6ffff' if d<2.9 else 'b6f6f4')
    for k,(x,y) in enumerate(((31,36),(33,32),(36,28),(39,25),(61,25),(66,27),(71,30),(75,34),(77,39))):
        if p[x,y][3] and p[x,y][2]>120: p[x,y]=hx('f4ffff')
    print('crumbs',tidy(im,2)); return im
def glebiny_b():
    """The same king, young: a clean jaw and neck where the beard was, a string of pearls, the shells of his breast and longer hair; all else to the pixel."""
    im=Image.open(f.O+'glebiny-A-gra.png').convert('RGBA'); p=im.load(); d='04141a'; g='3f4c54'
    put(p,{22:(39,f'{d} cb8e71 eab087 eab087 eab087 eab087 eab087 eab087 eab087 cb8e71 {d}'),
           23:(39,f'{d} 1c3a48 1c3a48 cb8e71 eab087 eab087 1c3a48 1c3a48 1c3a48 cb8e71 {d}'),
           24:(39,f'{d} 0c2230 0c2230 cb8e71 eab087 cb8e71 0c2230 0c2230 0c2230 b27460 {d}'),
           25:(39,f'{d} f0ffff 18d8f8 b27460 eab087 cb8e71 b27460 f0ffff 18d8f8 b27460 {d}'),
           26:(39,f'{d} c8e0cc b8d0b8 cb8e71 eab087 b27460 cb8e71 c8e0cc b8d0b8 cb8e71 {d}'),
           27:(39,f'{d} cb8e71 eab087 eab087 eab087 b27460 eab087 eab087 cb8e71 b27460 {d}'),
           28:(39,f'{d} b27460 eab087 97653f cb8e71 97653f eab087 eab087 cb8e71 97653f {d}'),
           29:(39,f'{d} b27460 cb8e71 eab087 eab087 eab087 eab087 cb8e71 cb8e71 6d4939 {d}'),
           30:(38,f'5d8b9a 0a3c46 97653f cb8e71 a04c48 c0685c a04c48 cb8e71 cb8e71 97653f 0a3c46 5d8b9a'),
           31:(37,f'456978 9fd6db 5d8b9a 0a3c46 b27460 cb8e71 eab087 cb8e71 cb8e71 97653f 0a3c46 7cabb5 87bcc4'),
           32:(37,f'87bcc4 7cabb5 9fd6db 0a3c46 6d4939 b27460 cb8e71 b27460 97653f 0a3c46 7cabb5 9fd6db 7cabb5'),
           33:(37,f'9fd6db 5d8b9a b4dcdd 0a3c46 5a3a28 6d4939 6d4939 6d4939 5a3a28 0a3c46 9fd6db 7cabb5 87bcc4'),
           34:(37,f'7cabb5 87bcc4 9fd6db 0a3c46 97653f b27460 b27460 b27460 97653f 0a3c46 9fd6db 87bcc4 5d8b9a'),
           35:(37,f'5d8b9a b4dcdd 7cabb5 0a3c46 b27460 cb8e71 cb8e71 b27460 97653f 0a3c46 7cabb5 b4dcdd 7cabb5'),
           36:(37,f'7cabb5 9fd6db 5d8b9a 06232c 0c4e57 158485 158485 0c4e57 0c4e57 06232c 5d8b9a 9fd6db 87bcc4'),
           37:(37,f'87bcc4 b4dcdd 456978 aebfc6 f4ffff aebfc6 f4ffff aebfc6 f4ffff 8b929e 456978 b4dcdd 7cabb5'),
           38:(37,f'5d8b9a 9fd6db 0a3c46 0c4e57 158485 13afab 158485 158485 0c4e57 06232c 5d8b9a 9fd6db 87bcc4'),
           39:(37,f'456978 87bcc4 7cabb5 0a3c46 0c4e57 158485 158485 0c4e57 0c4e57 0a3c46 7cabb5 87bcc4 5d8b9a'),
           40:(37,f'0a3c46 9fd6db 5d8b9a 06232c 0b313b 0c4e57 0c4e57 0b313b 0b313b 06232c 87bcc4 9fd6db 0a3c46'),
           41:(37,f'030d13 87bcc4 9fd6db 8ea6ab c3ccd1 {g} 030d13 8b929e d6e1e4 0a3c46 9fd6db 7cabb5 0b313b'),
           42:(37,f'8ea6ab 5d8b9a b4dcdd aebfc6 eafafa 8b929e 030d13 aebfc6 9fd6db 0a3c46 7cabb5 87bcc4 06232c'),
           43:(37,f'9fd6db 0a3c46 9fd6db 456978 eafafa c7bdc7 01060a d6e1e4 9fd6db eafafa 0a3c46 9fd6db 06232c'),
           44:(38,f'd6e1e4 0a3c46 7cabb5 aebfc6 {g} a4a1aa c3ccd1 9fd6db eafafa 0a3c46 87bcc4 06232c'),
           45:(39,f'c3ccd1 0a3c46 c7bdc7 {g} . . . . d6e1e4 0a3c46 06232c')})
    return im
K='1d0f1e'                                   # the dark of the mask's eye holes
MASK={17:(45,'aa9066 d4ba94 d4ba94 aa9066'),18:(43,'614634 e9d8ad fbf1d5 fbf1d5 e9d8ad e9d8ad d4ba94 aa9066'),19:(42,'614634 e9d8ad fbf1d5 e9d8ad fbf1d5 e9d8ad e9d8ad e9d8ad d4ba94 7c6251'),
      20:(42,'aa9066 e9d8ad e9d8ad e9d8ad e9d8ad e9d8ad e9d8ad e9d8ad d4ba94 aa9066 .')}
def moth_gold(p,blades,wings):
    """The blades are light itself; the skulls and the rings on the wings glow."""
    for boxes,lo in ((blades,96),(wings,150)):
        for x0,y0,x1,y1 in boxes:
            for y in range(y0,y1+1):
                for x in range(x0,x1+1):
                    c=p[x,y]
                    if not c[3] or c[0]<c[2]+28 or c[0]<lo: continue
                    l=.3*c[0]+.59*c[1]+.11*c[2]
                    if lo<100 and l<118: continue
                    p[x,y]=hx('fffbe6' if l>205 else 'ffe68a' if l>168 else 'ffc23c' if l>135 else 'e08a1c')
RAMP=['050115','120b2a','1f1542','2f2260','4a3c86','6b5eb2','988ad8','c8c0f0']
WIDE={47:8.6,48:8.8,49:8.8,50:8.5,51:8,52:7.2,53:6.2,54:5.4,55:4.9,56:4.6,57:4.6,58:4.9,59:5.4,60:6.2,61:7,62:7.6,63:8.1}
def cuirass(p,cx,left,right,keep=lambda x,y:False):
    """A woman's cuirass of dark indigo chitin: two rounded plates, a golden edge under them, a narrow waist and a golden belt."""
    for y,w in WIDE.items():
        a,b=cx-w,cx+w
        for x in range(left,right+1):
            if keep(x,y): continue
            if a-.5<=x+.5<=b+.5:
                u=(x+.5-cx)/w; rim=x+.5<a+.6 or x+.5>b-.6
                t=3.1-3.4*abs(u+.3)                                   # light falls from the left
                if y>=54: t+=(-1.5 if (y-54)%3==0 else .9 if (y-54)%3==1 else 0)       # the plates of the belly
                for s_,c0 in ((-1,cx-4.1),(1,cx+4.1)):               # the two plates of the breast
                    e=((x+.5-c0)/4.2)**2+((y+.5-49.6)/3.7)**2
                    if e<1 and y<=53: t=5.6-6.2*(((x+.5-c0+1.3)/4.4)**2+((y+.5-48.3)/4.4)**2)
                    elif e<1.32 and y<=53: t=.4
                p[x,y]=hx(RAMP[0] if rim else RAMP[max(0,min(7,round(t)))])
            elif a-1.6<=x+.5<=b+1.6: p[x,y]=hx('050101')
            else: p[x,y]=hx('472e26' if y%7 else '3a2420')
    for x in range(left,right+1):                                     # gold under the breast and round the hips
        u=(x+.5-cx)
        y=53 if abs(u)<1.5 else 54 if abs(u)<4.6 else None
        if y and abs(u)<WIDE[y]-.8 and not keep(x,y): p[x,y]=hx('ffe68a' if -3<u<-1.5 else 'efc975' if u<1 else 'c08a34')
        for y,c in ((62,'efc975'),(63,'9a6a24')):
            if abs(u)<WIDE[y]-1 and not keep(x,y): p[x,y]=hx('ffe68a' if y==62 and -4<u<-1 else c)
    k=int(cx)                                                         # a round buckle with a dark eye, like the rings on her wings
    for y,line in ((60,'. 9a6a24 9a6a24 .'),(61,'c08a34 ffe68a ffe68a c08a34'),(62,'ffe68a 1d0f1e 5a2a9c efc975'),(63,'efc975 5a2a9c 1d0f1e c08a34'),(64,'9a6a24 efc975 c08a34 9a6a24'),(65,'. 6a4418 6a4418 .')):
        put(p,{y:(k-2,line)})
def cma_kobieta_a():
    im=named('epic4-shadow-woman',0); p=im.load()
    skin(p,[(42,25,53,36)],{'e7b699':'eab087','ca967c':'cb8e71','b06e62':'b27460','9b4128':'b27460','997f64':'97653f'})
    put(p,{**MASK,21:(42,f'614634 {K} {K} d4ba94 e9d8ad d4ba94 {K} {K} {K} b8a485 614634'),22:(42,f'614634 fff6cc ffae1e {K} e9d8ad {K} fff6cc ffae1e {K} d4ba94 614634'),
           23:(42,f'614634 e08414 9a540c {K} fbf1d5 {K} e08414 9a540c {K} d4ba94 614634'),24:(42,'997f64 e9d8ad d4ba94 aa9066 e9d8ad aa9066 e9d8ad e9d8ad d4ba94 aa9066 3f2e1b'),
           25:(42,'3f2e1b aa9066 aa9066 3f2e1b d4ba94 3f2e1b aa9066 aa9066 7c6251 3f2e1b 07050d'),26:(43,'07050d b27460 eab087 97653f b27460 cb8e71 cb8e71 cb8e71 97653f 07050d'),
           27:(43,'07050d cb8e71 eab087 eab087 eab087 eab087 eab087 cb8e71 b27460 07050d'),28:(43,'07050d cb8e71 eab087 eab087 eab087 eab087 eab087 cb8e71 97653f 07050d'),
           29:(43,'07050d b27460 a81e2a d83a46 a81e2a eab087 cb8e71 cb8e71 97653f 07050d'),30:(43,'07050d 6d4939 cb8e71 c84a50 cb8e71 eab087 cb8e71 b27460 6d4939'),31:(44,'07050d 97653f eab087 eab087 cb8e71 b27460 1d0f07')})
    hair=im.copy().load(); cuirass(p,49.5,40,58,lambda x,y: y<=48 and x>=52 and hair[x,y][2]>hair[x,y][0]+12 and hair[x,y][2]>50)
    moth_gold(p,[(14,71,32,88),(50,70,69,88)],[(11,88,28,112),(74,88,88,116)]); print('crumbs',tidy(im,3)); return im
def cma_kobieta_b():
    im=named('epic4-shadow-woman',1); p=im.load()
    skin(p,[(43,22,57,35)],{'9a624d':'b27460'})
    put(p,{**MASK,18:(43,'614634 e9d8ad fbf1d5 fbf1d5 e9d8ad e9d8ad d4ba94 aa9066 7c6251'),20:(42,'aa9066 e9d8ad e9d8ad e9d8ad e9d8ad e9d8ad e9d8ad e9d8ad e9d8ad d4ba94 aa9066 .'),
           21:(42,f'614634 {K} {K} d4ba94 e9d8ad d4ba94 {K} {K} {K} {K} b8a485 07050d'),22:(42,f'614634 fff6cc ffae1e {K} e9d8ad {K} {K} fff6cc ffae1e {K} d4ba94 7c6251'),
           23:(42,f'614634 e08414 9a540c {K} fbf1d5 {K} {K} e08414 9a540c {K} d4ba94 7c6251'),24:(42,'997f64 e9d8ad d4ba94 aa9066 e9d8ad aa9066 e9d8ad e9d8ad e9d8ad d4ba94 aa9066 3f2e1b'),
           25:(42,'07050d 3f2e1b aa9066 3f2e1b d4ba94 3f2e1b aa9066 aa9066 aa9066 7c6251 3f2e1b 97653f'),26:(43,'07050d b27460 eab087 97653f b27460 cb8e71 cb8e71 cb8e71 cb8e71 b27460 97653f'),
           27:(43,'07050d cb8e71 eab087 eab087 eab087 eab087 eab087 eab087 eab087 cb8e71 97653f'),28:(43,'07050d cb8e71 eab087 eab087 eab087 eab087 eab087 eab087 cb8e71 b27460 6d4939'),
           29:(43,'07050d b27460 a81e2a d83a46 a81e2a eab087 eab087 eab087 cb8e71 97653f .'),30:(44,'07050d cb8e71 c84a50 cb8e71 eab087 eab087 cb8e71 97653f .'),31:(45,'07050d eab087 eab087 eab087 cb8e71 97653f .')})
    hair=im.copy().load(); cuirass(p,50,41,58,lambda x,y: y<=47 and x<=44 and hair[x,y][2]>hair[x,y][0]+8)
    moth_gold(p,[(13,69,34,88),(53,70,74,90)],[(8,88,28,114),(72,86,90,118)]); print('crumbs',tidy(im,3)); return im
def sexfoil(p,cx,cy,rx,ry,box,cols):
    """A small rose window on the corner of the cloak: six round lights in a golden ring, no spokes."""
    S_=6
    from PIL import ImageDraw
    big=Image.new('RGBA',(96*S_,128*S_),(0,0,0,0)); d=ImageDraw.Draw(big)
    def e(x,y,a,b,c): d.ellipse([(x-a)*S_,(y-b)*S_,(x+a)*S_,(y+b)*S_],fill=hx(c))
    e(cx,cy,rx,ry,'2a1808'); e(cx,cy,rx-.5,ry-.5,'e8c878'); e(cx,cy,rx-1.6,ry-1.6,'100a1c')
    from glass_pattern import GLASS
    for k in range(6):
        a=math.pi/3*k-math.pi/2; x,y=cx+math.cos(a)*rx*.55,cy+math.sin(a)*ry*.55; g=GLASS[cols[k%len(cols)]]
        e(x,y,rx*.235,ry*.235,g[2]); e(x-.2,y-.3,rx*.11,ry*.11,g[3])
    e(cx,cy,rx*.2,ry*.2,'f4b62e'); e(cx,cy,rx*.1,ry*.1,'fff3c0')
    q=big.resize((96,128),Image.BOX).load()
    for y in range(box[1],box[3]+1):
        for x in range(box[0],box[2]+1):
            c=q[x,y]
            if c[3]>127 and p[x,y][3]: p[x,y]=(*[min(255,int(v*255/c[3])) for v in c[:3]],255)
def witraz_a():
    from glass_pattern import rose
    man=named('epic4-cleric-glass2',0); four=named('epic4-cleric-glass2',3).load(); p=man.load()
    head=[(41,42),(41,30),(43,28),(42,22),(45,17),(53,17),(58,21),(58,28),(59,30),(59,42)]
    for y in range(0,45):           # the old rose window goes, and the flat shoulder guards with it
        for x in range(27,75):
            if p[x,y][3] and not inside(head,x+.5,y+.5) and y<(43 if x<41 or x>58 else 30): p[x,y]=(0,0,0,0)
    for y in range(33,46):          # the curved glass shoulders of the fourth drawing
        for x in list(range(28,42))+list(range(58,75)):
            c=four[x,y]
            if c[3] and not (x<33 and y<38 and c[0]>c[2]+60 and c[0]>170) and not (x>69 and y<36): 
                if not (inside(head,x+.5,y-1+.5) and p[x,y-1][3]): p[x,y-1]=c
    # his other shoulder is the same guard turned round, a little narrower, as it is farther away
    for y in range(31,47):
        for x in range(26,42):
            if p[x,y][3] and not inside(head,x+.5,y+.5) and y<45: p[x,y]=(0,0,0,0)
    src=man.copy().load(); cols=[x for x in range(59,75) if x not in (62,66,70)]
    for y in range(31,46):
        for i,x in enumerate(cols):
            c=src[x,y]; X=40-i
            if c[3] and not (p[X,y][3] and inside(head,X+.5,y+.5)): p[X,y]=c
    o=rose(49.5,28,21.8); q=o.load()
    from glass_pattern import GLASS
    pal=[hx(c)[:3] for c in ('2a1808','5a3c14','a87a2c','d8b25a','f0d890','0c1230','18245c','fff3c0','c8ecff')]+[hx(c)[:3] for g in ('ruby','blue','amber') for c in GLASS[g]]
    for y in range(128):            # every pixel of the window is one clean colour
        for x in range(96):
            c=q[x,y]
            if c[3]: q[x,y]=(*min(pal,key=lambda k:sum((k[i]-c[i])**2 for i in range(3))),255)
    o.alpha_composite(man); man=o; p=man.load()
    H={'b0976c':'eab087','c79375':'eab087','bda47b':'eab087','9b7f53':'cb8e71','7d6744':'b27460','664e30':'97653f','47331d':'6d4939','8f4c48':'b27460','a39889':'cb8e71'}
    skin(p,[(17,51,23,57),(73,57,85,64)],H)
    B,D,N='26130a','47331d','5e452a'
    put(p,{22:(44,f'{D} 97653f cb8e71 cb8e71 cb8e71 cb8e71 cb8e71 97653f {D}'),23:(44,f'{B} b27460 eab087 eab087 eab087 eab087 eab087 cb8e71 {D}'),
           24:(44,f'{B} cb8e71 eab087 eab087 eab087 eab087 eab087 eab087 b27460 {B}'),25:(44,f'{B} {B} {B} cb8e71 eab087 {B} {B} {B} b27460 {B}'),
           26:(44,f'{B} fff6cc f0a010 97653f eab087 6d4939 fff6cc f0a010 97653f {B}'),27:(44,f'{B} eab087 cb8e71 cb8e71 eab087 b27460 eab087 eab087 cb8e71 {D}'),
           28:(44,f'{B} cb8e71 eab087 eab087 eab087 b27460 eab087 eab087 cb8e71 {D}'),29:(44,f'{B} b27460 cb8e71 97653f cb8e71 97653f cb8e71 cb8e71 b27460 {D}'),
           30:(44,f'{B} {D} {N} {N} {N} {N} {D} b27460 {D} {B}'),31:(44,f'{B} {B} {N} a4564a a4564a {N} {D} {D} {B}'),32:(45,f'{B} {D} {N} {N} {D} {D} {B}'),33:(45,f'{B} {B} {D} {D} {B} {B}')})
    # white light goes into the crystal and comes out in all its colours
    bow=['ff5a50','ff8a34','ffd23c','a8e048','3cd890','38b8f4','4a78f4','8a5ae8']
    for y in range(17,27):
        xs=[x for x in range(13,23) if p[x,y][3] and max(p[x,y][:3])>60]
        for x in xs:
            if x>=(xs[0]+xs[-1])/2+.5 and x<xs[-1]: p[x,y]=hx(bow[max(0,min(7,y-18+(x-xs[-1])//2+1))])
            elif x<=xs[0]+2 and x>xs[0]: p[x,y]=hx('ffffff' if (x+y)%3 else 'dff6ff')
    # the long panel in front is glass too: three great panes between lead lines, lit from inside
    from glass_pattern import GLASS
    panel=[(41.5,68),(55,68),(55,99),(48.6,107.5),(41.5,99)]; pts={(x,y) for y in range(66,109) for x in range(40,57) if inside(panel,x+.5,y+.5) and p[x,y][3]}
    def pane(x,y):                                                   # a pointed window: a crest, two tall panes with a lozenge between them, a foot
        u,v=x+.5-48.5,y+.5
        if v+abs(u)*.8<77.5: return 0,'amber',48.2,73,1.5,2.6
        if abs(u)/2.9+abs(v-88)/6.2<1: return 3,'emerald',48.2,87,.9,3
        if v-abs(u)*.9>98: return 4,'amber',48.3,102,1.1,2.6
        return (1,'blue',45.2,85,.95,7.5) if u<0 else (2,'ruby',51.4,85,.95,7.5)
    for x,y in pts:
        if not all((x+i,y+j) in pts for i in (-1,0,1) for j in (-1,0,1)): p[x,y]=hx('f0d890' if x<48 else 'c89a44'); continue        # its golden edge
        k,col,cx,cy,rx,ry=pane(x,y); g=GLASS[col]
        if any((x+i,y+j) in pts and pane(x+i,y+j)[0]!=k for i,j in ((0,1),(1,0))): p[x,y]=hx('140c10'); continue
        d=((x+.5-cx)/rx)**2+((y+.5-cy)/ry)**2; p[x,y]=hx(g[3] if d<.8 else g[2] if d<3.2 or (x*5+y*3)%11==0 else g[1])
    for y in range(41,50):          # and a lozenge of blue glass shines on his breast
        for x in range(43,54):
            d=abs(x+.5-48.5)/4.4+abs(y+.5-45.5)/4.4
            if d<1.28 and p[x,y][3]: p[x,y]=hx('8a6420' if d>1.02 else 'f4d070' if d>.82 else GLASS['blue'][1] if d>.62 else GLASS['blue'][2] if d>.34 else GLASS['blue'][3])
    sexfoil(p,86,104,7.4,8.4,(77,95,94,113),('ruby','blue')); sexfoil(p,8.6,102.5,5.4,8.2,(2,93,13,112),('ruby','blue'))
    print('crumbs',tidy(man,3)); return man
if __name__=='__main__':
    for n in sys.argv[1:]:
        im=globals()[n](); b=im.getbbox()
        if b[0]<1 or b[2]>95 or b[1]<1 or b[3]>127: m=Image.new('RGBA',im.size,(0,0,0,0)); m.paste(im,((1 if b[0]<1 else -1 if b[2]>95 else 0),(1 if b[1]<1 else -1 if b[3]>127 else 0))); im=m
        f.give(n[:-2].replace('_','-')+'-'+n[-1].upper(),im)
