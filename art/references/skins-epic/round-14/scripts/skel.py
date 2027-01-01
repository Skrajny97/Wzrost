# skel.py: the even walk on this man's own frame: his shoulders, hips and stance as on start.png (he is turned a little to the viewer, as the accepted
# men), the planted foot goes back by equal steps of the road (11.75 px a frame), the hands swing like pendulums, the body 0, -1, -2, -1
import json,math
S=128; cos8=lambda k:math.cos(math.pi*k/4); DY=[0,-1,-2,-1]*2
def pt(p,a,l): a=math.radians(a); return p[0]+l*math.sin(a),p[1]+l*math.cos(a)
HEAD=dict(NOSE=(80,28),NECK=(68,36.5),REYE=(75,25),LEYE=(76,25),REAR=(69,26),LEAR=(70,26))
NS,FS=(54.5,43.0),(79.0,43.0); UP,FO=17.5,17.0; NH,FH=(63.5,68.0),(70.0,68.0); THIGH,SHIN=26.0,26.0
ANKLE=[(83.0,115.6),(71.3,116.6),(59.5,116.6),(47.8,115.4),(41.0,109.6),(50.0,109.4),(65.0,109.8),(77.0,112.8)]      # the near foot; the far one four frames later
FIRST=dict(NS=(54.5,43.0),NE=(51.5,60.0),NW=(56.5,76.0),FS=(79.0,43.0),FE=(84.0,59.5),FW=(87.0,75.0),NA=(83.0,115.6),FA=(44.0,112.8))
BACK,MID,FRONT=(-25,-8),(-3,13),(23,47)
def angles(t):
    a,b,u=(BACK,MID,t*2) if t<.5 else (MID,FRONT,t*2-1); return tuple(p+(q-p)*u for p,q in zip(a,b))
def arm(s,k):
    f=lambda t:pt(pt(s,angles(t)[0],UP),angles(t)[1],FO)[0]; x0,x1=f(0),f(1); want=(x0+x1)/2-(x1-x0)/2*cos8(k); lo,hi=0,1
    for _ in range(40): m=(lo+hi)/2; lo,hi=(m,hi) if f(m)<want else (lo,m)
    a=angles(lo); e=pt(s,a[0],UP); return e,pt(e,a[1],FO)
def knee(h,a):
    dx,dy=a[0]-h[0],a[1]-h[1]; d=min(math.hypot(dx,dy),THIGH+SHIN-.05); t=math.acos((THIGH**2+d*d-SHIN**2)/(2*THIGH*d)); b=math.atan2(dx,dy)+t; return h[0]+THIGH*math.sin(b),h[1]+THIGH*math.cos(b)
def points(head,ns,ne,nw,fs,fe,fw,nh,nk,na,fh,fk,fa):
    J=[('NOSE',head['NOSE'],1),('NECK',head['NECK'],1),('RIGHT EYE',head['REYE'],1),('LEFT EYE',head['LEYE'],0),('RIGHT EAR',head['REAR'],1),('LEFT EAR',head['LEAR'],0),('RIGHT SHOULDER',ns,2),('RIGHT ELBOW',ne,2),('RIGHT ARM',nw,2),('LEFT SHOULDER',fs,0),('LEFT ELBOW',fe,0),('LEFT ARM',fw,0),('RIGHT HIP',nh,2),('RIGHT KNEE',nk,2),('RIGHT LEG',na,2),('LEFT HIP',fh,0),('LEFT KNEE',fk,0),('LEFT LEG',fa,0)]
    return [{'label':l,'x':round(x/S,4),'y':round(y/S,4),'z_index':z} for l,(x,y),z in J]
def pose(k):
    dy=DY[k]; up=lambda p,dx=0:(p[0]+dx,p[1]+dy); ns,fs=up(NS,-1.6*cos8(k)),up(FS,1.6*cos8(k)); nh,fh=up(NH),up(FH); ne,nw=arm(ns,k); fe,fw=arm(fs,k+4); na=ANKLE[k]; fa=ANKLE[(k+4)%8]
    return points({n:up(p) for n,p in HEAD.items()},ns,ne,nw,fs,fe,fw,nh,knee(nh,na),na,fh,knee(fh,fa),fa)
F=FIRST; FIRSTP=points(HEAD,F['NS'],F['NE'],F['NW'],F['FS'],F['FE'],F['FW'],NH,knee(NH,F['NA']),F['NA'],FH,knee(FH,F['FA']),F['FA'])
FRAMES=[pose(k) for k in range(8)]
LINKS=(('LEFT SHOULDER','LEFT ELBOW'),('LEFT ELBOW','LEFT ARM'),('LEFT HIP','LEFT KNEE'),('LEFT KNEE','LEFT LEG'),('NECK','RIGHT HIP'),('NOSE','NECK'),('NECK','RIGHT SHOULDER'),('NECK','LEFT SHOULDER'),('RIGHT SHOULDER','RIGHT ELBOW'),('RIGHT ELBOW','RIGHT ARM'),('RIGHT HIP','RIGHT KNEE'),('RIGHT KNEE','RIGHT LEG'))
def draw(P,im,z):
    from PIL import ImageDraw
    d=ImageDraw.Draw(im); g={q['label']:(q['x']*S*z,q['y']*S*z) for q in P}
    for a,b in LINKS: d.line([g[a],g[b]],fill=(255,220,0,255) if a.startswith('RIGHT') else (0,200,255,255) if a.startswith('LEFT') else (255,0,255,255),width=3)
