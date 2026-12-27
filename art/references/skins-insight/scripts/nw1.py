# nw1.py: the pattern of the Narrator's woman strictly from the side: his cloak, hood, book and cut of the coat; her own narrow shoulders, breast and waist, slim arm and legs, her face and the honey blond hair that falls out of the hood
import sys
from fin import *
import nmwalk as M, nflegs
P=M.P; WH=dic=None
def warp(S,man,her,y0,y1,fallback=None):
    """whole rows brought from [back, front] of the man to [back, front] of the woman"""
    def at(Q,y):
        for (ya,a,b),(yb,c,d) in zip(Q,Q[1:]):
            if ya<=y<=yb: t=(y-ya)/(yb-ya) if yb>ya else 0; return a+(c-a)*t,b+(d-b)*t
        return Q[0][1:] if y<Q[0][0] else Q[-1][1:]
    out={}; R={}
    for (x,y),c in S.items(): R.setdefault(y,{})[x]=c
    for y,r in R.items():
        a,b=at(man,y); c,d=at(her,y); lo,hi=min(r),max(r)
        for X in range(math.floor(c+(lo-a)*(d-c)/(b-a))-1,math.ceil(d+(hi-b)*(d-c)/(b-a))+2):
            x=round(a+(X-c)*(b-a)/(d-c))
            if x in r: out[X,y]=r[x]
    return out
MAN=[(40,59,77),(66,59,77),(94,52,74)]; HER=[(40,62,75.4),(46,61.6,77.6),(50,61.4,79.2),(53,61.8,79.2),(56,62.6,77.8),(60,63.4,76),(65,63.4,75.6),(69,61.6,76),(75,59,75.6),(94,52,74)]
MANF=[(40,60,77),(66,68,77.6),(94,69,81)]; HERF=[(40,60,77),(66,67,76),(94,69,81)]
SHO=lambda y:.90+.10*max(0,min(1,(y-48)/30))
def shoulders(S,cx=73): 
    out={}; R={}
    for (x,y),c in S.items(): R.setdefault(y,{})[x]=c
    for y,r in R.items():
        k=SHO(y)
        for X in range(round(cx+(min(r)-cx)*k)-1,round(cx+(max(r)-cx)*k)+2):
            x=round(cx+(X-cx)/k)
            if x in r: out[X,y]=r[x]
    return out
HB=['3a1f10','6e4123','96603a','b9793f','d19b5a','e6bd6c']        # hair
def strand(P0,w0,w1,n=60,cols=HB,light=.5):
    pts=[]; cr=lambda a,b,c,d,t:.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t**3); Q=[P0[0]]+P0+[P0[-1]]
    for i in range(len(P0)-1):
        for j in range(n): t=j/n; pts.append((cr(Q[i][0],Q[i+1][0],Q[i+2][0],Q[i+3][0],t),cr(Q[i][1],Q[i+1][1],Q[i+2][1],Q[i+3][1],t),(i+t)/(len(P0)-1)))
    V={}
    for i,(x,y,t) in enumerate(pts):
        a,b=pts[max(0,i-3)],pts[min(len(pts)-1,i+3)]; dx,dy=b[0]-a[0],b[1]-a[1]; L=math.hypot(dx,dy) or 1; nx,ny=-dy/L,dx/L; w=(w0+(w1-w0)*t**1.4)/2
        for k in range(-10,11):
            u=k/10; V.setdefault((math.floor(x+nx*u*w),math.floor(y+ny*u*w)),[]).append(.42-.38*u+.22*math.sin(t*9+u*2)+(-.25 if abs(u)>.9 and w>1 else 0))
    return {v:H(cols[max(0,min(len(cols)-1,round(sum(q)/len(q)*(len(cols)-1))))]) for v,q in V.items()}
COL={'G':'d7b974','g':'a28859','h':'b9793f','H':'d19b5a','e':'e6bd6c','j':'6e4123','d':'5a3626','s':'8a5744','m':'bc8770','l':'dda587','L':'e8b592','b':'2f1e15','W':'dff5ec','T':'2d9d93','t':'5fd0c4','r':'a34f49','R':'c4746a','k':'0d0d1f','c':'1c1a22','S':'8d8d97'}
FACE=("......GGgg..",
      ".....Gkjss..",
      "....Gjhsmm..",
      "...Gjhsmll..",
      "...GjHbbbl..",
      "..GjhHWTbl..",
      "..GjHmlllL..",
      ".GjhHlLLlLL.",
      ".GjHelLLllm.",
      ".GjHHmlLlm..",
      "GjhHemllrr..",
      "GjheHmmlRR..",
      "GjHehsmllm..",
      "GjHHhdsmm...",
      ".GjHHhcSSc..",
      ".GjhHHcSc...")
def head():
    h=dict(P['head'])
    for y in range(24,44):
        for x in range(70,83):
            if (x,y) in h and (x-70>=0) and (y>=25): h.pop((x,y))
    for j,r in enumerate(FACE):
        a=min(i for i,c in enumerate(r) if c!='.')
        for x in range(66,70+a):
            if (x,25+j) not in h: h[x,25+j]=H('161632')
        for i,c in enumerate(r):
            if c!='.': h[70+i,25+j]=H(COL[c])
    for y in range(41,46):
        for x in range(69,78): h.setdefault((x,y),H('1c1a22'))
    return h
def pattern():
    C={}; lay=C.update; ox,oy=-M.OFF[0],-M.OFF[1]
    L=nflegs.legs(0); lay(shoulders(P['lining']));
    for n in ('far','near'):
        if n in L: lay(move(L[n],ox,oy))
    lay(warp(P['far'],MANF,HERF,60,94)); lay(warp(P['trunk'],MAN,HER,40,68)); lay(warp(P['near'],MAN,HER,66,94)); lay(M.book(57,67))
    arm={}
    im=Image.new('RGBA',(128,128),CL); q=im.load()
    for v,c in P['arm'].items(): q[v]=c
    t=Image.new('RGBA',(128,128),CL); put(t.load(),im,(61,45),(63,45.6),.80,.95,soft=False); q=t.load()
    for y in range(128):
        for x in range(128):
            if q[x,y][3]: arm[x,y]=q[x,y]
    lay(M.lined(arm,set(C))); lay(shoulders(P['outer'])); lay(head())
    lay(strand([(77.6,41),(79,45),(78.4,49),(80,53),(79,57)],2.4,1.0,cols=['3a1f10','6e4123','96603a','b9793f','d19b5a']))
    for j,row in enumerate(('.GG.','GggG','gPEg','gbbg','.gg.')):
        for i,c in enumerate(row):
            if c!='.': C[74+i,42+j]=H({'G':'ebd7a3','g':'b79b61','P':'2f1e15','E':'f9efcf','b':'8c744f'}[c])
    lay(strand([(73.4,37),(72.4,42),(72.8,47),(74.6,52),(73,57),(74.4,61)],4.0,1.0))
    return finish(C)
if __name__=='__main__':
    im=pattern(); im.save('nw-p1.png'); print(im.getbbox())
    from grid import grid
    print(grid([im],(14,12,96,126),'b.png',9))
