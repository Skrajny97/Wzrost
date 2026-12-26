# walk.py <A|B> …: the walk of the new Gniew Niebios put together. The legs are PixelLab's walk on the even skeleton; everything above is one drawing per layer that only shifts, leans or waves, so nothing can flicker:
# far arm, far panel, far leg, (A: cloak), near leg, torso with near panel (B: and train), near arm, hair, collar, head with crown
import json,math,sys
from PIL import Image
from mend_lib import poly,load
from hint2 import lum
from tint import ramp
from dye import CLOAK,ROBE
import arm,wave,hems
from layers import robe,silver
K=(0,1,6,255); CL=(0,0,0,0); N4=((1,0),(-1,0),(0,1),(0,-1)); N8=[(a,b) for a in (-1,0,1) for b in (-1,0,1) if a or b]
OFF={'A':(-2,1),'B':(-7,0)}; RISE=(0,-1,-2,-1)*2; EV='/tmp/claude-0/s/948221237035/scratchpad/skins/even/'; COS=lambda k,l=0:math.cos(math.pi*k/4-l)
# ---- legs: (polygon, lean at the sole) of the near and the far leg in each frame
LEGS={
 0:dict(near=([(56,69),(72,69),(73,76),(77,84),(80,90),(81,100),(82,106),(91,117),(91,124),(72,124),(71,110),(67.6,105),(67,98),(64.6,90),(62.6,87.6),(58,80)],3),far=([(50,69),(56,69),(58,80),(62.6,87.6),(60.6,94),(56.6,101),(50.6,107),(42,110.6),(40.6,122),(33,123),(28,111),(29,105),(39,95),(49,87)],-1)),
 1:dict(near=([(56,69),(72.6,69),(73,84),(75.6,90),(76,100),(76,107),(74.6,113),(83.6,119),(83.6,124),(64.4,124),(64.4,105),(62.4,101.4),(60,97),(58,84)],-1),far=([(55,84),(58,84),(60,97),(62.4,101.4),(60.6,105),(56,107.6),(50,111),(49,122),(44,123),(39,117),(36,111),(37.6,106),(47,97),(53,93)],0)),
 2:dict(near=([(52,66),(78,66),(82,84),(82,96),(74,107),(68,110),(75,118.6),(75,124.6),(55,124.6),(52,115)],-3)),
 3:dict(near=([(54,68),(68,68),(68,88),(66.4,97),(62.6,103.4),(61,108.6),(57,111.6),(54.6,117),(61.6,119),(61.6,124),(43.6,124),(43.6,115),(46.6,107),(49.6,100),(54,95)],-3),far=([(68,68),(80,79),(81.6,90),(82.6,98),(80.6,104.6),(78,107.4),(77.6,114),(84.6,117),(84.6,122),(67.6,122),(67.6,110),(69.6,98),(68.4,89)],1)),
 4:dict(near=([(51,69),(63.4,69),(64,86),(61.6,94),(56,101),(50.6,107),(43,110),(39.6,112),(39.6,122),(33,123),(27.6,112),(28.4,106),(39,96),(48,90),(49.6,82)],-1),far=([(63.4,69),(72,69),(75,78),(79.4,88),(81,100),(81.6,106),(80,112),(91.6,118.6),(91.6,124),(72,124),(71,110),(67.6,105),(67.6,96),(64,88)],3)),
 5:dict(near=([(53,69),(72,69),(73,84),(75.4,92),(75.4,100.4),(63,100.4),(61.6,104.4),(57,107.6),(51,111),(50.6,122),(46,123),(41,111),(41,107),(50,98),(56,93),(55,82)],0),far=([(61.8,100.4),(75.6,100.4),(75.6,106),(73,113),(80.6,118.6),(80.6,124),(63.4,124),(63.4,108),(61.6,104.6)],0)),
 6:dict(near=([(52,66),(78,66),(82,84),(82,96),(74,107),(68,110),(75,118.6),(75,124.6),(55,124.6),(52,115)],-3)),
 7:dict(near=([(56,68),(74,68),(76.4,78),(80.6,86),(82.6,96),(80.6,105),(77.4,110),(76.6,115),(83.6,118.6),(83.6,124),(66,122),(65.6,112),(68,100),(68.6,92),(66.4,89),(62,84)],1),far=([(54,84),(62,84),(66.4,89),(66.4,94),(62.6,103.4),(61,108.6),(56,113),(55.4,116.4),(61.6,119),(61.6,124),(43.6,124),(43.6,115),(46.6,107),(49.6,100),(54,94)],-3))}
green=lambda c:c[1]>c[0]+14 and c[1]>c[2]+10; skin=lambda c:c[0]>c[2]+22 and c[0]>c[1]+12 and lum(c)>60
def legs(k):
    """{'near': {pixel: colour}, 'far': …}: cut from PixelLab's frame, the soles brought onto the road's pace"""
    p=load(f'{EV}e-lw4471-{k+1}.png').load(); out={}
    for n in ('near','far','heel'):
        if n not in LEGS[k]: continue
        P,d=LEGS[k][n]; S={}
        for x,y in poly(P):
            c=p[x,y]
            if not c[3] or y<69 and False: continue
            if (green(c) or c[1]>c[0]+3 and c[1]>c[2]+3) and y>98: c=(31,29,28,255) if lum(c)>12 else K
            elif green(c) or skin(c) and y<90: c=(14,25,48,255)     # sleeve and hand of the green jacket: trousers behind them
            r,g,b=c[:3]                           # what is left of that hand and jacket: brown and green points on the trousers and on their outline
            if y<94 and r>b+2: c=(10,19,33,255)
            elif g>r+3 and g>b+2: c=K if lum(c)<20 else (10,19,33,255) if y<94 else (31,29,28,255)
            t=max(0,min(1,(y-80)/38)); S[x+round(d*t),y]=c
        for _ in range(2):
            for v in [v for v in S if sum((v[0]+a,v[1]+b) in S for a,b in N8)<=2]: S.pop(v)
        out[n]=S
    return out
def calm(S):
    """A single silver point standing on the silver line of a cuff goes back into the cloth."""
    from layers import silver
    bright=lambda v: v in S and silver(S[v]); out=dict(S)
    for (x,y) in S:
        if bright((x,y)) and not bright((x-1,y)) and not bright((x+1,y)):
            for s in (1,-1):
                if bright((x,y+s)) and bright((x-1,y+s)) and bright((x+1,y+s)) and not bright((x,y-s)):
                    c=S.get((x-1,y)) or S.get((x+1,y))
                    if c: out[x,y]=c
                    else: out.pop((x,y),None)
    return out
def lean(src,f):
    """Rows of a drawing shifted by f(y)."""
    out={}
    for (x,y),c in src.items(): out[x+f(y),y]=c
    return out
def stretch(src,dy,y0,y1):
    """The upper end rises by dy, the lower end stays: whole rows, one doubled for every pixel."""
    if not dy: return src
    R={}
    for (x,y),c in src.items(): R.setdefault(y,{})[x]=c
    lo,hi=min(R),max(R); out={}
    for Y in range(lo+min(dy,0),hi+1+max(dy,0)):
        t=max(0,min(1,(Y-y0)/(y1-y0))); y=round(Y-dy*(1-t))
        for x,c in R.get(y,{}).items(): out[x,Y]=c
    return out
def move(src,dx,dy): return {(x+dx,y+dy):c for (x,y),c in src.items()}
def dim(src,f=.7): return {v:(int(c[0]*f),int(c[1]*f),int(c[2]*f*1.04),255) if lum(c)>6 else c for v,c in src.items()}
def edge(src):
    out=dict(src)
    for x,y in src:
        for a,b in N4: out.setdefault((x+a,y+b),K)
    return out
# ---- the still drawings
NECK={'A':[(56,-2),(86,-2),(86,27),(79.4,30),(79.4,41),(76,44),(74.6,51),(72,51),(69,46),(66,41.4),(63.4,37.4),(62,33),(60,26.6),(56,25)],'B':[(61,-1),(91,-1),(91,28),(84.4,31),(84.4,42),(81,45),(79.6,52),(77,52),(74,47),(71,42.4),(68.4,38.4),(67,34),(65,27.6),(61,26)]}
NEAR={'A':[(53,35),(59,35),(59,36),(60,36),(60,37),(61,38),(66,38),(66,39),(67,39),(67,40.5),(68.6,41),(69,42),(70,42),(70,43.6),(71,44),(72.4,45.4),(72,47.6),(70.6,48.6),(70,51.6),(52,52),(50,53),(44,53),(44,52.4),(43,52),(42,51),(42,49),(41,49),(41,46),(42,46),(42,45),(43,45),(43,42),(44,42),(44,40),(45,40),(45,39),(46,39),(46,38),(47,38),(47,37),(51,37),(52,36)],
 'B':[(56,36),(62,36),(62,37),(63,38),(66,38),(70,38),(70,39),(71,39),(71,40.4),(72,41),(72,42),(73.4,43),(74,43),(75,44),(76,45),(77,46),(77,50),(75,50.6),(74,51.8),(62,52.6),(61,54),(60,56),(57,56),(57,55),(56,54),(54,55),(52,55),(52,54),(48,54),(48,53),(47,53),(47,52),(46,52),(46,51),(45,51),(45,46.6),(46,46),(47,46),(47,45),(48,45),(48,41),(49,41),(49,40),(53,40),(53,39),(54,39),(54,38),(55,37)]}
SHADE={'A':[(47,37),(52,34),(62,30),(65,33),(65,39),(58,41),(47,42)],'B':[(47.6,40),(50,38),(57,35),(67,31),(70,34),(70,40),(63,42),(52,46),(47.6,46.4)]}      # the hair's own shade above the collar
UNDER={'A':[(56,37),(64,37),(68,41),(72,46),(73.4,52),(56,52)],'B':[(61,38),(69,38),(73,42),(77,47),(78.4,53),(61,53)]}      # shade under the collar beside the neck
FARC={'A':[(74.4,33),(88,33),(88,53),(75.4,53),(74.6,46)],'B':[(79.4,34),(93,34),(93,54),(80.4,54),(79.6,47)]}
def still(d):
    p=load(f'fin-{d}.png').load(); N=poly(NEAR[d]); skin=lambda c:c[0]>c[2]+14; near={v:p[v] for v in N if p[v][3] and not skin(p[v])}; hs={v:c for v,c in wave.hair(d).items() if v not in N}
    head={v:p[v] for v in poly(NECK[d]) if p[v][3] and v not in hs and v not in near}; far={v:p[v] for v in poly(FARC[d]) if p[v][3] and v not in head}
    under={**{v:(86,90,116,255) for v in poly(SHADE[d])},**{v:(24,23,44,255) for v in poly(UNDER[d])}}; return dict(hair=hs,head=head,near=near,farc=far,under=under)
def cloak():
    p=load(CLOUD).load(); S={v:p[v] for v in poly([(28,49),(53,49),(53,100),(52.4,113),(50.6,122),(0,122),(0,92),(34,84),(44,54)]) if p[v][3] and not (v[0]>=47 and v[1]>=103 and lum(p[v])<46)}; B0=poly([(47,50),(62,50),(62,92),(59,99),(54,104),(47,107.6),(44,96)]); back={v:K if v[1]>92 and any((v[0]+a,v[1]+b) not in B0 for a,b in N4) else ramp(CLOAK,.10 if (v[0]*2-(v[1]-50)*.3)%9>1.4 else .2)+(255,) for v in B0}
    return S,back
CLOUD='fin-A2.png'
AWAY=(1,.5,0,.5)*2
def swing(y,k,reach,top=52,length=66,power=1.25): t=max(0,(y-top)/length); return -round(reach*AWAY[k]*t**power)
def warp(S,f):
    """A drawing swollen by less than two pixels: every place takes the pixel that drifted there, so no holes and no new colours."""
    X=[x for x,_ in S]; Y=[y for _,y in S]; out={}
    for y in range(min(Y)-3,max(Y)+4):
        for x in range(min(X)-3,max(X)+4):
            dx,dy=f(x,y); v=(x-round(dx),y-round(dy))
            if v in S: out[x,y]=S[v]
    return out
def robe_b(y,k): return round((2.4*max(0,min(1,(y-70)/34))**1.15)*math.cos(math.pi*k/4-.35-max(0,(y-96)/26)*1.1)*(1-.35*max(0,(y-104)/16)))
CP=poly(hems.CLOUDB)
def B_CLOUD(v,c): return v in CP and not (c[2]>c[0]+24 and lum(c)<100)
def breath(k,lag=0): return .5+.5*math.sin(math.pi*k/4+lag)          # once in a whole cycle
def swell(d,k):
    if d=='A': return lambda x,y: (-1.5*breath(k)*max(0,min(1,(30-x)/18)) if y>100 else 0, -1.3*breath(k,-1.2)*math.exp(-((x-26)**2/90+(y-103)**2/40)) if y>94 and x<34 else 0)
    return lambda x,y: (-1.5*breath(k)*max(0,min(1,(34-x)/18)), -1.3*breath(k,-1.2)*math.exp(-((x-31)**2/70+(y-108)**2/30)))
def frame(d,k,parts,drop=None):
    ox,oy=OFF[d]; dy=oy+RISE[k]; C={}; L=legs(k); A=d=='A'
    if drop: L={n:{v:c for v,c in S.items() if v not in drop} for n,S in L.items()}
    def lay(S):
        for v,c in S.items():
            if 0<=v[0]<128 and 0<=v[1]<128: C[v]=c
    S0=arm.SRC[d]['S']; s=(S0[0]+ox,S0[1]+oy); kf=(k+4)%8
    def reach(src,j,sh,ddx=0):
        keep=arm.bones; arm.bones=lambda q,s_=sh:keep(q,s_)
        try: return move(arm.turn(d,src,j),ddx,0)
        finally: arm.bones=keep
    if kf in (3,4,5): lay(dim(reach(parts['arm'],kf,(s[0]+3,s[1]))))                       # the far arm, only when it is in front
    body,far,E=parts['robe']; back=COS(k,.35)
    fp=lambda y:round(-2.2*max(0,(y-69)/30)**1.1*back)
    lay(lean(move(stretch(far,RISE[k],69,99),ox,oy),fp))
    if not A:                                     # nothing of a leg shows behind the back edge of the robe
        N0=lean(move(stretch({v:c for v,c in body.items() if not B_CLOUD(v,c)},RISE[k],69,114),ox,oy),lambda y:robe_b(y,k)); left={}
        for x,y in N0: left[y]=min(left.get(y,999),x)
        L={n:{v:c for v,c in S.items() if v[1]<69 or v[1]>118 or v[0]>=left.get(v[1],0)} for n,S in L.items()}
    if 'far' in L: lay(L['far'])
    if A:
        front,inner=parts['cloak']; w=lambda y:swing(y-dy,k,4)
        lay(lean(move(inner,ox,dy),w)); lay(lean(move(stretch(warp(front,swell('A',k)),RISE[k],52,100),ox,oy),w))
    lay(L['near'])
    if A: lay(lean(move(stretch(body,RISE[k],69,100),ox,oy),lambda y:round(2.4*max(0,(y-70)/30)**1.15*back)))
    else:
        CL_=move(warp(parts['cloud'],swell('B',k)),ox+5+robe_b(114,k),oy); xr=max(x for x,_ in CL_)-3; lay({v:c for v,c in N0.items() if v[1]<118 and not (v[1]>=113 and v[0]<xr)}); lay(CL_)
    lay(calm(reach(parts['arm'],k,s)))
    H=parts['still']; lay(move(H['under'],ox,dy)); lay(move(wave.wave(d,H['hair'],k),ox,dy)); c=-round(1.6*COS(k)); f=round(.9*COS(k)); lay(move(H['farc'],ox+min(f,0),dy)); lay(move(H['farc'],ox+f,dy)); lay(move(H['near'],ox+c,dy)); lay(move(H['head'],ox,dy))
    im=Image.new('RGBA',(128,128),CL); p=im.load()
    if drop is None:                              # slivers of a leg that robe and cloak hide are left out from the start
        drop=set()
        for n in ('far','near'):
            V={v for v,c in L.get(n,{}).items() if C.get(v)==c}
            while V:
                q=V.pop(); G={q}; Q=[q]
                while Q:
                    x,y=Q.pop()
                    for a,b in N8:
                        u=(x+a,y+b)
                        if u in V: V.remove(u); G.add(u); Q.append(u)
                if len(G)<26: drop|=G
        if drop: return frame(d,k,parts,drop)
    for v,col in C.items(): p[v]=col
    for x in range(20,110):                       # the soles stand on a dark line
        ys=[y for y in range(112,126) if p[x,y][3]]
        if ys and lum(p[x,max(ys)])>22 and not (p[x,max(ys)][2]>p[x,max(ys)][0]+4): p[x,max(ys)]=K
    free={(x,y) for y in range(128) for x in range(128) if not p[x,y][3]}; Q=[(0,0)]; seen={(0,0)}           # no pinholes between the layers
    while Q:
        x,y=Q.pop()
        for a,b in N4:
            v=(x+a,y+b)
            if v in free and v not in seen: seen.add(v); Q.append(v)
    shut=free-seen
    while shut:
        q=shut.pop(); G={q}; Q=[q]
        while Q:
            x,y=Q.pop()
            for a,b in N4:
                u=(x+a,y+b)
                if u in shut: shut.remove(u); G.add(u); Q.append(u)
        if len(G)<=8:
            for v in G: p[v]=(86,90,116,255) if v[1]<50 and v[0]<60 else (12,12,29,255)
    H0={v for v in move(wave.wave(d,H['hair'],k),ox,dy)}|{v for v in move(H['head'],ox,dy) if v[1]<30}     # hair and crown have no line of their own
    for x,y in [(x,y) for x,y in C if p[x,y][3] and (x,y) not in H0 and lum(p[x,y])>24]:
        for a,b in N4:
            v=(x+a,y+b)
            if 0<=v[0]<128 and 0<=v[1]<128 and not p[v][3]: p[v]=K
    for v in [(x,y) for y in range(16,60) for x in range(1,100) if p[x,y][3] and lum(p[x,y])<14 and sum((x+a,y+b) in H0 for a,b in N4)>=2 and (x,y) not in H0]: p[v]=(86,90,116,255)
    for _ in range(2):
        for v in [(x,y) for y in range(46,126) for x in range(1,127) if p[x,y][3] and (x,y) not in H0 and lum(p[x,y])<26 and sum(p[x+a,y+b][3]>0 for a,b in N4)<=1 and sum(p[x+a,y+b][3]>0 for a,b in N8)<=3]: p[v]=CL
    return im
def parts(d): return dict(arm=arm.cut(d),robe=robe(d),still=still(d),**({'cloak':cloak()} if d=='A' else {'cloud':hems.B()}))
if __name__=='__main__':
    from row import row
    for d in sys.argv[1:]:
        P=parts(d)
        for k in range(8): frame(d,k,P).save(f'w-{d}-{k+1}.png')
        print(d,row([f'w-{d}-{k+1}.png' for k in range(8)],(2,0,104,126),f'v{1 if d=="A" else 2}.png',4,6))
