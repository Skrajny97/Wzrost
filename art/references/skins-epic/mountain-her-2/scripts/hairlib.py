# hairlib.py: locks of hair as ribbons along cubic curves: light on the upper ridge, dark in the depth, apart only near the tips
import math
from lib import *
def cubic(P,t):
    s=1-t; return tuple(P[0][i]*s**3+3*P[1][i]*s*s*t+3*P[2][i]*s*t*t+P[3][i]*t**3 for i in (0,1))
def lock(P,w,R,tone=0.0,start=.55,line=None,full=.45,ridge=-.35,N=320):
    """R: ramp of the hair; tone: lighter or darker as a whole; full: where it is widest; returns {pixel: (colour, u)}"""
    C=[cubic(P,i/N) for i in range(N+1)]; L=[0]
    for a,b in zip(C,C[1:]): L.append(L[-1]+math.dist(a,b))
    out={}; xs=[c[0] for c in C]; ys=[c[1] for c in C]
    for y in range(max(0,int(min(ys)-w-1)),min(128,int(max(ys)+w+2))):
        for x in range(max(0,int(min(xs)-w-1)),min(128,int(max(xs)+w+2))):
            px,py=x+.5,y+.5; i=min(range(0,N+1,2),key=lambda i:(C[i][0]-px)**2+(C[i][1]-py)**2); u=L[i]/L[-1]; j=min(N-1,i); tx,ty=C[j+1][0]-C[j][0],C[j+1][1]-C[j][1]; n=math.hypot(tx,ty) or 1; d=((px-C[i][0])*ty-(py-C[i][1])*tx)/n; dist=math.hypot(px-C[i][0],py-C[i][1])
            hw=w*(start+(1-start)*min(1,u/full)) if u<full else w*max(0,1-((u-full)/(1-full))**1.7)
            hw=max(hw,.55)
            if dist<=hw and (0<i<N or abs(abs(d)-dist)<.8):
                v=d/max(hw,1); # v<0: the upper side for a lock that runs to the left
                g=math.exp(-((v-ridge)/.30)**2); s=.50*math.sin(v*4.6+u*5.0)
                k=.40+tone+.44*g-.26*max(0,v)-.16*max(0,-v-.7)+.10*s; out[x,y]=(k,u)
    return {v:(ramp(R,k),u) for v,(k,u) in out.items()}
def stream(root,end,amp,waves,phase,w0,w1,tips,R,strands=5.5,tone=0.0,N=360,split=.66,light=-1.0,bow=0.0):
    """a whole mass of hair as one waving sheet: strands run along it, light lies on the crests of the waves; near the end it parts into tapering tips.
    tips: (centre across, half width across, how far it reaches) with across from -1 (upper edge) to 1 (lower edge)"""
    dx,dy=end[0]-root[0],end[1]-root[1]; L0=math.hypot(dx,dy); ex,ey=dx/L0,dy/L0; nx,ny=-ey,ex
    if ny<0: nx,ny=-nx,-ny                        # the normal points down
    def c(t): a=amp*min(1,t/.35)*math.sin(2*math.pi*waves*t+phase)+bow*4*t*(1-t); return root[0]+dx*t+nx*a,root[1]+dy*t+ny*a
    C=[c(i/N*1.06) for i in range(N+1)]; out={}
    for y in range(0,128):
        for x in range(0,128):
            px,py=x+.5,y+.5
            if not (min(root[0],end[0])-w1-6<px<max(root[0],end[0])+w1+6): continue
            i=min(range(0,N+1,2),key=lambda i:(C[i][0]-px)**2+(C[i][1]-py)**2); t=i/N*1.06; j=max(1,min(N-1,i)); tx,ty=C[j+1][0]-C[j-1][0],C[j+1][1]-C[j-1][1]; n=math.hypot(tx,ty) or 1; mx,my=-ty/n,tx/n
            if my<0: mx,my=-mx,-my
            d=(px-C[i][0])*mx+(py-C[i][1])*my; e=math.hypot(px-C[i][0],py-C[i][1])
            if i in (0,N) and e-abs(d)>1.0: continue
            hw=w0+(w1-w0)*min(1,t/.55)**.8; v=d/hw
            if abs(v)>1: continue
            band=None
            if t<=split: band=min(tips,key=lambda q:abs(q[0]-v))
            else:
                for vc,vw,Lb in tips:
                    q=(t-split)/max(.01,Lb-split)
                    if q<1 and abs(v-vc-.10*q*q*math.copysign(1,vc or -1))<=vw*max(0,1-q**1.7)+.012: band=(vc,vw,Lb); break
                if band is None: continue
            r=(v-band[0])/band[1]; k=.50+tone+.17*math.sin(v*strands*math.pi+t*4)+.26*math.sin(2*math.pi*waves*t+phase+light+v*1.1)-.17*v-.12*max(0,r)-.10*(abs(v)>.86)
            if t<.10: k-=.18*(1-t/.10)
            out[x,y]=ramp(R,k)
    return out
