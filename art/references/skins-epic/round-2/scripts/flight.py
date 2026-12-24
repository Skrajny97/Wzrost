# flight.py: „Ptak z Wyraju” on the road and in the saddle, with the scene's own land and path behind him (three film pixels to one of the game)
import math, random, sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art2','/tmp/claude-0/s/948221237035/scratchpad/skins/art']
import numpy as np
import bird as b
import ride as horse   # the horse's pictures, its saddle and its hooves
from bird import Board, Down, N, TAU, feather, pulse, print_eye
VW,VH=260,192
SPEED=4
rad=math.radians
def fan(n, root, spread, longs, count, waves, wide=4.4, turns=4, lag=0.0):
    """The feathers of the cloak: (tip, glow, sag, width) from the outer one to the inner; `spread`: the angles from straight down, `waves`: how they sway."""
    out=[]
    for i in range(count):
        k=i/(count-1); a=spread[0]+(spread[1]-spread[0])*k; long=longs[0]+(longs[1]-longs[0])*k
        a+=waves[0]*math.sin(TAU*(waves[1]*n/N)-i*.62-lag); long+=1.6*math.sin(TAU*(waves[1]*n/N)-i*.9)
        tip=(root[0]-math.sin(rad(a))*long,root[1]+math.cos(rad(a))*long)
        out.append((tip,pulse(turns*n/N-i*.075-lag),waves[2]*math.sin(TAU*(waves[1]*n/N)-i*.62-1.1-lag),wide))
    return out
# ---- on foot: 24 pictures of the film to a whole step of both legs
LEFT,TOP=106,192-28-128
def swing(n): return .5+.5*math.cos(TAU*(2*n/24)-.5)
def train(n):
    root=(46,66); return root,fan(n,root,(70,50),(66,58),3,(5.5,12,6),3.6,lag=.5)
def cloak(n):
    s=swing(n); root=(53,40); return root,fan(n,root,(33+17*s,-1+6*s),(70,60),8,(2.4,12,4.5),4.4)
def tips_afoot(n): return [t for t,*_ in cloak(n)[1]][:6]+[t for t,*_ in train(n)[1]]
DOWN=Down(5,60,(26,42))
STEP_AT=[(k*12,84 if k%2==0 else 83,k%2) for k in range(N//12)]
def afoot(n):
    bd=Board(VW,VH,LEFT,TOP); k=(n//3)%8; lift=b.TOPS[k]
    for at,x,far in STEP_AT:
        age=(n-at)%N; print_eye(bd,x-SPEED*age,123-(4 if far else 0)+1,age)
    DOWN.draw(bd,n,tips_afoot,SPEED)
    root,L=train(n)
    for tip,glow,sag,w in L: feather(bd,root,tip,w,glow,sag,shade=.12)
    bd.paste(b.LINING[k])
    root,L=cloak(n)
    for i,(tip,glow,sag,w) in enumerate(reversed(L)): feather(bd,root,tip,w,glow,sag,shade=.22*(1-i/7))
    b.quiver(bd,55,34+lift,n); b.bow(bd,58,14+lift)
    bd.paste(b.STEPS[k][0])
    glint(bd,71,25+lift,n)
    return bd.px,0.0
def glint(bd,x,y,n):
    """The burning eye of the mask, and a short golden streak that it leaves in the air."""
    q=n%16
    bd.dot(x,y,b.WHITE); bd.dot(x+1,y,b.hx('ffc928') if q<10 else b.GOLD)
    if n%64<4:
        for d in range(1,6-(n%64)): bd.dot(x-d-1,y,b.GOLD); bd.dot(x+d+1,y,b.GOLD)
        for d in (1,2): bd.dot(x,y-d,b.WHITE); bd.dot(x,y+d,b.WHITE)
# ---- in the saddle
HX,HY=VW-139-6,VH-18-119
SEAT=(42,67)
def saddle(n):
    sx,sy=horse.HORSE['seats'][n%24]; return HX+sx-SEAT[0],HY+sy-SEAT[1]
def cloak_ride(n):
    root=(33,42); return root,fan(n,root,(74,20),(62,48),7,(4.2,16,6),4.2,lag=.2)
def tips_ride(n):
    x,y=saddle(n); return [(t[0]+x,t[1]+y) for t,*_ in cloak_ride(n)[1]]
DOWN_RIDE=Down(9,66,(28,46))
def riding(n):
    x,y=saddle(n); ground=HY+horse.SOLE
    bd=Board(VW,VH)
    for lap in range(N//24):
        for j,(k,hx) in enumerate(horse.STAMPS):
            age=(n-lap*24-k)%N; print_eye(bd,HX+hx-SPEED*age,ground+(0 if j%2 else -2),age,life=34,big=.8)
    DOWN_RIDE.draw(bd,n,tips_ride,SPEED)
    step=horse.STEPS[n%24]; bd.paste(step.astype(np.int32),HX,HY)
    bd.ox,bd.oy=x,y
    bd.paste(b.RLINING)
    root,L=cloak_ride(n)
    for i,(tip,glow,sag,w) in enumerate(reversed(L)): feather(bd,root,tip,w,glow,sag,shade=.2*(1-i/6))
    b.quiver(bd,35,36,n); b.bow(bd,38,17,54)
    bd.paste(b.RIDER[0]); glint(bd,46,30,n)
    return bd.px,0.0
if __name__=='__main__':
    from PIL import Image
    import scene
    land=sys.argv[1]; frames=[tuple(a.split(':')) for a in sys.argv[2:]]; wide,road=scene.strips(land); K=3
    W=Image.new('RGB',(2*(VW*K+6),((len(frames)+1)//2)*(VH*K+6)),(200,0,200))
    for i,(kind,n) in enumerate(frames): W.paste(Image.fromarray(scene.picture(int(n),wide,road,afoot if kind=='w' else riding)),((i%2)*(VW*K+6),(i//2)*(VH*K+6)))
    W.save('/tmp/claude-0/s/948221237035/scratchpad/skins/art2/view.png'); print(W.size)
