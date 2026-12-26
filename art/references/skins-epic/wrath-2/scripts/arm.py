# arm.py: the near arm as a puppet with two joints (B: a third one, the hanging point of the bell): only votes of the drawing's own pixels, no new colours; the patterns of the five places of the swing
import math,sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/even']
from PIL import Image
from mend_lib import poly,load
from hint2 import lum
CL=(0,0,0,0); K=(0,1,6,255); N4=((1,0),(-1,0),(0,1),(0,-1))
UP,FO=19,17; BACK,MID,FRONT=(-26,-9),(-3,13),(24,47)     # upper arm, forearm: a calm royal swing
def pt(p,a,l): a=math.radians(a); return p[0]+l*math.sin(a),p[1]+l*math.cos(a)
def angles(t):
    a,b,u=(BACK,MID,t*2) if t<.5 else (MID,FRONT,t*2-1); return tuple(p+(q-p)*u for p,q in zip(a,b))
def bones(k,s=(61.2,42.7)):
    """Shoulder, elbow, wrist in frame k: the hand on a cosine."""
    S=(s[0]-1.6*math.cos(math.pi*k/4),s[1]+(0,-1,-2,-1)[k%4]); f=lambda t:pt(pt(S,angles(t)[0],UP),angles(t)[1],FO)[0]; x0,x1=f(0),f(1); want=(x0+x1)/2-(x1-x0)/2*math.cos(math.pi*k/4); lo,hi=0,1
    for _ in range(40): m=(lo+hi)/2; lo,hi=(m,hi) if f(m)<want else (lo,m)
    a=angles(lo); E=pt(S,a[0],UP); return S,E,pt(E,a[1],FO),a
SRC={'A':dict(f='fin-A.png',S=(60.4,42.6),E=(59.0,60.6),W=(62.6,76.0),P=[(53,50),(64.6,50),(64.8,61),(66.6,71),(67,77),(60,83.4),(53,83.4)],H=[(57,74),(70,74),(70,88),(57,88)],no=[(64,56,68,62)]),
     'B':dict(f='fin-B.png',S=(66.2,43.6),E=(64.2,62.6),W=(68.6,78.6),P=[(60,53.4),(67.8,53.4),(68.6,62),(70.6,69),(72.4,76),(72.4,79),(70,87.6),(62.4,95.4),(58.8,95.4),(58,91),(60,76),(59,68)],H=[(64,77),(73,77),(73,85.4),(64,85.4)],no=[])}
def cut(d):
    """The arm's own pixels: sleeve, inside of the cuff, hand."""
    C=SRC[d]; p=load(C['f']).load(); S=poly(C['P']); skin=lambda c:c[3] and c[0]>c[2]+22 and c[0]>c[1]+12; h={v for v in poly(C['H']) if skin(p[v]) and lum(p[v])<215}; out={v:p[v] for v in S if p[v][3]}
    for v in list(out):
        if any(a<=v[0]<=c and b<=v[1]<=e for a,b,c,e in C['no']) and p[v][0]>p[v][2]+14: out[v]=(35,33,69,255)
    for v in h: out[v]=p[v]
    for x,y in h:                                 # the hand has a dark line of its own
        for a,b in N4:
            v=(x+a,y+b)
            if v not in out: out[v]=K
    return out
def turn(d,src,k,rest=.35):
    C=SRC[d]; S0,E0,W0=C['S'],C['E'],C['W']; S,E,W,a=bones(k); ang=lambda p,q:math.atan2(q[0]-p[0],q[1]-p[1]); r1=ang(S,E)-ang(S0,E0); r2=ang(E,W)-ang(E0,W0); n=6; V={}
    def rot(p,c,r,t): dx,dy=p[0]-c[0],p[1]-c[1]; return t[0]+dx*math.cos(r)+dy*math.sin(r),t[1]-dx*math.sin(r)+dy*math.cos(r)
    ux,uy=E0[0]-S0[0],E0[1]-S0[1]; L=math.hypot(ux,uy); vx,vy=W0[0]-E0[0],W0[1]-E0[1]; M=math.hypot(vx,vy)
    for (x,y),c in src.items():
        for i in range(n):
            for j in range(n):
                q=(x+(i+.5)/n,y+(j+.5)/n); u=((q[0]-S0[0])*ux+(q[1]-S0[1])*uy)/L-L; w=max(0,min(1,(u+3.5)/7)); w=w*w*(3-2*w)
                a1=rot(q,S0,r1,S); a2=rot(q,E0,r2,E)
                if d=='B':                        # the point of the bell hangs
                    b=((q[0]-E0[0])*vx+(q[1]-E0[1])*vy)/M-M*.55; g=max(0,min(1,b/9)); Wm=(W[0],W[1]); a3=rot(q,W0,r2*rest,Wm); hand=c[0]>c[2]+22 and c[0]>c[1]+12
                    if not hand: a2=(a2[0]*(1-g)+a3[0]*g,a2[1]*(1-g)+a3[1]*g)
                t=(a1[0]*(1-w)+a2[0]*w,a1[1]*(1-w)+a2[1]*w); v=(math.floor(t[0]),math.floor(t[1])); V.setdefault(v,{}); V[v][c]=V[v].get(c,0)+1
    out={}
    for v,h in V.items():
        if sum(h.values())>=n*n*.45: out[v]=max(h,key=lambda c:h[c]*(1.25 if lum(c)>150 or lum(c)<8 else 1))
    for x,y in list(out):                         # single holes
        for a_,b_ in N4:
            v=(x+a_,y+b_)
            if v not in out and sum((v[0]+i,v[1]+j) in out for i,j in N4)>=3: out[v]=out[x,y]
    for _ in range(2):
        for v in [v for v in out if sum((v[0]+i,v[1]+j) in out for i,j in N4)<=1]: out.pop(v)
    return out
if __name__=='__main__':
    z=7; w,h=70,62; W_=Image.new('RGB',(5*(w*z+4),2*(h*z+4)),(90,90,90))
    for j,d in enumerate('AB'):
        src=cut(d)
        for i,k in enumerate((0,1,2,3,4)):
            print(d,k,[tuple(round(q,1) for q in b) for b in bones(k)[:3]]); A=turn(d,src,k); im=Image.new('RGBA',(128,128),(40,48,34,255)); q=im.load()
            for v,c in A.items():
                if 0<=v[0]<128 and 0<=v[1]<128: q[v]=c
            W_.paste(im.convert('RGB').crop((30,42,30+w,42+h)).resize((w*z,h*z),0),(i*(w*z+4),j*(h*z+4)))
    W_.save('v3.png'); print(W_.size)
