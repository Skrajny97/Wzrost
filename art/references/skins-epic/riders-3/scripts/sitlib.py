# sitlib.py: shared by the riders made from the new walks: layers of a walk (reszta-*/…walk.py) seated at the walk's full size, placed on the game's 96 x 104 canvas, first look on the horse
import importlib.util,math,os,sys
S='/tmp/claude-0/s/948221237035/scratchpad/skins/'
from PIL import Image
K=(0,1,6,255); CL=(0,0,0,0); N4=((1,0),(-1,0),(0,1),(0,-1)); N8=[(a,b) for a in (-1,0,1) for b in (-1,0,1) if a or b]
H=lambda h:tuple(int(h[i:i+2],16) for i in (0,2,4))+(255,); lum=lambda c:(3*c[0]+6*c[1]+c[2])/10
OFF=(-7,8); SCALE=.7578
def module(path,name,extra=()):
    """a script of another folder as a module, run in its own folder"""
    d=os.path.dirname(path); keep,wd=list(sys.path),os.getcwd(); sys.path[:0]=[d,*extra]; os.chdir(d)
    try: s=importlib.util.spec_from_file_location(name,path); m=importlib.util.module_from_spec(s); s.loader.exec_module(m); return m
    finally: os.chdir(wd); sys.path[:]=keep+[p for p in sys.path if p not in keep]
def raised(A,sh,up,fore):
    """an arm of the class Arm with the upper arm and the forearm at given angles"""
    E=A.pt(sh,up,A.UP); W=A.pt(E,fore,A.FO); keep=A.bones; A.bones=lambda k,s:(sh,E,W)
    try: return A.turn(0,sh)
    finally: del A.bones
def grow(S_,n):
    for _ in range(n): S_=S_|{(x+a,y+b) for x,y in S_ for a in (-1,0,1) for b in (-1,0,1)}
    return S_
def scaled(src,s,a,b,sy=None,need=.45,n=6,like=lambda c:1.0):
    """a layer smaller about its point a, laid with a on b: every place takes the colour that fills most of it"""
    sy=sy or s; X=[x for x,_ in src]; Y=[y for _,y in src]; out={}
    for y in range(int(b[1]+(min(Y)-a[1])*sy)-1,int(b[1]+(max(Y)-a[1])*sy)+3):
        for x in range(int(b[0]+(min(X)-a[0])*s)-1,int(b[0]+(max(X)-a[0])*s)+3):
            C={}
            for i in range(n):
                for j in range(n):
                    v=(math.floor((x+(i+.5)/n-b[0])/s+a[0]),math.floor((y+(j+.5)/n-b[1])/sy+a[1])); c=src.get(v)
                    if c: C[c]=C.get(c,0)+1
            if sum(C.values())>=need*n*n: out[x,y]=max(C,key=lambda c:C[c]*like(c))
    return out
def thigh(S_,R):
    """R: colours from the upper edge to the lower one"""
    out={}
    for x,y in S_:
        up=min(d for d in range(1,60) if (x,y-d) not in S_); dn=min(d for d in range(1,60) if (x,y+d) not in S_); out[x,y]=H(R[min(len(R)-1,int(up/(up+dn)*len(R)))])
    for x,y in S_:
        if any((x+a,y+b) not in S_ for a,b in N4): out[x,y]=K
    return out
def draw(C,size=(128,128)):
    im=Image.new('RGBA',size,CL); p=im.load()
    for (x,y),c in C.items():
        if 0<=x<size[0] and 0<=y<size[1]: p[x,y]=c
    return im
def place(im,off=OFF):
    o=Image.new('RGBA',(96,104),CL); lost=0; p=im.load(); t=o.load()
    for y in range(im.height):
        for x in range(im.width):
            if p[x,y][3]>=128:
                v=(x+off[0],y+off[1])
                if 0<=v[0]<96 and 0<=v[1]<104: t[v]=p[x,y][:3]+(255,)
                else: lost+=1
    return o,lost
def look(im,out,off=OFF,z=8):
    """the seated figure large and, softly reduced, on the horse"""
    sys.path[:0]=[S+'ride3',S+'ride2']
    from soft import soft
    from ride_finish import horse
    o,l=place(soft(im,97),off); h=horse(o); w=108*z; A=Image.new('RGB',(w+6+h.width*6,126*z),(40,48,34)); g=Image.new('RGBA',(128,128),(40,48,34,255)); g.alpha_composite(im); A.paste(g.convert('RGB').crop((0,0,108,126)).resize((w,126*z),0),(0,0)); u=Image.new('RGBA',h.size,(40,48,34,255)); u.alpha_composite(h); A.paste(u.convert('RGB').resize((h.width*6,h.height*6),0),(w+6,126*z-h.height*6)); A.save(out); print('lost',l,'box',o.getchannel('A').getbbox(),A.size); return o
FIST=("..kkkkk.",".kaaaa9k","kaaaaa9k","kaaaa995","kaaa9k95","k9a9k955",".k9k955.","..5555..")
SKIN={'k':'5b3324','a':'eab087','9':'cb8e71','5':'8a5a45'}
def fist(p,x,y,F=FIST):
    """a closed hand as a pattern"""
    for j,r in enumerate(F):
        for i,c in enumerate(r):
            if c!='.': p[x+i,y+j]=H(SKIN[c])
def store(im,M,name,out='mk.png'):
    im.save(f'{name}.png'); m=Image.new('L',im.size,0); t=im.copy(); u=t.load()
    for v in M:
        if 0<=v[0]<im.width and 0<=v[1]<im.height:
            m.putpixel(v,255)
            if (v[0]+v[1])%3==0: u[v]=(255,0,200,255)
    m.save(f'{name}-mask.png'); t.save(out)
