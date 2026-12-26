# walk_dm.py: the walk of Duch Gór, him. Back to front: far arm, deep water, far leg, the bright fall, foam with drops, near leg, trunk with hip plates, near arm, ridge with its shelf and icicles, firs, head, hair, beard, the mossy boulder of the shoulder
import sys,subprocess
from lib import *
from walker import *
import layers_dm as l, water as wa, foam3 as fm
OX,OY=-10,0                                       # the drawing's hip (70) onto the skeleton's (60)
LEGS={
 0:dict(near=([(52,69),(71,69),(74,78),(78.6,88),(81,91),(81,104),(79.6,108),(80,114),(91.6,118),(91.6,124),(71,124),(71,112),(68,106.6),(64.6,105),(63,99),(60.6,95),(56,88),(52.6,80)],4),far=([(50,76),(52.6,80),(56,88),(60.6,95),(63,99),(60.6,103.6),(55,106),(51,107),(46,109),(42,113),(41,122),(31,122),(28,111),(29,104),(38,96),(40,92),(45,88),(49,80)],-1)),
 1:dict(near=([(54,69),(71,69),(74,78),(76,88),(77,91),(77,105),(75,108),(75,114),(84,118),(84,124),(63,124),(63,112),(61.6,107),(59.6,105),(60,98),(58,93),(55,88),(53,80)],0),far=([(53,80),(55,88),(58,93),(60,98),(59.6,106),(54,108),(50,112),(47,116),(50,122),(40,122),(36,112),(36,105),(45,96),(49,90),(50,84)],0)),
 2:dict(near=([(50,66),(82,66),(82,100),(74,106.6),(67,111),(66,116),(73,118),(73,125),(51,125),(50,112)],0)),
 3:dict(near=([(48,69),(66,69),(67.6,80),(67.6,90),(66,96),(63.6,104),(62,108),(57.6,112),(56,115),(62,119),(62,126),(41,126),(41,116),(45,110),(45.6,104),(45,95),(48,88)],-1),far=([(66,69),(75,73),(82,82),(85,88),(85,99),(81,103),(78.6,107),(77,114),(85,118),(85,123),(65,123),(65,114),(67,108),(66,103),(65,95),(67.6,90),(67.6,80)],1)),
 4:dict(near=([(47,70),(66,69),(66.6,80),(64,88),(60,96),(57,104),(52,107),(47,109),(41,113),(39,116),(40.6,124),(30,124),(26,112),(26.6,106),(38,98),(39,92),(44,89),(46,80)],-1),far=([(66,69),(73,71),(77.6,80),(80,88),(83,94),(83,104.6),(81,108),(80.6,114),(92,118),(92,124),(71,124),(71,110),(65.6,106.6),(65.6,98),(62,93),(64,88),(66.6,80)],4)),
 5:dict(near=([(50,69),(72,69),(76,78),(77,90),(77,99.4),(68,99.4),(61,101),(61,107),(55,109),(51,113),(49,116),(49.6,124),(41,124),(37,113),(36.6,106),(46,98),(47.6,93),(51,88),(50,80)],0),far=([(60.6,99.4),(77,98.6),(77,106),(73,108),(73,114),(81,118),(81,124),(60,124),(60,108),(60.6,104)],3)),
 6:dict(near=([(50,66),(82,66),(82,98),(76,105),(70,107),(67,112),(73,118),(73,125),(51,125),(50,108)],0)),
 7:dict(near=([(54,68),(75,69),(78.6,80),(81,86),(83,90),(82,103),(78,105),(77.6,114),(87,117),(87,124),(64.6,124),(64.6,114),(67,107),(64.6,103),(65,98),(60,92),(55,85),(53,78)],1),far=([(51,78),(53,80),(55,85),(60,92),(65,98),(62,105),(58,109),(55,113),(60.6,118),(60.6,124),(41,124),(41,116),(45,110),(46,104),(46,96),(50,91),(50,84)],-1))}
mag=lambda c:c[0]>c[1]+12 and c[2]>c[1]+7
def src(k):
    p=dic(load(f'ld2-{k+1}.png'))
    if k==5: q=dic(load('ld3-6.png')); p={**{v:c for v,c in p.items() if v[1]<93},**{v:c for v,c in q.items() if v[1]>=93}}
    return p
def legs(k):
    p=src(k); out={}
    for n in ('near','far'):
        if n not in LEGS[k]: continue
        P,d=LEGS[k][n]; S={}; own={v[1]:[] for v in p}; made=[]
        for v in poly(P):
            if v in p and not mag(p[v]): own.setdefault(v[1],[]).append(v[0])
        for v in poly(P):
            c=p.get(v)
            if not c: continue
            x,y=v; L=lum(c)
            if mag(c):
                xs=own.get(y,[])
                if not (any(0<x-q<12 for q in xs) and any(0<q-x<12 for q in xs)): continue      # what the jacket covered counts only between trousers on both sides
                c=H('273527') if y<97 else H('1d2a1e') if y<101 else K
            elif c[0]-c[1]>9 and L>84 and c[0]<c[2]+60 and c[2]>c[1]-22: c=(int(min(255,L*1.05)),int(L*1.0),int(L*.84),255)          # pinkish fur back to cream
            rim=any((x+a,y+b) not in p for a,b in N4)
            if rim and (max(c[:3])-min(c[:3])<26 and L<150 or L<60): c=K
            t=max(0,min(1,(y-80)/38)); S[x+round(d*t),y]=c
        for _ in range(2):
            for v in [v for v in S if sum((v[0]+a,v[1]+b) in S for a,b in N8)<=2]: S.pop(v)
        for _ in range(2):
            for x in range(20,100):
                for y in range(84,124):
                    if (x,y) not in S:
                        nb=[S[x+a,y+b] for a,b in N4 if (x+a,y+b) in S]
                        if len(nb)>=3: S[x,y]=sorted(nb,key=lum)[1]
        for (x,y) in [v for v in S if v[1]>88 and lum(S[v])>60]:
            for a,b in N4:
                if (x+a,y+b) not in S and (x+a,y+b) not in p: S[x+a,y+b]=K
        if k==4 and n=='near': S={v:c for v,c in S.items() if not (v[0]<50 and v[1]<82)}
        stands=(n=='near' and k in (0,1,2,3,6)) or (n=='far' and k in (4,5,7))
        if stands:                                # every standing sole on one line; the whole leg moves, its upper end lies under the hip plate
            rows={}
            for _,y in S: rows[y]=rows.get(y,0)+1
            lo=max(y for y,n_ in rows.items() if n_>=9); S={(x,y+122-lo):c for (x,y),c in S.items() if y<=lo}
        elif max(y for _,y in S)>122:             # the toe that pushes off stays on the road, not under it
            q=max(y for _,y in S)-122; S={(x,y-q):c for (x,y),c in S.items()}
        out[n]=S
    return out
BOULDER=[(51,41),(55,37.6),(62,36.4),(67,41.6),(71,50),(70,55.6),(63,55),(56,52.6),(51,50)]
def layers():
    L=l.ledge(); F=l.firs(L); BG=l.background(L,F); bo={v:c for v,c in BG.items() if v in poly(BOULDER)}; ridge={v:c for v,c in BG.items() if v not in bo}; body,hip,fr=l.trunk(); U,FO=l.armp(); [D.pop(v,None) for D in (U,FO) for v in ((57,69),(58,69))]
    return dict(ridge=ridge,firs=F,boulder=bo,hair=l.hair(),head=l.head(),beard=l.beard(),body=body,hip=hip,front=fr,arm=Arm(U,FO,(64.4,47),(62.6,64.6),(67.4,81),back=(-24,-8),mid=(-3,14),front=(22,42)))
LAG=lambda k:-round(1.4*math.cos(math.pi*(k-1)/4))                          # the ledge: a pixel with the shoulder, one frame after the arm
BOW=lambda k:round(.9*math.cos(math.pi*(k-3)/4))                             # the tips of the firs, two frames after the ledge
def hairwave(S,k):
    """one slow wave from the temple to the tips"""
    out={}; X=[x for x,_ in S]; Y=[y for _,y in S]
    for x in range(min(X),max(X)+1):
        u=max(0,(67-x)/24); 
        for y in range(min(Y)-3,max(Y)+4):
            r=1.9*u**1.2*math.sin(2*math.pi*k/8-u*2.5+.4-(y-30)*.06); v=(x,y-round(r))
            if v in S: out[x,y]=S[v]
    for _ in range(2):                            # no loose tips
        for v in [v for v in out if sum((v[0]+a,v[1]+b) in out for a,b in N8)<=1]: out.pop(v)
    return out
def beardsway(S,k): return lean(S,lambda y:round(1.5*max(0,(y-43)/19)**1.3*math.sin(2*math.pi*k/8-.9-max(0,(y-43)/19)*.9)))
STRAND={}                                         # {picture: {(x, y): (the stripe of the water, rows down from the ledge)}}, for the same maps
TAG={}                                            # {picture: {(x, y): the layer its pixel is of}}, for the maps of the light (skins-epic/effects/epic_layers.py)
def frame(k,Q,out=None):
    dy=OY+RISE[k]; C={}; L=legs(k); S=(64.4+OX,47+OY); OWN={}
    def lay(D,name=None):
        C.update(D); OWN.update(dict.fromkeys(D,name))
        if out is not None and name: out.setdefault(name,{}).update(D)
    kf=(k+4)%8; fa={v:(int(lum(c)*.50),int(lum(c)*.57),int(lum(c)*.67),255) if lum(c)>8 else c for v,c in move(Q['arm'].pose(kf,S),3,0).items()}
    if kf in (3,4,5): lay(fa)
    if out is not None: out['far-arm']=fa
    ld=LAG(k)
    # the water falls from the ledge: its sway runs down the fall with the water, and the whole fall leans a little with the step
    sway=lambda y:-1.3*math.cos(math.pi*(k-1)/4-(y-50)/11)*(1-.25*(y-50)/66)-1.2*max(0,(y-60)/56)*COS(k,.6)
    T={}; F,D=wa.fall(k,sway,dy=RISE[k],edge=68,hem=True,tell=T); STRAND[k]={(x+OX,y):(n,y-50-RISE[k]) for (x,y),n in T.items()}; lay(move(D,OX,0),'fall-deep')
    if 'far' in L: lay(L['far'],'far-leg')
    lay(move(F,OX,0),'fall-front'); fo={v:tuple(c) for v,c in fm.foam(k).items()}; lay(fo,'foam'); lay({v:c for v,c in wa.rim(C,fo).items() if v[1]<124},'foam'); lay(fm.drops(k),'drops')
    for g in comps([v for v in L.get('far',{}) if OWN[v]=='far-leg'],N4):       # crumbs of the far leg between two sheets of water are only noise
        if len(g)<22 or not any(v in L['far'] and v[1]<101 for v in g):
            u=move(D,OX,0)
            for v in g: C[v]=fo.get(v) or u.get(v) or wa.PAL[1]; OWN[v]='fall-deep'
    for g in comps([v for v in L.get('far',{}) if OWN[v]=='far-leg'],N4):       # nor do two or three pixels of the boot inside a splash say anything
        if len(g)<9:
            for v in g: C[v]=wa.PAL[9]; OWN[v]='foam'
    for g in comps([v for v in C if OWN[v]=='fall-deep'],N4):                   # and no torn-off scrap of the deep sheet
        if len(g)<14:
            for v in g: C.pop(v); OWN.pop(v)
    lay(L['near'],'near-leg')
    t=COS(k,.25)
    lay(lean(move(Q['front'],OX,dy),lambda y:round(-1.6*t*max(0,(y-dy-76)/14))),'front-plate'); lay(lean(move(Q['hip'],OX,dy),lambda y:round(2.2*t*max(0,(y-dy-76)/16))),'hip-plate'); lay(move(Q['body'],OX,dy),'trunk')
    lay(Q['arm'].pose(k,S),'near-arm')
    lay(move(Q['ridge'],OX+ld,dy),'ledge'); b=BOW(k); lay(lean(move(Q['firs'],OX+ld,dy),lambda y:(b if y-dy<33 else 0)),'firs')
    lay(move(Q['head'],OX,dy),'head'); hw=move(hairwave(Q['hair'],k),OX,dy); lay(hw,'hair'); bd=move(beardsway(Q['beard'],k),OX,dy); lay(bd,'beard')
    lay(move(Q['boulder'],OX+ld,dy),'boulder')
    soft=set(hw)|{v for v in C if OWN.get(v) in ('foam','drops','fall-front','fall-deep')}
    soft|={(x+OX+ld,y+dy) for (x,y) in Q['ridge'] if y>=52 and x<48}; C=finish(C,bare=soft,hole=6,line=46)
    TAG[k]=dict(OWN); return pic(C)
if __name__=='__main__':
    from give import give
    Q=layers(); O=[{} for _ in range(8)]
    F=[frame(k,Q,O[k]) for k in range(8)]
    for k,f in enumerate(F): f.save(f'w-dm-{k+1}.png')
    sheet(F,'out/dm-walk.png'); subprocess.run(['python3','view.py','out/v2.png','6']+[f'w-dm-{k}.png:0,0,100,126' for k in (1,2,3,4)]); subprocess.run(['python3','view.py','out/v3.png','6']+[f'w-dm-{k}.png:0,0,100,126' for k in (5,6,7,8)])
    A=Q['arm']; fr,de=wa.fall(0,lambda y:0)
    give('duch-gor-on',F,O,dict(near_arm={**A.f,**A.u},ledge={**Q['ridge'],**Q['boulder']},ledge_without_boulder=Q['ridge'],boulder=Q['boulder'],firs=Q['firs'],fall_front=fr,fall_deep=de,foam=fm.foam(0),drops=fm.drops(2),trunk=Q['body'],hip_plate=Q['hip'],front_plate=Q['front'],head=Q['head'],hair=Q['hair'],beard=Q['beard']))
