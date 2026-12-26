# walkw.py: her walk: the same puppet as his (walk.py): one drawing per layer that only shifts, leans, waves or turns, so nothing can flicker. From behind to the front:
# far arm, boots (only their tips look out), cloak with cloud (his), gown (gown.py), bodice, near arm, hair, collar, head, locks
import math,sys
from PIL import Image
from mend_lib import poly,load
from hint2 import lum
import walk as M,arm,wave,gown,wparts,wlayers
from wlayers import at,BACK
K=(0,1,6,255); CL=(0,0,0,0); N4=M.N4; N8=M.N8; OX,OY=-2,1; RISE=M.RISE; COS=M.COS; H=wlayers.H
GOWN,ARM='fin-Wg.png','fin-Wa.png'                       # her figure without the near arm; with the slim one
SWING=dict(BACK=(-20,-6),MID=(-3,12),FRONT=(18,43))       # calmer than his
arm.SRC['W']=dict(f=ARM,S=(59.4,43),E=(58,60.6),W=(61.2,75.4),P=[(53.4,51),(60.8,51),(61.4,60),(62.2,66),(63.4,72.6),(64.4,75),(60,84.6),(53.4,84.6)],H=[(57.6,73.4),(65.6,73.4),(65.6,85),(58,85)],no=[])
def swinging(f):
    keep={n:getattr(arm,n) for n in SWING}
    for n,v in SWING.items(): setattr(arm,n,v)
    try: return f()
    finally:
        for n,v in keep.items(): setattr(arm,n,v)
def cape():
    """His cloak; the leftovers of his broader collar at its top do not come with it."""
    front,inner=M.cloak(); return {v:c for v,c in front.items() if not (v[1]<53 and v[0]<48.6 or v[1]<51)},inner
def parts():
    p=load(GOWN).load(); S=wparts.cut(); T={}; G={}
    for y in range(47,122):
        for x in range(44,84):
            if not p[x,y][3] or x+.5<at(BACK,y)-1: continue
            if y<69 or y<71 and x>=62: T[x,y]=p[x,y]
            else: G[x,y]=p[x,y]
    for n in ('lock','flock','near','farc','head'):                      # what lies over the bodice is not part of it
        for v in S[n]:
            if v in T: T[v]=(23,22,43,255)
    under={**{v:(86,90,116,255) for v in poly([(46,38),(52,34),(62,33),(66,36),(66,42),(58,44),(46,46)])},**{v:(18,17,36,255) for v in poly([(52,44),(64,43),(69,45),(70,53),(54,53)])}}
    return dict(gown=G,torso=T,arm=arm.cut('W'),cloak=cape(),under=under,**S)
def boot(k):
    """The boots of his walk, two columns shorter, only from the ankle down."""
    out={}
    for n,S in M.legs(k).items():
        B={v:c for v,c in S.items() if v[1]>=108}
        if not B: continue
        low=[x for x,y in B if y>=max(q for _,q in B)-3]; h=min(low); gone=(h+1,h+3)
        for (x,y),c in B.items():
            if x in gone: continue
            out[n,x-sum(g<x for g in gone),y]=c
    return out
def frame(k,P):
    dy=OY+RISE[k]; C={}
    def lay(S):
        for v,c in S.items():
            if 0<=v[0]<128 and 0<=v[1]<128: C[v]=c
    S0=arm.SRC['W']['S']; s=(S0[0]+OX,S0[1]+OY); kf=(k+4)%8
    def reach(j,sh):
        keep=arm.bones; arm.bones=lambda q,s_=sh:keep(q,s_)
        try: return swinging(lambda: arm.turn('W',P['arm'],j))
        finally: arm.bones=keep
    if kf in (3,4,5): FA=M.dim(reach(kf,(s[0]+7,s[1]-.6))); lay(FA)
    else: FA={}
    B=boot(k); lay({(x,y):c for (n,x,y),c in B.items() if n=='far'}); lay({(x,y):c for (n,x,y),c in B.items() if n!='far'})
    front,inner=P['cloak']; w=lambda y:M.swing(y-dy,k,4)
    lay(M.lean(M.move(inner,OX,dy),w)); lay(M.lean(M.move(M.stretch(M.warp(front,M.swell('A',k)),RISE[k],52,100),OX,OY),w))
    lay(M.move(M.stretch(gown.move(P['gown'],k),RISE[k],70,116),OX,OY)); lay(M.move(P['torso'],OX,dy))
    left={v for v,c in FA.items() if C.get(v)==c}                          # a mere sliver of the far hand beside the gown is no hand
    if len(left)<16:
        for v in left: C.pop(v,None)
    lay(M.calm(reach(k,s)))
    c=-round(1.3*COS(k)); f=round(.9*COS(k)); t=lambda y:round(max(0,min(1,(y-dy-38)/18))*(.7*c-.7*COS(k,1.1)))
    lay(M.move(P['under'],OX,dy)); hair=M.move(wave.wave('A',P['hair'],k),OX,dy); lay(hair)
    lay(M.move(P['farc'],OX+min(f,0),dy)); lay(M.move(P['farc'],OX+f,dy)); lay(M.move(P['near'],OX+c,dy)); lay(M.move(P['head'],OX,dy)); lay(M.move(P['flock'],OX,dy)); lay(M.lean(M.move(P['lock'],OX,dy),t))
    im=Image.new('RGBA',(128,128),CL); p=im.load()
    for v,col in C.items(): p[v]=col
    for x in range(20,110):                       # the soles stand on a dark line
        ys=[y for y in range(112,126) if p[x,y][3]]
        if ys and 22<lum(p[x,max(ys)]) and not (p[x,max(ys)][2]>p[x,max(ys)][0]+4): p[x,max(ys)]=K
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
        if len(G)<=8 and max(y for _,y in G)>27+dy:                     # the gaps between the crown's bolts stay open
            for v in G: p[v]=(86,90,116,255) if v[1]<50 and v[0]<62 else (12,12,29,255)
    H0=set(hair)|{v for v in M.move(P['head'],OX,dy) if v[1]<30}|set(M.lean(M.move(P['lock'],OX,dy),t))     # hair and crown have no line of their own
    for x,y in [(x,y) for x,y in C if p[x,y][3] and (x,y) not in H0 and lum(p[x,y])>24]:
        for a,b in N4:
            v=(x+a,y+b)
            if 0<=v[0]<128 and 0<=v[1]<128 and not p[v][3]: p[v]=K
    for _ in range(2):
        for v in [(x,y) for y in range(46,126) for x in range(1,127) if p[x,y][3] and (x,y) not in H0 and lum(p[x,y])<26 and sum(p[x+a,y+b][3]>0 for a,b in N4)<=1 and sum(p[x+a,y+b][3]>0 for a,b in N8)<=3]: p[v]=CL
    return im
if __name__=='__main__':
    from row import row
    P=parts()
    for k in range(8): frame(k,P).save(f'w-W-{k+1}.png')
    print(row([f'w-W-{k+1}.png' for k in range(8)],(2,0,104,126),'v1.png',4,6))
