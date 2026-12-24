# icon.py: the accepted portrait of „Ptak z Wyraju” (lucznik2-A) alive: the tail sways feather by feather, its eyes light in a wave, the arrow burns
import math, random, sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art2','/tmp/claude-0/s/948221237035/scratchpad/skins/art']
import numpy as np
from PIL import Image
import bird as b
from bird import N, TAU, Board, Down, mix, pulse, hx, WHITE, GOLD, GREEN
SRC=np.array(Image.open(b.S+'skins/ocena2/lucznik2-A-gra.png').convert('RGBA')).astype(np.int32)
H,W=SRC.shape[:2]; YY,XX=np.mgrid[0:H,0:W]; R,G,B_=SRC[...,0],SRC[...,1],SRC[...,2]; SOLID=SRC[...,3]>0
def inside(poly):
    from PIL import ImageDraw
    m=Image.new('L',(W,H),0); ImageDraw.Draw(m).polygon(poly,fill=255); return np.array(m)>0
warm=(R>B_+12)&(R>G); violet=SOLID&(B_>150)&(B_>G+55)
light=SOLID&(G>175)&(G>R+4)&(B_>120)
arrow=light&inside([(8,16),(16,16),(38,58),(38,64),(30,64),(18,38)])
gold=SOLID&(R>120)&(R>B_+34)&(G>70)
bow=SOLID&(XX>=70)&(XX<=80)&~violet&((R>B_+8)|((R<14)&(G<14)&(B_<16)))
FANS=[]
left=SOLID&inside([(41,50),(33,56),(2,76),(2,92),(14,102),(26,110),(36,110),(35,86),(36,72),(40,60)])&~arrow&~((YY<63)&(XX>=20)&(warm|((R+G+B_)<60)))
right=SOLID&inside([(68,56),(80,62),(95,80),(95,92),(84,106),(68,110),(67,96),(66,84),(64,72)])&~bow&~(gold&(XX<70))
for mask,root in ((left,(44,54)),(right,(56,56))): FANS.append((mask,root))
hair=SOLID&inside([(22,14),(40,11),(46,12),(47,18),(45,30),(38,34),(22,34)])&~gold&(G<190)
hair&=~((YY>=29)&(B_>R+12))
STILL=SRC.copy()
for m in (left,right,hair,arrow): STILL[m]=0
# the hidden part of the right fan under the bow is guessed from its neighbours
FILL=SRC.copy()
for y in range(56,112):
    known=[x for x in range(62,96) if right[y,x]]
    for x in range(66,84):
        if not right[y,x] and known and min(known)<x<max(known): FILL[y,x]=SRC[y,min(known,key=lambda q:(abs(q-x),q))]
RIGHT_ALL=right|((FILL[...,3]>0)&(XX>=66)&(XX<84)&(YY>=56)&(YY<112)&bow)
def groups(mask,least):
    seen=np.zeros_like(mask); out=[]
    for y0,x0 in zip(*np.nonzero(mask)):
        if seen[y0,x0]: continue
        g,todo=[],[(y0,x0)]; seen[y0,x0]=True
        while todo:
            y,x=todo.pop(); g.append((x,y))
            for a in (-1,0,1):
                for c in (-1,0,1):
                    q=(y+a,x+c)
                    if 0<=q[0]<H and 0<=q[1]<W and mask[q] and not seen[q]: seen[q]=True; todo.append(q)
        if len(g)>=least: out.append((sum(x for x,_ in g)/len(g),sum(y for _,y in g)/len(g),len(g)))
    return out
EYES=[e for e in groups(violet,3) if (e[0]<37 or e[0]>66) or e[1]>84]
EYES.sort(key=lambda e:math.atan2(e[0]-49,max(1,e[1]-52)))
def sway(root,x,y,n):
    """How far a feather turns about its root there: the tips more, each a little after the one before it."""
    dx,dy=x-root[0],y-root[1]; r=math.hypot(dx,dy); a=math.atan2(dx,dy)
    return rad(2.6)*min(1,r/46)**1.3*math.sin(TAU*3*n/N-r*.045+a*1.4)
rad=math.radians
def turned(mask,root,pic,n):
    out=np.zeros_like(SRC); ys,xs=np.nonzero(mask)
    for y in range(max(0,ys.min()-3),min(H,ys.max()+4)):
        for x in range(max(0,xs.min()-3),min(W,xs.max()+4)):
            t=sway(root,x,y,n); c,s=math.cos(t),math.sin(t); dx,dy=x-root[0],y-root[1]
            sx,sy=round(root[0]+dx*c-dy*s),round(root[1]+dx*s+dy*c)
            if 0<=sx<W and 0<=sy<H and mask[sy,sx]: out[y,x]=pic[sy,sx]
    near=mask&((np.hypot(XX-root[0],YY-root[1])<22)|(XX>30)&(XX<71))&(out[...,3]==0); out[near]=pic[near]
    return out
ARROW=sorted(((x*.5+y*.87),x,y) for y,x in zip(*np.nonzero(arrow)))
A0,A1=ARROW[0][0],ARROW[-1][0]
TIP=max(((y,x) for _,x,y in ARROW))
GLINTS=[(50,21)]   # the near eye of the mask
DOWN=Down(31,30,(40,64))
def tips(n): return [(e[0],e[1]) for e in EYES if e[2]>=6 and (e[0]<34 or e[0]>76)]
def figure(n):
    bd=Board(W,H); lift=1 if math.sin(TAU*3*n/N)>0 else 0
    bd.paste(turned(left,FANS[0][1],SRC,n)); bd.paste(turned(RIGHT_ALL,FANS[1][1],FILL,n))
    pic=STILL.copy()
    if lift: pic[:57]=STILL[1:58]
    # the hair: strands that wave, more the further they fly
    for y in range(10,38):
        for x in range(20,48):
            amp=min(1.5,max(0,(47-x)/13)); d=round(amp*math.sin(TAU*6*n/N+x*.3)); sy=y-d
            if hair[sy,x]: bd.dot(x,y-lift,SRC[sy,x,:3])
    bd.paste(pic)
    # no pinhole may show the ground between his legs, his coat and the cloak
    p=bd.px
    for y in range(44,111):
        for x in range(30,73):
            if p[y,x,3]: continue
            for a,c in (((0,-1),(0,1)),((-1,0),(1,0)),((0,-1),(0,2)),((0,-2),(0,1))):
                u,v=p[y+a[0],x+a[1]],p[y+c[0],x+c[1]]
                if u[3] and v[3]: p[y,x]=u if u[:3].sum()<v[:3].sum() else v; break
    # a light that runs over the eyes of the tail, one after another
    for i,(ex,ey,size) in enumerate(EYES):
        g=pulse(3*n/N-i*.05,.26)
        if g<=.05: continue
        side=0 if ex<49 else 1; root=FANS[side][1]
        if ex<37 or ex>66: t=-sway(root,ex,ey,n); dx,dy=ex-root[0],ey-root[1]; x,y=root[0]+dx*math.cos(t)-dy*math.sin(t),root[1]+dx*math.sin(t)+dy*math.cos(t)
        else: x,y=ex,ey
        far=2.4+math.sqrt(size)*.62; x0,y0=round(x),round(y)
        for q in range(-5,6):
            for p in range(-5,6):
                d=math.hypot(p,q); X,Y=x0+p,y0+q
                if d>far or not (0<=X<W and 0<=Y<H) or not bd.px[Y,X,3] or bow[Y,X] or (36<X<67 and Y<84): continue
                c=tuple(int(v) for v in bd.px[Y,X,:3])
                if sum(c)<110: continue
                to=hx('b79cff') if c[2]>c[1]+40 else WHITE if c[0]>c[2]+20 else hx('a8ffe0')
                bd.px[Y,X,:3]=mix(c,to,g*(.86 if d<far*.7 else .55))
        if g>.8 and size>=9:
            for d in (round(far)+1,round(far)+2):
                for a,c in ((d,0),(-d,0),(0,d),(0,-d)):
                    X,Y=x0+a,y0+c
                    if 0<=X<W and 0<=Y<H and not bow[Y,X] and not (36<X<67): bd.dot(X,Y,WHITE if d==round(far)+1 else GREEN)
    # the arrow of light: a white pulse runs down it and sparks fall from its point
    head=A0+(A1-A0+14)*((6*n/N)%1)-7
    for at,x,y in ARROW:
        k=math.exp(-((at-head)/4.5)**2); beat=.5+.5*math.sin(TAU*8*n/N+at*.4); c=tuple(int(v) for v in SRC[y,x,:3])
        bd.dot(x,y-lift,mix(mix(c,hx('5fe0b0'),.25*beat),(255,255,255),k))
        if k>.6:
            for a,q in ((1,-1),(-1,1)):
                X,Y=x+a,y+q-lift
                if 0<=X<W and 0<=Y<H and not bd.px[Y,X,3]: bd.dot(X,Y,hx('6bdaa5'))
    for k in range(7):
        r=random.Random(k*13+1); life=20; age=(n*1+k*N//7+r.randrange(9))%(N//4)
        if age<life:
            x=TIP[1]+r.uniform(-1.2,1.2)*age*.35; y=TIP[0]-lift+1+age*.32+.018*age*age
            if y<84: bd.dot(round(x),round(y),WHITE if age<4 else GREEN if age<12 else hx('2f8f7a'))
    # a gleam along the bowstring, and the eyes of the mask
    y=round(12+100*((4*n/N)%1))
    for d,c in ((0,(255,255,255)),(1,WHITE),(2,GOLD),(-1,GOLD)):
        if 13<=y-d<=106 and bd.px[y-d,72,3]: bd.dot(72,y-d,c)
    for x,y in GLINTS:
        beat=.5+.5*math.sin(TAU*9*n/N); bd.dot(x,y-lift,mix(WHITE,(255,255,255),beat)); bd.dot(x-1,y-lift,mix(hx('ffb52a'),GOLD,beat)); bd.dot(55,y-lift,mix(hx('ffb52a'),GOLD,beat))
        if n%96<3:
            for d in range(1,4-n%96): bd.dot(x-d,y-lift,GOLD); bd.dot(x+d,y-lift,GOLD)
    # glowing down out of the feathers; it never crosses his body
    for born,which,off,fall,phase,life,_ in DOWN.bits:
        age=(n-born)%N
        if age>=life: continue
        T=tips(n); tx,ty=T[which%len(T)]; p=age/life; way=-1 if tx<48 else 1
        x=tx+way*(2+age*.10)+math.sin(phase+age*.16)*2.4; y=ty+off+fall*age*1.25
        if 34<x<68 or y>122: continue
        c=WHITE if p<.2 else GOLD if p<.4 else GREEN if p<.7 else hx('3f9f9a') if p<.88 else hx('24606a')
        bd.dot(x,y,c); 
        if p<.75: bd.dot(round(x)+1,round(y)-1,mix(c,GREEN,.4))
        if p<.35: bd.dot(round(x)-1,round(y)+1,mix(c,GREEN,.5))
    return bd.px
def picture(n,back):
    px=figure(n); out=back.copy(); on=px[...,3]>0; out[on]=px[...,:3][on]; return out.astype(np.uint8)
if __name__=='__main__':
    names,frames=sys.argv[1].split(','),list(map(int,sys.argv[2].split(','))); z=int(sys.argv[3]) if len(sys.argv)>3 else 5
    print('eyes',len(EYES),'arrow',len(ARROW),'tip',TIP,'glints',GLINTS)
    O=Image.new('RGB',(len(frames)*(96*z+6),len(names)*(128*z+6)),(200,0,200))
    for j,name in enumerate(names):
        back=np.array(Image.open(f'{b.A}cosmetics/{name}.png').convert('RGB')).astype(np.int32)
        for k,n in enumerate(frames): O.paste(Image.fromarray(picture(n,back)).resize((96*z,128*z),0),(k*(96*z+6),j*(128*z+6)))
    O.save('/tmp/claude-0/s/948221237035/scratchpad/skins/art2/view.png'); print(O.size)
