# riders5.py: the hunter's two riders on the large box (96 x 104, saddle at 42, 67): head and skull of his walk made smaller by whole rows and columns,
# the walk's scales with the ember on the edges of the plates, the wings folded behind the saddle and ending above the foot
import sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art2','/tmp/claude-0/s/948221237035/scratchpad/skins/art3','/tmp/claude-0/s/948221237035/scratchpad/skins/walk']
from PIL import Image
from finish import hx, put
from finish3 import inside, tidy
import clean4 as c4
from start5 import skull
CL=(0,0,0,0); N4=((1,0),(-1,0),(0,1),(0,-1)); RED=['2e0a0c','3b1516','502120','592121','6f302d','763128','86342c']
def less(P,cols,rows):
    """Points of a drawing without the rows and columns that repeat their neighbours."""
    xs=sorted({x for x,_ in P}); ys=sorted({y for _,y in P}); X={}; Y={}; i=0
    for x in range(xs[0],xs[-1]+1):
        if x not in cols: X[x]=i; i+=1
    i=0
    for y in range(ys[0],ys[-1]+1):
        if y not in rows: Y[y]=i; i+=1
    return {(X[x],Y[y]):c for (x,y),c in P.items() if x in X and y in Y},X,Y
def scales(p,poly,light=3.4,fall=.0,seed=0):
    """The scales of the drawing itself, in the reds of the walk: its light and dark kept, but softer, its loose sparks gone."""
    L=lambda x,y:(lambda c:54 if c[0]>190 else .3*c[0]+.59*c[1]+.11*c[2])(OLD[x,y]) if OLD[x,y][3] else 14
    xs=[a for a,_ in poly]; ys=[b for _,b in poly]
    for y in range(int(min(ys)),int(max(ys))+1):
        for x in range(int(min(xs)),int(max(xs))+1):
            if not inside(poly,x+.5,y+.5): continue
            near=sum(L(x+a,y+b) for a,b in N4)/4; v=.8*L(x,y)+.2*near; t=light-2.2+v/15+(.5 if (x+y+seed)%2 else -.5)-(.7 if (x-y+seed)%4==0 else 0)-fall*(y-min(ys)); p[x,y]=hx(RED[max(0,min(6,int(round(t))))])
def ember(p,dots):
    for c,L in dots.items():
        for q in L: p[q]=hx(c)
def body():
    im=Image.open('baked5/skin-epic-archer-male-1-clean.png').convert('RGBA'); p=im.load()
    for y in range(20,52):            # the drawn head, skull and chest go
        for x in range(30,54):
            if x>=(40 if y<34 else 33): p[x,y]=CL
    for y in range(34,58):
        for x in range(38,51):
            if y>=38 or x<46: p[x,y]=hx('060201')
    # chest, shoulder plate, elbow, forearm
    scales(p,[(43,38),(49,38),(50,41),(50,50),(43,50)],3.7); scales(p,[(38.9,44),(46,44),(46.4,49),(44,51),(39.6,50.6)],3.4,0,1)
    put(p,{51:(39,'060201 060201 1b1816 221d1c 221d1c 0c0202'),52:(39,'060201 1b1816 2a2422 353433 2a2422 0c0202'),53:(39,'060201 1b1816 2a2422 2a2422 1b1816 0c0202'),54:(40,'0c0202 1b1816 1b1816 0c0202 060201'),55:(40,'060201 060201 060201 060201 060201 060201 060201 060201 060201 060201 060201 060201 060201')})
    scales(p,[(44.9,51),(53,51),(53,55),(44.9,55)],3.7); put(p,{50:(44,'060201 060201 060201 060201 060201 060201 060201 060201 060201')})
    ember(p,{'d35a30':[(48,40),(48,41),(48,42),(48,44),(48,47),(48,48),(45,40),(46,40),(47,40),(44,45),(46,45),(47,45),(41,49),(42,50),(43,50),(46,54),(47,54),(48,54),(50,54)],'e2692d':[(48,43),(48,45),(48,46),(48,49),(45,45),(42,49),(49,54)],'c85028':[(43,49),(44,49),(45,48),(45,54),(51,54),(52,53),(52,52),(52,51)],'b14229':[(44,39),(40,48),(41,48),(45,53)]})
    for y in range(39,51): p[50,y]=hx('060201')
    # skirt plate with the ember along its edge, black cloth on the thigh, the front plate lying over it
    plate=[(37.6,61),(48,61),(48,69),(46.6,72),(45,75),(43.6,75),(41,72.6),(38.4,69.6)]
    scales(p,plate,3.3,.06,1)
    ember(p,{'d35a30':[(47,62),(47,64),(47,65),(47,67),(47,68),(46,69),(46,70),(45,72),(44,73),(44,74),(42,73),(41,71)],'e2692d':[(47,63),(47,66),(46,71),(45,73),(43,74)],'c85028':[(40,70),(39,69),(42,72),(43,73)]})
    CLOTH=['0e0604','1b1816','221d1c','2a2422','353433','42403f']
    for y in range(61,71):
        for x in range(50,61):
            c=p[x,y]
            if c[3] and max(c[:3])>14: p[x,y]=hx(CLOTH[max(1,min(5,int(4.6-(y-62)*.55-(abs(x-55)*.12)+((x+y)%2)*.4)))])
    scales(p,[(50,62),(54.6,62),(56.6,64),(55.4,66.8),(50,66.8)],3.6); ember(p,{'d35a30':[(50,66),(51,66),(53,66),(54,66),(56,64),(55,63)],'e2692d':[(52,66),(55,65)]})
    # knee and boot: the walk's red scales, no ember there
    for poly,l in (([(59.6,65),(62.4,65),(64,68),(63.4,71.6),(60.4,71.6)],4.2),([(57,71),(61.6,71),(61,78),(61,83),(57.6,83.6)],3.3),([(57.4,83),(61.6,83),(65,85.4),(67.8,87.4),(67.8,88),(57.4,88)],3.2)):
        q={(x,y) for y in range(64,89) for x in range(55,69) if p[x,y][3] and max(p[x,y][:3])>14 and inside(poly,x+.5,y+.5)}; old={k:p[k] for k in q}
        scales(p,poly,l,.02,1)
        for y in range(64,89):
            for x in range(55,69):
                if inside(poly,x+.5,y+.5) and (x,y) not in q: p[x,y]=OLD[x,y]
    return im
OLD=Image.open('baked5/skin-epic-archer-male-1-clean.png').convert('RGBA').load()
def wings(im,n):
    """The folded wings: the first ones from their own drawing, the second from the other; rows left out until they end above the foot."""
    src=Image.open(f'baked5/skin-epic-archer-male-{n}-clean.png').convert('RGBA').load(); p=im.load()
    edge=(lambda y:39 if y<34 else 34 if y<50 else 37 if y<62 else 35.9) if n==1 else (lambda y:35 if y<36 else 34 if y<50 else 35 if y<72 else 37)
    drop={1:(52,55,58,61,64,67,70),2:(54,58,62,66,69)}[n]; dx=0 if n==1 else 1; dy=0
    for y in range(18,96):
        for x in range(6,40):
            if x<(40 if y<34 else 38 if y<62 else 37): p[x,y]=CL
    Y=18
    for y in range(18,96):
        if y in drop: continue
        for x in range(14,40):
            c=src[x,y]
            if c[3] and x+.5<=edge(y):
                if 27<y<52 and x>=(30 if n==1 else 33) and max(c[:3])-min(c[:3])<90 and c[1]>40: c=hx('22080b' if (x+y)%3 else '2e0a0c')     # nothing of the drawn skull stays
                lean=round(max(0,(Y-32)/50)**1.25*8) if n==2 else 0
                p[x+dx-lean,Y+dy]=c
                if lean and x+1.5>edge(y) and Y<70:      # the inner side of the wings shows between them and his back
                    for j in range(x+dx-lean+1,39 if Y<62 else 37): p[j,Y+dy]=hx('060201' if j==x+dx-lean+1 or Y==69 else '2e0a0c' if (j-Y//3)%4==0 else '22080b')
        Y+=1
def head(p,ex,ey):
    s,pts=c4.head('hunter'); P,X,Y=less({(x,y):c for x,y,c in pts},(63,66,69,74),(18,21,24,30,35,37)); ox,oy=ex-X[71],ey-Y[27]
    for (x,y),c in P.items(): p[x+ox,y+oy]=c
BONE=['....kabbbk....','..kabbbbbbk...','.kabbbbbbbak..','.kakkrbbbbbk..','.kdkoqobbdbak.','.kadkrkabdbak.','..kabddabbbbk.','..kdaadbabbBk.','...kdkdabdabbk','...kadkdabbbbk','....kadkdabkbk','.....kadkdabbk','......kdadkddk','.......kkkkkk.']
HORN={(-3,-8):'352e29',(-3,-7):'413a3b',(-2,-7):'352e29',(-2,-6):'4f453e',(-1,-6):'2a2422',(-1,-5):'4f453e',(0,-5):'352e29',(0,-4):'4f453e',(1,-4):'413a3b',(1,-3):'6c5b53',(2,-3):'352e29',(2,-2):'6c5b53',(3,-2):'4f453e',(3,-1):'6c5b53',(4,-1):'4f453e',
      (6,-7):'352e29',(6,-6):'413a3b',(6,-5):'352e29',(7,-5):'4f453e',(7,-4):'352e29',(7,-3):'4f453e',(8,-3):'413a3b',(7,-2):'413a3b',(8,-2):'4f453e',(8,-1):'6c5b53'}
def bones(p,x0,y0):
    INK={'k':'060201','a':'997f64','b':'c8b091','B':'dccdb1','d':'6c5b53','r':'a8341a','o':'ff8a1e','q':'ffd266'}
    for (x,y),c in HORN.items():
        for a,b in N4:
            if (x+a,y+b) not in HORN and y+b<0 and (p[x0+x+a,y0+y+b][3]): p[x0+x+a,y0+y+b]=hx('060201')
    for (x,y),c in HORN.items(): p[x0+x,y0+y]=hx(c)
    for j,row in enumerate(BONE):
        for i,ch in enumerate(row):
            if ch!='.': p[x0+i,y0+j]=hx(INK[ch])
def finish(n):
    im=body(); p=im.load(); wings(im,n)
    for y in range(34,52):            # the dark behind the shoulder, between wing and body
        for x in range(33,46):
            if not p[x,y][3]: p[x,y]=hx('22080b' if x<38 else '060201')
    put(p,{37:(43,'060201 3b1516 482a29 3b1516 060201'),38:(43,'060201 482a29 592121 592121 3b1516 060201')})
    bones(p,32,35); head(p,46,32)
    for x in range(39,46):            # the collar under the hair, not a strip of skin
        for y in (33,34,35):
            if '%02x%02x%02x'%p[x,y][:3] in ('97653f','6d4939','b27460') and x<44: p[x,y]=hx('2c1b16')
    put(p,{55:(44,'060201 2e0a0c 3b1516 502120 3b1516 060201'),56:(44,'060201 060201 2e0a0c 3b1516 060201 060201')})
    if n==2:                          # the big claw of the drawing is made slender
        P=[(x,y) for y in range(70,84) for x in range(18,34) if p[x,y][3] and min(p[x,y][:3])>85]
        for x,y in P:
            if (x+1,y) in P and (x-1,y) not in P and (x,y+1) in P: p[x,y]=hx('060201')
    print('crumbs',tidy(im,3)); return im
if __name__=='__main__':
    for n in (1,2): im=finish(n); im.save(f'rider-hunter{n}.png'); print(n,im.size,im.getbbox(),'half clear',sum(im.getchannel('A').histogram()[1:255]))
