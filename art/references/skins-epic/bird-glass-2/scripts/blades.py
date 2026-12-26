# blades.py: the glass man's cloak: nine blades of blue glass, each a complete drawing: two flat facets along a ridge, a slanting tip, a bright edge and one glint; midnight blue at the shoulder, light blue at the point
import math
from lib import *
from feather import bez
STEPS=('00031e','041445','0c1c55','1a2863','20307a','25367f','2a4a98','295ba8','2f6cb8','3788ce','3a99de','48b7ec','70dcf7','a8ecfb','e4fbff')
def st(k): return H(STEPS[max(0,min(len(STEPS)-1,round(k)))])
R=(50.6,49.4)
# name, angle from the vertical, length, half width, tone; back to front
FAN=[('g8',-3,58,3.2,-2.2),('g9',33,52,3.2,-2.4),('g7',20,62,3.2,-2.0),('g1',37.5,58,3.7,-.7),('g6',3.4,67,3.8,-.7),('g2',30.6,66,3.9,-.2),('g5',10,72,4.0,-.3),('g3',24,72.6,4.1,.2),('g4',17,73.6,4.3,.5)]
def curve(a,l):
    r=math.radians(a); m=math.radians(a*.74); return [(R[0]-a*.045,R[1]),(R[0]-l*.5*math.sin(m),R[1]+l*.5*math.cos(m)),(R[0]-l*math.sin(r),R[1]+l*math.cos(r))]
def blade(a,l,w,tone,line='000618',soft='061034'):
    P=curve(a,l); N=300; C=[bez(P,i/N) for i in range(N+1)]; L=[0]
    for p,q in zip(C,C[1:]): L.append(L[-1]+math.dist(p,q))
    out={}; U={}; xs=[c[0] for c in C]; ys=[c[1] for c in C]
    for y in range(int(min(ys))-1,int(max(ys)+w+3)):
        for x in range(int(min(xs)-w-3),int(max(xs)+w+4)):
            if not 0<=y<128: continue
            px,py=x+.5,y+.5; i=min(range(N+1),key=lambda i:(C[i][0]-px)**2+(C[i][1]-py)**2); u=L[i]/L[-1]; j=min(N-1,i); tx,ty=C[j+1][0]-C[j][0],C[j+1][1]-C[j][1]; n=math.hypot(tx,ty); d=((px-C[i][0])*(-ty)+(py-C[i][1])*tx)/n
            if i in (0,N) and abs(math.hypot(px-C[i][0],py-C[i][1])-abs(d))>.8: continue
            g=.40+.60*min(1,u/.74); near=w*g*(1 if u<.80 else max(0,1-((u-.80)/.20)**1.0)); far_=w*g*(1 if u<.91 else max(0,1-((u-.91)/.09)**1.0))      # the back side is cut first, the front side runs on: a slanting tip
            hw=near if d>0 else far_
            if abs(d)<=max(.45,hw):
                v=d/max(1,w*g); q=u-d*.62/L[-1]; base=.6+11.6*max(0,min(1,(q-.10)/.86))**1.1+tone; n_=round(base*.8)/.8      # the light steps in slanting cuts across the blade
                light=v>.05; s_=min(1,max(0,(u-.2)/.35)); k=n_+(.5+1.2*s_ if light else -.6-.9*s_)
                if v>.62 and u>.40: k+=1.3           # the bright edge
                if .58<q<.655 and light and tone>-1.5: k+=1.6      # one reflection cut across the light facet
                if u>.93: k+=1.2
                k=min(k,12.2 if not (.60<u<.64 and light and tone>-.8) else 13.2); out[x,y]=st(k); U[x,y]=u
    E={}
    for x,y in out:
        for i,j in N4:
            if (x+i,y+j) not in out: E[x+i,y+j]=H('0a1742' if U[x,y]<.30 else soft if U[x,y]<.46 else line)
    # one glint on the light facet
    return out,E
def fan(): return {n:blade(a,l,w,t) for n,a,l,w,t in FAN}
TIP={n:curve(a,l)[2] for n,a,l,_,_ in FAN}
if __name__=='__main__':
    from row import row
    F=fan(); im=Image.new('RGBA',(128,128),CL); p=im.load()
    for n,*_ in FAN:
        A,E=F[n]
        for v,c in {**E,**A}.items():
            if 0<=v[0]<128 and 0<=v[1]<128: p[v]=c
    b=load('gm-bare.png'); q=b.load(); o=im.copy(); r=o.load(); blue=lambda c:c[2]>c[0]+14 and c[2]>c[1]+6 or lum(c)<9
    BODY=poly([(50,30),(52,53),(54,58),(55.6,66),(53,72),(53,84),(50.6,94),(47.6,101),(49,106),(50,122),(100,122),(100,0),(50,0)])
    for v in BODY:
        if q[v][3] and not (v[0]<56 and q[v][2]>q[v][0]+14): r[v]=q[v]
    o.save('v-blades.png'); print(row([load('gm-b2.png'),o],(0,34,70,126),'v1.png',2,14))
