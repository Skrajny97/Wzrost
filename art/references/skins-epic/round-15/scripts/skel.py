# skel.py: the even walk on her own frame: her shoulders, hips and stance as on the first frame, slimmer and with a smaller swing of the arms than his, the planted foot goes back by equal steps of the road (11.75 px a frame), the body 0, -1, -2, -1
import json,math
S=128; cos8=lambda k:math.cos(math.pi*k/4); DY=[0,-1,-2,-1]*2
def pt(p,a,l): a=math.radians(a); return p[0]+l*math.sin(a),p[1]+l*math.cos(a)
HEAD=dict(NOSE=(80,33.5),NECK=(70.5,43.5),REYE=(76,30.5),LEYE=(77,30.5),REAR=(70.5,31.5),LEAR=(71.5,31.5))
NS,FS=(61.5,48.0),(79.0,48.5); UP,FO=14.6,15.4; NH,FH=(68.0,71.0),(73.0,71.0); THIGH,SHIN=24.4,24.4
ANKLE=[(84.6,115.6),(72.9,116.6),(61.1,116.6),(49.4,115.4),(42.6,109.6),(51.6,109.4),(66.6,109.8),(78.6,112.8)]      # the near foot; the far one four frames later
FIRST=dict(NS=(61.5,48.0),NE=(57.6,62.0),NW=(57.2,77.4),FS=(79.0,48.5),FE=(82.0,62.0),FW=(85.0,75.0),NA=(84.6,116.4),FA=(48.4,114.6))
BACK,MID,FRONT=(-22,-8),(-4,11),(16,37)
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
    dy=DY[k]; up=lambda p,dx=0:(p[0]+dx,p[1]+dy); ns,fs=up(NS,-1.2*cos8(k)),up(FS,1.2*cos8(k)); nh,fh=up(NH),up(FH); ne,nw=arm(ns,k); fe,fw=arm(fs,k+4); na=ANKLE[k]; fa=ANKLE[(k+4)%8]
    return points({n:up(p) for n,p in HEAD.items()},ns,ne,nw,fs,fe,fw,nh,knee(nh,na),na,fh,knee(fh,fa),fa)
F=FIRST; FIRSTP=points(HEAD,F['NS'],F['NE'],F['NW'],F['FS'],F['FE'],F['FW'],NH,knee(NH,F['NA']),F['NA'],FH,knee(FH,F['FA']),F['FA'])
FRAMES=[pose(k) for k in range(8)]
LINKS=(('LEFT SHOULDER','LEFT ELBOW'),('LEFT ELBOW','LEFT ARM'),('LEFT HIP','LEFT KNEE'),('LEFT KNEE','LEFT LEG'),('NECK','RIGHT HIP'),('NOSE','NECK'),('NECK','RIGHT SHOULDER'),('NECK','LEFT SHOULDER'),('RIGHT SHOULDER','RIGHT ELBOW'),('RIGHT ELBOW','RIGHT ARM'),('RIGHT HIP','RIGHT KNEE'),('RIGHT KNEE','RIGHT LEG'))
def draw(P,im,z):
    from PIL import ImageDraw
    d=ImageDraw.Draw(im); g={q['label']:(q['x']*S*z,q['y']*S*z) for q in P}
    for a,b in LINKS: d.line([g[a],g[b]],fill=(255,220,0,255) if a.startswith('RIGHT') else (0,200,255,255) if a.startswith('LEFT') else (255,0,255,255),width=3)
