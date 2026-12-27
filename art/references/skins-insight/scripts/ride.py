# ride.py: the four riders at the game's size (96 x 104): every layer of the walk brought there by itself (each place takes the colour that fills most of it), thigh, boot, forearm and closed hand of accepted riders in this skin's colours, the head with its hair at 0.81 of the walk's
import glob,sys
from sit import *
import limbs96 as L9
S_=.7578; OFFG=(-7,8); HS=.81
def votes(S,s=S_,A=(0,0),B=OFFG,n=7,need=.46,like=lambda c:1.25 if lum(c)>150 else 1.1 if lum(c)<10 else 1):
    X=[x for x,_ in S]; Y=[y for _,y in S]; out={}
    for y in range(max(0,int(B[1]+(min(Y)-A[1])*s)-1),min(104,int(B[1]+(max(Y)+1-A[1])*s)+2)):
        for x in range(max(0,int(B[0]+(min(X)-A[0])*s)-1),min(96,int(B[0]+(max(X)+1-A[0])*s)+2)):
            C={}
            for i in range(n):
                for j in range(n):
                    c=S.get((math.floor(A[0]+(x+(i+.5)/n-B[0])/s),math.floor(A[1]+(y+(j+.5)/n-B[1])/s)))
                    if c is not None: C[c]=C.get(c,0)+1
            if sum(C.values())>=need*n*n: out[x,y]=max(C,key=lambda c:C[c]*like(c))
    return out
def pix(im): p=im.load(); return {(x,y):p[x,y] for y in range(im.height) for x in range(im.width) if p[x,y][3]>=128}
def img(C):
    im=Image.new('RGBA',(96,104),CL); p=im.load()
    for v,c in C.items():
        if 0<=v[0]<96 and 0<=v[1]<104: p[v]=c[:3]+(255,)
    return im
spot=lambda v:(v[0]*S_+OFFG[0],v[1]*S_+OFFG[1])
FIG={'sm':dict(f=system,a=(False,),part='upper',limb=L9.system_male,neck=(66,45),file='rider6-skin-system-male-97',fist=(0,0),soft=('trunk','hip','shoulder','arm','cape','wing')),
     'sw':dict(f=system,a=(True,),part='upper',limb=L9.system_female,neck=(66,45),file='rider6-skin-system-female-97',fist=(0,2),soft=('trunk','hip','shoulder','arm')),
     'nm':dict(f=narrator,a=(False,),part='sleeve',limb=L9.narrator_male,neck=(68,44),file='rider6-skin-narrator-male-97',fist=(-2,0),soft=('lining','cloak','trunk','skirt','book','arm')),
     'nw':dict(f=narrator,a=(True,),part='sleeve',limb=L9.narrator_female,neck=(68,44),file='rider6-skin-narrator-female-97',fist=(-1,1),soft=('lining','cloak','trunk','skirt','book','arm'))}
HEADSET=('head','hair','lock'); BACK=('far-wing','cape','wing','lining')
def body(k,heads=True):
    D=FIG[k]; F=D['f'](*D['a'],part=D['part']); G=D['f'](*D['a']); C={}; T={}; leg,fore,fist=D['limb'](); dx,dy=D['fist']; A,B=D['neck'],spot(D['neck'])
    TF=votes({v:t for v,t in G.T.items()},like=lambda c:1); r=pix(Image.open(glob.glob(f"drafts/{D['file']}-2*-0.png")[0]).convert('RGBA')); r={(x+OFFG[0],y+OFFG[1]):c[:3]+(255,) for (x,y),c in r.items()}
    armfull={v for v,t in TF.items() if t=='arm'}; near={(x+a,y+b) for x,y in armfull for a in (-1,0,1) for b in (-1,0,1)}
    def lay(n,S):
        for v,c in S.items(): C[v]=c; T[v]=n
    done=False
    for n,S in F.layers:
        if n not in BACK and not done: lay('leg',leg); done=True
        if n in HEADSET:
            if n=='lock': S={v:c for v,c in S.items() if v[1]<=57 and not (v[1]>=55 and v[0]%2)}      # the front lock ends above the hand
            if heads: lay(n,votes(S,HS,A,B))
            continue
        lay(n,votes(S))
        if n=='arm':
            if fore: lay('fore',{(x+dx,y+dy):c for (x,y),c in fore.items()})
            lay('fist',{(x+dx,y+dy):c for (x,y),c in fist.items()})
    for v in list(C):                             # PixelLab's softer steps where the same part lies in its picture
        if T[v] in D['soft'] and v in r and (T[v]=='arm' or v not in near) and TF.get(v)==T[v]: C[v]=r[v]
    return C,T,F
def outline(C,T,bare=('wing','hair','lock','fist')):
    out=dict(C)
    for (x,y),c in C.items():
        if lum(c)>30 and not (T[x,y] in bare and (T[x,y]!='wing' or lum(c)>62)):
            for a,b in N4:
                if (x+a,y+b) not in C: out[x+a,y+b]=H('020306')
    return out
if __name__=='__main__':
    Z=9; b=(4,12,72,98); w,h=b[2]-b[0],b[3]-b[1]; o=Image.new('RGB',(4*(w*Z+6),h*Z),(96,112,92))
    for i,k in enumerate(FIG):
        C,T,F=body(k); im=img(outline(C,T)); im.save(f'r-{k}.png'); print(k,im.getbbox()); z=im.crop(b).resize((w*Z,h*Z),0); o.paste(z,(i*(w*Z+6),0),z)
    o.save('a.png'); print(o.size)
