# skirt.py: the glass woman's violet skirt: seven long folds, each a complete drawing with one light ridge, that swing apart in the wide step and close in the passing one; in the coordinates of her drawing
import math
from lib import *
from feather import bez
VI=[(0,'1a0720'),(.14,'2a0c30'),(.30,'41184a'),(.46,'592263'),(.60,'612471'),(.74,'6a2b8b'),(.88,'7b34a5'),(1,'9d5ccb')]
# name, x at the waist, x and y at the hem, half width at the hem, tone; back to front, the ones in front lie on top
FOLDS=[('s1',57.4,44.4,111.4,4.2,-.10),('s7',71.4,73.6,111.6,3.6,-.08),('s2',58.8,49.6,113.0,4.3,-.03),('s6',69.6,68.8,113.0,3.9,.0),('s3',61.0,55.2,113.8,4.3,.03),('s5',67.2,64.4,113.8,4.1,.05),('s4',64.0,60.0,114.4,4.2,.07)]
def fold(tx,hx,hy,w,tone,line='14051a'):
    P=[(tx,67),(tx+(hx-tx)*.30,88),(hx,hy)]; N=240; C=[bez(P,i/N) for i in range(N+1)]; L=[0]
    for a,b in zip(C,C[1:]): L.append(L[-1]+math.dist(a,b))
    out={}; 
    for y in range(66,122):
        for x in range(int(min(tx,hx)-w-3),int(max(tx,hx)+w+4)):
            px,py=x+.5,y+.5; i=min(range(N+1),key=lambda i:(C[i][0]-px)**2+(C[i][1]-py)**2); u=L[i]/L[-1]; j=min(N-1,i); a,b=C[j+1][0]-C[j][0],C[j+1][1]-C[j][1]; n=math.hypot(a,b); d=((px-C[i][0])*b-(py-C[i][1])*a)/n; hw=w*(.42+.58*u); v=d/hw
            if abs(v)>1: continue
            if i==N:
                e=((px-C[N][0])*a+(py-C[N][1])*b)/n
                if e>1.7*math.sqrt(1-v*v)-.2: continue
            if i==0 and py<P[0][1]: continue
            k=.20+.34*u+tone+(.16+.20*u)*math.exp(-((v-.22)/.30)**2)-.24*max(0,(-v-.30)/.70)-.16*max(0,(v-.66)/.34)
            if v<-.86: k=min(k,.16)
            out[x,y]=ramp(VI,k)
    E={}
    for x,y in out:
        for i,j in N4:
            if (x+i,y+j) not in out and y+j>=67: E[x+i,y+j]=H(line)
    return out,E
def fan(): return {n:fold(t,hx,hy,w,k) for n,t,hx,hy,w,k in FOLDS}
if __name__=='__main__':
    from row import row
    F=fan(); im=Image.new('RGBA',(128,128),CL); p=im.load()
    for n,*_ in FOLDS:
        A,E=F[n]
        for v,c in {**E,**A}.items(): p[v]=c
    g=load('skin2-glass-male-bare-back.png'); q=g.load(); o=im.copy(); r=o.load()
    for y in range(0,108):
        for x in range(128):
            if q[x,y][3]: r[x,y]=q[x,y]
    print(row([im,o],(20,0,100,126),'v1.png',2,10))
