# glass6.py: patterns for the living glass: few large panes between thick lead lines, each lit from behind; PixelLab draws the figure after them
import math
from PIL import Image,ImageDraw
Z=8; W,H=96,128
C={'gold':('a85a0c','f09c1c','ffd548','fff7c8'),'orange':('8a280a','e2541a','ff963a','ffe2a4'),'ruby':('580a1e','b91432','f43c50','ffa89c'),'violet':('2c1056','6c28b4','a862f4','e6c2ff'),'cobalt':('0c1c60','1c4cc8','3c92fa','b8e6ff'),'green':('063c30','0c8c5c','38d488','c8ffdc'),'white':('ffcf58','ffe894','fff8d4','ffffff'),
   'sky':('1a1050','4a2ca8','8a5ce8','d8b8ff'),'cloud':('8a3a10','e8742a','ffb056','ffe8b8'),'river':('125a90','2a9ae0','74d8ff','e4fbff'),'hill':('0c2a58','1c5498','3c88d0','a8dcff'),'meadow':('0a4a24','1c9a44','5cdc6c','d8ffc8'),'lead':('14131c','24232e','3a3946','5c5a6a')}
rgb=lambda h:tuple(int(h[i:i+2],16) for i in (0,2,4)); N4=((1,0),(-1,0),(0,1),(0,-1))
def curve(P,n=16):
    """A smooth line through points (Catmull-Rom)."""
    P=[P[0]]+list(P)+[P[-1]]; O=[]
    for a,b,c,d in zip(P,P[1:],P[2:],P[3:]):
        for i in range(n):
            t=i/n; O.append(tuple(.5*(2*b[k]+(c[k]-a[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t*t+(3*b[k]-a[k]-3*c[k]+d[k])*t**3) for k in (0,1)))
    return O+[P[-2]]
mir=lambda P:[(W-x,y) for x,y in P]
S=lambda P:[(x*Z,y*Z) for x,y in P]
def draw(panes,heart,reach,lead=1.7,ground=(),lift=0.0):
    """panes: (colour, polygon) from back to front; every pane shines brightest in its middle and towards the heart."""
    ident=Image.new('I',(W*Z,H*Z),0); d=ImageDraw.Draw(ident); black=Image.new('L',(W*Z,H*Z),0); b=ImageDraw.Draw(black)
    for i,(c,P) in enumerate(panes,1): d.polygon(S(P),fill=i); b.polygon(S(P),fill=0); b.line(S(list(P)+[P[0],P[1]]),fill=255,width=int(lead*Z),joint='curve')
    a=ident.load(); k=black.load(); pid={}; dark=set()
    for y in range(H):
        for x in range(W):
            v={}; n=0
            for j in range(1,Z,2):
                for i in range(1,Z,2): q=a[x*Z+i,y*Z+j]; v[q]=v.get(q,0)+1; n+=k[x*Z+i,y*Z+j]>0
            q=max(v,key=v.get)
            if n>=8: dark.add((x,y))
            elif q and v[q]>=8: pid[x,y]=q
    dist={p:1 for p in pid if any(pid.get((p[0]+i,p[1]+j))!=pid[p] for i,j in N4)}; ring=list(dist); r=1
    while ring:
        r+=1; new=[]
        for x,y in ring:
            for i,j in N4:
                q=(x+i,y+j)
                if q in pid and q not in dist and pid[q]==pid[x,y]: dist[q]=r; new.append(q)
        ring=new
    deep={}
    for p,q in pid.items(): deep[q]=max(deep.get(q,1),dist.get(p,1))
    im=Image.new('RGBA',(W,H),(0,0,0,0)); o=im.load()
    for c,P in ground:
        g=Image.new('L',(W*Z,H*Z),0); ImageDraw.Draw(g).polygon(S(P),fill=255); g=g.resize((W,H),Image.BOX).load()
        for y in range(H):
            for x in range(W):
                if g[x,y]>127: o[x,y]=(*rgb(C[c][1]),255)
    for (x,y),q in pid.items():
        t=dist.get((x,y),1)/max(3.0,deep[q]); h=math.exp(-math.hypot(x-heart[0],(y-heart[1])*.8)/reach); v=.5*min(1,t)+.78*h+lift
        o[x,y]=(*rgb(C[panes[q-1][0]][3 if v>.92 else 2 if v>.62 else 1 if v>.33 else 0]),255)
    for q in dark: o[q]=(10,9,16,255)
    return im
