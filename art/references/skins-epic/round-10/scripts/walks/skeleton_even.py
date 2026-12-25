# skeleton_even.py: the walk of the grey mannequin (tools/walk-skeleton.py: the same limbs, the same height, the same reach of arms and legs) with even in-between poses:
# the planted foot goes back in equal steps, the hands swing like a pendulum, the body rises and falls the same way in both halves and never moves sideways
import json,math
S=128; HX,HY=60.0,69.6; THIGH,SHIN,UPPER,FORE,TORSO=26,25,19,17,32; STEP=28/3
ANKLE=[(76.5,117.2),(76.5-STEP,118.0),(76.5-2*STEP,118.0),(76.5-3*STEP,116.6),(34.0,110.4),(44.5,111.4),(59.0,111.0),(70.5,114.4)]     # stance 1-4, swing 5-8
DY=[0,-1,-2,-1]*2
cos8=lambda k:math.cos(math.pi*k/4)
def point(x,y,a,l): a=math.radians(a); return x+l*math.sin(a),y+l*math.cos(a)
def knee(h,a):
    """The knee bends forward."""
    dx,dy=a[0]-h[0],a[1]-h[1]; d=min(math.hypot(dx,dy),THIGH+SHIN-.05); t=math.acos((THIGH**2+d*d-SHIN**2)/(2*THIGH*d)); b=math.atan2(dx,dy)+t
    return h[0]+THIGH*math.sin(b),h[1]+THIGH*math.cos(b)
BACK,MID,FRONT=(-30,-14),(-3,15),(28,55)
def angles(t):
    a,b,u=(BACK,MID,t*2) if t<.5 else (MID,FRONT,t*2-1); return tuple(p+(q-p)*u for p,q in zip(a,b))
def arm(sx,sy,k):
    """Hand on a cosine between its two ends."""
    f=lambda t:point(*point(sx,sy,angles(t)[0],UPPER),angles(t)[1],FORE)[0]; x0,x1=f(0),f(1); want=(x0+x1)/2-(x1-x0)/2*cos8(k); lo,hi=0,1
    for _ in range(40):
        m=(lo+hi)/2; lo,hi=(m,hi) if f(m)<want else (lo,m)
    e=point(sx,sy,angles(lo)[0],UPPER); return e,point(*e,angles(lo)[1],FORE)
def pose(k,shoulder=1.6):
    dy=DY[k]; h=(HX,HY+dy); neck=point(*h,176,TORSO); head=(neck[0]+2,neck[1]-9); s=(neck[0]-1,neck[1]+5); n=(s[0]-shoulder*cos8(k),s[1]); f=(s[0]+2+shoulder*cos8(k),s[1])
    ne,nw=arm(*n,k); fe,fw=arm(*f,k+4); na=ANKLE[k]; fa=(ANKLE[(k+4)%8][0]+1,ANKLE[(k+4)%8][1]); fh=(h[0]+1,h[1])
    J=[('NOSE',(head[0]+9,head[1]+2),1),('NECK',neck,1),('RIGHT EYE',(head[0]+4,head[1]-1),1),('LEFT EYE',(head[0]+5,head[1]-1),0),('RIGHT EAR',(head[0]-2,head[1]),1),('LEFT EAR',(head[0]-1,head[1]),0),
       ('RIGHT SHOULDER',n,2),('RIGHT ELBOW',ne,2),('RIGHT ARM',nw,2),('LEFT SHOULDER',f,0),('LEFT ELBOW',fe,0),('LEFT ARM',fw,0),('RIGHT HIP',h,2),('RIGHT KNEE',knee(h,na),2),('RIGHT LEG',na,2),('LEFT HIP',fh,0),('LEFT KNEE',knee(fh,fa),0),('LEFT LEG',fa,0)]
    return [{'label':l,'x':round(x/S,4),'y':round(y/S,4),'z_index':z} for l,(x,y),z in J]
FRAMES=[pose(k) for k in range(8)]
if __name__=='__main__':
    from PIL import Image,ImageDraw
    P=[{q['label']:(q['x']*S,q['y']*S) for q in f} for f in FRAMES]
    for n in ('NOSE','RIGHT SHOULDER','RIGHT ARM','LEFT ARM','RIGHT KNEE','RIGHT LEG','LEFT LEG'):
        X=[f[n][0] for f in P]; print(f'{n:15} x',[round(x,1) for x in X],'steps',[round(X[(k+1)%8]-X[k],1) for k in range(8)],'y',[round(f[n][1],1) for f in P])
    z=3; W=Image.new('RGB',(8*90*z,110*z),(214,210,200)); d=ImageDraw.Draw(W); OLD=json.load(open('../walk/skeleton.json'))['frames']
    for k,f in enumerate(P):
        o={q['label']:(q['x']*S,q['y']*S) for q in OLD[k]}
        for g,far,near,w in ((o,(235,190,190),(230,120,120),1),(f,(120,120,130),(30,30,40),3)):
            t=lambda q:((q[0]-15+k*90)*z,(q[1]-15)*z)
            for c,L in ((far,(('LEFT SHOULDER','LEFT ELBOW'),('LEFT ELBOW','LEFT ARM'),('LEFT HIP','LEFT KNEE'),('LEFT KNEE','LEFT LEG'))),(near,(('NECK','RIGHT HIP'),('NOSE','NECK'),('RIGHT SHOULDER','RIGHT ELBOW'),('RIGHT ELBOW','RIGHT ARM'),('RIGHT HIP','RIGHT KNEE'),('RIGHT KNEE','RIGHT LEG')))):
                for a,b in L: d.line([t(g[a]),t(g[b])],fill=c,width=w)
        d.line([(k*90*z,(122-15)*z),((k+1)*90*z,(122-15)*z)],fill=(150,150,140))
    W.save('v-skel.png'); print(W.size)
