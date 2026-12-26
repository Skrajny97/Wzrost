# blades96.py: the glass cloak built at the rider's own size: seven broad blades, each with a light and a dark facet and one dark line between it and the next; midnight blue at the shoulder, light blue at the point
from sitlib import *
STEPS=('00031e','041445','0c1c55','1a2863','20307a','25367f','2a4a98','295ba8','2f6cb8','3788ce','3a99de','48b7ec','70dcf7','a8ecfb','e4fbff')
LINE=H('000618')
def bez(P,t): a,b,c=P; return ((1-t)**2*a[0]+2*t*(1-t)*b[0]+t*t*c[0],(1-t)**2*a[1]+2*t*(1-t)*b[1]+t*t*c[1])
def curve(R,a,l,bend=.80):
    r=math.radians(a); m=math.radians(a*bend); return [R,(R[0]-l*.5*math.sin(m),R[1]+l*.5*math.cos(m)),(R[0]-l*math.sin(r),R[1]+l*math.cos(r))]
def fan(R,B,Ls,n=5):
    """B: the angles of the lines between the blades from the horse's tail to the coat (one more than blades), Ls: the lengths of the blades. The back half of a blade is its light facet, the front half its dark one; the point stands at the back edge, from there the end is cut slantwise"""
    out={}
    for y in range(int(R[1]),97):
        for x in range(0,int(R[0])+4):
            V={}
            for i in range(n):
                for j in range(n):
                    a,d=ANG(R,x+(i+.5)/n,y+(j+.5)/n)
                    if d<1: continue
                    k=next((k for k in range(len(Ls)) if B[k+1]<=a<B[k]),None)
                    if k is None: continue
                    w=(B[k]-a)/(B[k]-B[k+1])
                    if d>Ls[k]*(1-.17*w**1.05): continue
                    V.setdefault((k,'light' if w<.52 else 'dark'),[]).append((d/Ls[k],w))
            if sum(len(v) for v in V.values())<n*n*.5: continue
            q=max(V,key=lambda q:len(V[q])); out[x,y]=(q[0],q[1],sum(v[0] for v in V[q])/len(V[q]))
    return out
_C={}
def ANG(R,x,y):
    """angle at the shoulder of the curve through a place, and its distance from the shoulder"""
    q=(R,round(x*10),round(y*10))
    if q in _C: return _C[q]
    lo,hi=-25,100; d=math.hypot(x-R[0],y-R[1])
    for _ in range(14):
        m=(lo+hi)/2; P=curve(R,m,64); t0,t1=0,1
        for _ in range(11):
            t=(t0+t1)/2; p=bez(P,t); t0,t1=(t,t1) if math.hypot(p[0]-R[0],p[1]-R[1])<d else (t0,t)
        p=bez(P,t0); s=math.atan2(R[0]-p[0],p[1]-R[1])-math.atan2(R[0]-x,y-R[1]); lo,hi=(m,hi) if s<0 else (lo,m)
    _C[q]=((lo+hi)/2,d); return _C[q]
def paint(R,B,Ls,tones=None,cut=.0):
    P=fan(R,B,Ls); C={}; T=tones or [0]*len(Ls)
    for (x,y),(k,side,u) in P.items():
        base=.5+11.5*max(0,min(1,(u-.10)/.86))**1.12+T[k]; s=min(1,max(0,(u-.42)/.30)); g=round(base*.62)/.62+(.25+1.65*s if side=='light' else -.25-1.65*s)
        C[x,y]=H(STEPS[max(0,min(12,round(g)))])
    for i_,b in enumerate(B[1:-1]):               # one unbroken dark line between two blades
        cv=curve(R,b,64); L=[]; last=None
        for i in range(1200):
            q=bez(cv,i/1200); v=(math.floor(q[0]),math.floor(q[1]))
            if v!=last: L.append(v); last=v
        i=1
        while i<len(L)-1:
            if max(abs(L[i-1][0]-L[i+1][0]),abs(L[i-1][1]-L[i+1][1]))<=1: L.pop(i)
            else: i+=1
        for v in L:
            if v in C: C[v]=LINE if P[v][2]>.56 else H('040b28') if P[v][2]>.42 else H('0a1742') if P[v][2]>.24 else C[v]
    E={}
    for x,y in C:
        for a,b in N4:
            v=(x+a,y+b)
            if v not in C: E[v]=LINE
    return {**E,**C}
KING=((32.6,45),(51.5,42.8,34.2,25.6,17.2,9,1.6,-6.5),(37.4,41,43.6,45,45.2,43.8,41))
COAT=[(29.6,82),(31.4,76),(32,70),(33.6,62),(33.6,57),(35.4,55),(37,48),(60,48),(60,90),(29.6,90)]      # what stands before the cloak: coat, sleeve, belt
def lay(f,spec=KING,coat=COAT,out='z-b.png'):
    """the new cloak under everything that stands before it"""
    from headlib import poly96
    z=Image.open(f).convert('RGBA'); p=z.load(); C=paint(*spec); keep=poly96(coat); red=lambda c:c[0]>c[2]+14 or c[1]<8 and c[0]>22
    for y in range(44,97):
        for x in range(0,40):
            v=(x,y)
            if not p[v][3] or v in keep or red(p[v]) and y<64 or p[v][0]>p[v][2]+14: continue
            p[v]=CL
    M=set()
    for v,c in C.items():
        if 0<=v[0]<96 and 0<=v[1]<104 and not p[v][3]: p[v]=c; M.add(v)
    for y in range(50,64):                          # behind sleeve and back the dark inside of the cloak
        for x in range(30,40):
            if not p[x,y][3] and any(p[a,y][3] for a in range(x+1,min(x+8,60))): p[x,y]=H('030d2c'); M.add((x,y))
    z.save(out); return z,M
if __name__=='__main__':
    sys.path[:0]=[S+'wrath2',S+'ride3',S+'ride2']
    from grid import grid
    from ride_finish import horse
    z,M=lay('z-gm.png',out='z-gm-b.png'); print(z.getchannel('A').getbbox(),grid(['z-gm-b.png','z-gm.png'],(0,40,46,96),16,'v1.png',2)); h=[horse(Image.open(f).convert('RGBA')) for f in ('z-gm-b.png','z-gm.png')]; W=Image.new('RGB',(2*(h[0].width*6+6),h[0].height*6),(40,48,34))
    for i,u in enumerate(h): g=Image.new('RGBA',u.size,(40,48,34,255)); g.alpha_composite(u); W.paste(g.convert('RGB').resize((u.width*6,u.height*6),0),(i*(u.width*6+6),0))
    W.save('v2.png')
