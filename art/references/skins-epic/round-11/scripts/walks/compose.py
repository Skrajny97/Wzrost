# compose.py <who> …: the even walk put together: PixelLab's body of every frame, set straight by a pixel or two where it still strays, one head, crisp fists on the pendulum's path, one cloak behind
import json,sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/even','/tmp/claude-0/s/948221237035/scratchpad/skins/art3','/tmp/claude-0/s/948221237035/scratchpad/skins/walk']
from PIL import Image
from finish3 import inside
import walk_clean as wc, clean9 as c9, cloaks
from bodies import rgb,HX,lum,sat,poly,N4,N8,CL,parts,seal
SKIN={'O':'050101','H':'eab087','M':'cb8e71','N':'97653f','D':'6d4939'}; FARS={'O':'050101','H':'c08a69','M':'a5704f','N':'7a5038','D':'543627'}
HANG=['...OOOO..','.OOHMMOO.','OMHHHHMMO','OHHHHHNMO','NHHHHHNMO','NHHHHHNMO','ONHNHNHNO','ONHNHNHNO','.ODDDDDO.']
SWING=['..OOOO...','.OHHHMOO.','OHHHHHMMO','OHHHHNNNO','OMHHHHMMO','OMHHHNNNO','ONMHHMMO.','.ONNNNO..','..OOOO...']
RISE=[0,-1,-2,-1]*2; CUT=111
CFG={
 'bird':dict(behind={0:[(20,84),(52,84),(50,100),(46,124),(20,124)],1:[(20,84),(54,84),(56,104),(54,124),(20,124)]},head=(-4,0),up=[(0,0)]*4+[(0,1)]+[(0,0)]*3,cloak=cloaks.bird,cloak_at=0,
  gone={3:[[(46,56),(54.2,56),(55.4,60),(55.4,67.4),(52.4,69),(51.4,72),(51.4,84),(46,84)]],4:[[(36,49),(51.4,49),(53,52),(54.6,57),(55.4,60),(55.4,68),(53,70),(51.2,76),(49.6,84),(36,84)]],5:[[(46,54),(53.8,54),(54.6,58),(54.6,66),(52.4,70),(51.2,84),(46,84)]]},
  legs={
   0:[('far',5,88,[(49,88),(61.4,88),(60.4,90),(58.8,93),(59,99),(54,102.6),(48,107),(40,112),(39.6,122),(28,122),(27.6,107),(40,95),(46,92),(49,90.6)],0),('near',2,86,[(64.4,86),(74.4,84),(77,88),(79.6,88),(81.6,94),(81.6,112),(83,115.4),(92,118),(92,125),(71.4,125),(71.4,113),(66.4,107),(66.4,94),(65.4,90)],0)],
   2:[('near',-2,84,[(57,84),(67.6,84),(67.6,98.6),(66.8,102),(65.4,108),(64,113),(66.8,115),(71.6,119),(71.6,125),(53,125),(53,113),(53.6,98),(57,95)],0)],
   3:[('near',-3,86,[(54,87.4),(65.6,87.4),(64.6,92),(64.4,99),(62.4,103),(56.4,111),(53,114),(54.4,116),(60,119),(60,125),(42,125),(42,114),(47,104),(48,97),(53,93)],0)],
   4:[('near',5,88,[(49,87.4),(61,87.4),(59.4,93),(58.8,100),(52,104),(46,107.6),(39.4,112),(39,123.4),(26,123.4),(26,107),(38,96),(43,93),(49,91)],0),('far',2,86,[(64.4,86),(75.4,84),(77,89),(81,90),(81.4,112),(83,114.6),(92,116.6),(92,125),(71.4,125),(71.4,113),(66.4,107),(66.4,94),(65,89)],0)],
   5:[('far',1,90,[(63,99),(66,97),(71,94),(75.6,92),(75.6,104),(73.6,114),(80,118),(80,125),(60,125),(60.6,104)],0)],
   6:[('far',-2,86,[(59,87),(64,87),(66.4,92),(66.4,95.4),(64.6,99),(62.6,105),(59.8,109),(59.8,112.6),(65,113),(66.6,118),(71.6,119),(71.6,125),(53,125),(52,109),(56,97),(59,93)],0)],
   7:[('far',-4,86,[(55,87.4),(66,87.4),(65.6,94),(66,97.6),(64,101),(59,108),(55,113),(55,116),(61,119),(61,125),(43,125),(43,114),(47,106),(48,98),(53,94)],0)]},
  round=((0,'near'),(1,'near'),(7,'near'),(4,'near')),heel={3:(43,50,'1f1f1f'),7:(44,48,'1f1f1f')},
  crumbs={0:[(44,41)],2:[(46,41),(45,42),(46,42),(47,43)]},
  dust={0:[(79,94),(80,94)],4:[(71,117),(72,117)],6:[(78,91),(79,91)]},
  dim={2:[[(70.6,64),(78,64),(78,82),(70.6,82)]],6:[[(70.6,69),(78,69),(78,82),(70.6,82)]],3:[[(48,69),(53.6,69),(53.6,81),(48,81)]],5:[[(66,71),(75.4,71),(75.4,82),(66,82)],[(48,69),(54,69),(54,81),(48,81)]]},
  slide={5:[(-1,[(48,34),(73,34),(73,46),(70,50),(50,50),(48,46)],None)]},
  drawn={5:(77,75),7:(49,76)},
  near=[(46,77),(52,78),(66,77),(80,74),(87,70),(80,74),(66,77),(52,78)],far={0:(89,70),1:(82,74),7:(82,74)}),
 'glass':dict(behind={0:[(20,84),(52,84),(50,100),(46,124),(20,124)],1:[(20,84),(54,84),(56,104),(54,124),(20,124)]},head=(-1,1),up=[(0,0),(0,-1),(-1,-1),(0,0),(0,0),(0,-1),(-1,-1),(0,0)],cloak=cloaks.glass,cloak_at=1,
  gone={1:[[(74.6,93),(82,93),(82,110),(74.6,110)]],2:[[(75.6,66),(84,66),(84,112),(75.6,112)]],3:[[(46,53),(54.4,53),(55.4,58),(55.4,62),(55,68),(52.4,70),(50.2,76),(46,80)]],4:[[(36,49),(51.2,49),(53,53),(55.4,58),(55.4,66),(54,69.4),(51.4,72),(49.2,77),(47.4,83),(36,83)]],5:[[(46,53),(54,53),(54.4,58),(55.4,62),(55.4,67),(53.2,70),(51.2,74),(46,80)],[(74.6,78),(82,78),(82,110),(74.6,110)]],6:[[(75.6,66),(84,66),(84,112),(75.6,112)]]},
  legs={
   0:[('far',6,84,[(28,106.4),(34,101.6),(39.6,101.6),(41.6,103.4),(44,104.6),(46,107.4),(42,109.4),(39.4,111.4),(39.6,121.6),(28,121.6)],0),('near',2,84,[(67.4,84),(77,84),(81.6,88),(81.6,112),(84,114),(92,117.6),(92,125),(71.4,125),(71.4,113),(69,106),(68.4,103),(67.4,100)],0)],
   1:[('near',-2,84,[(63,103),(66,103.4),(73.6,101),(74.6,112),(84,117.6),(84,125),(62,125),(64.6,112)],0),('far',1,84,[(37,107),(41,103),(46,104.6),(50,107.6),(52,109.4),(48.6,111.4),(49.4,121),(36,121)],0)],
   2:[('far',0,84,[(48,106.4),(52,107),(57.8,108),(57.8,121),(52,121)],0),('near',-6,80,[(57.8,108),(61.6,108.6),(64,109.6),(67.4,107),(67.4,114),(70,116.6),(75.6,119),(75.6,125),(56.6,125),(57.4,121)],6)],
   3:[('near',-4,84,[(46,107.4),(48,105.6),(53,107.4),(56,108.8),(56.6,110),(54.4,114),(56.4,116.6),(65,118),(65,125),(42,125),(43,114)],6)],
   4:[('near',6,84,[(27,106),(33,102),(38.8,101),(41,103),(44,105),(45.6,107.4),(42,109.6),(38,111.4),(39,122),(27,122)],0),('far',1,84,[(67.4,84),(77,84),(82,88),(82,112),(84,113),(92,117),(92,125),(71.4,125),(71.4,113),(70,106),(68.4,104),(67.4,100)],0)],
   5:[('near',0,84,[(38,108),(43,103.6),(47,103.6),(51,105.6),(53,107.8),(50,110),(49,113),(50.6,122),(38,122)],0),('far',0,84,[(64,108.6),(64.6,104),(70,103),(73.6,104),(73.6,113),(80.6,117),(80.6,125),(61,125),(62,114)],0)],
   6:[('far',0,84,[(48,106.4),(52,107),(57.8,108),(57.8,121),(52,121)],0),('near',-6,80,[(57.8,108),(61.6,108.6),(64,109.6),(67.4,107),(67.4,114),(70,116.6),(75.6,119),(75.6,125),(56.6,125),(57.4,121)],6)],
   7:[('far',-6,84,[(47,111),(48,108.4),(52,107.8),(56,108),(57.4,110),(57.4,114),(57,116),(64,118),(64,125),(44,125),(44.6,114)],6)]},
  round=((1,'near'),(7,'far')),drop=(4,),dust={7:[(62,120)]},line={2:[(64,y) for y in range(110,116)],6:[(64,y) for y in range(110,116)]},
  slide={2:[(3,[(49,31),(66.6,31),(67.4,38),(66.6,46),(64,49.4),(52,49.4),(49,46)],None),(3,[(50,57),(58,57),(62,64),(66,72),(66,76),(56,76),(52,68),(49,61)],(57,74))],6:[(3,[(49,31),(66.6,31),(67.4,38),(66.6,46),(64,49.4),(52,49.4),(49,46)],None),(3,[(50,57),(58,57),(62,64),(66,72),(66,76),(56,76),(52,68),(49,61)],(57,74))]},
  drawn={2:(64,79),6:(64,79)},
  near=[(45,79),(51,79),(67,78),(82,75),(89,71),(82,75),(67,78),(51,79)],far={0:(90,70),1:(84,73),7:(84,73)}),
}
SURE={'cb8e71','eab087','d7936c','c27853','dbab8c','b6866d','976a4e','aa6344','8d4f39','715e4b','713e33','886b4f','a8c78f'}
who_is='bird'; OWN=set(); COAT={}; SEEN={}
def wipe_hand(p,x,y,r=7):
    """The drawn fist goes; what it leaves free outside the new one is closed from the sides."""
    old=[(a,b) for a in range(x-r,x+r+1) for b in range(y-r,y+r+1) if p[a,b][3] and (a-x)**2+(b-y)**2<=r*r and (p[a,b][0]>p[a,b][2]+15 and p[a,b][0]>p[a,b][1]+8 and p[a,b][1]>p[a,b][2]-2 and 36<lum(p[a,b])<215 and p[a,b][0]-p[a,b][1]<84 and (p[a,b][2]>18 if who_is=='bird' else p[a,b][2]>30))]
    for v in old: p[v]=(1,2,3,255)
    return old
def put_hand(p,old,x,y,rows,pal):
    for j,row in enumerate(rows):
        for i,ch in enumerate(row):
            if ch!='.': p[x-4+i,y-4+j]=rgb(pal[ch])
    for _ in range(7):
        for v in old:
            if p[v]!=(1,2,3,255): continue
            n=[p[v[0]+a,v[1]+b] for a,b in N8]
            if sum(not c[3] for c in n)>=2: p[v]=CL; continue
            n=[c for c in n if c[3] and c!=(1,2,3,255) and HX(c) not in pal.values()]
            if n: p[v]=max(set(n),key=lambda c:(n.count(c),-lum(c)))
    for v in old:
        if p[v]==(1,2,3,255): p[v]=rgb('050101')
def clear_round(p,x,y,rows,front):
    """Whatever is left of PixelLab's own fist on the open side of the new one goes."""
    own={(x-4+i,y-4+j) for j,row in enumerate(rows) for i,ch in enumerate(row) if ch!='.'}
    for b in range(y-5,y+10):
        for a in range(x-11,x+11):
            if (a,b) in own or not p[a,b][3]: continue
            if front and (a>=x-7 and b>=y+3 or a>=x+4 and b>=y-3) or not front and a<=x-3 and y-4<=b<=y+6: p[a,b]=CL
def shift_up(im,dx,dy):
    """Everything above the shins moves, the feet stay on the ground."""
    if not (dx or dy): return im
    out=Image.new('RGBA',im.size,CL); p,q=im.load(),out.load()
    for y in range(128):
        for x in range(128):
            c=p[x,y]
            if not c[3]: continue
            if y>=CUT: q[x,y]=c
            elif 0<=x+dx<128 and 0<=y+dy<CUT: q[x+dx,y+dy]=c
    if dy<0:
        for x in range(128):
            for y in range(CUT+dy,CUT):
                if p[x,CUT][3] and not q[x,y][3]: q[x,y]=p[x,CUT]
                elif not q[x,y][3] and p[x,CUT-1][3]: q[x,y]=p[x,CUT-1]
    return out
FOOT=117; KEY=[0]
HEM=('4c433f','715e4b','886b4f','5d5347')
def legs(im,L,who,name_=None):
    """Every leg leans from its hip so that the foot stands where the road carries it: the far leg behind, the near one over it, the coat and the rest of the body on top. Whole rows move, so nothing tears; what a leg uncovers between the two is the far leg."""
    p=im.load(); T=[]; was=set()
    for name,d,top,P,more in L:
        S={v:p[v] for v in poly(P) if p[v][3] and not (who=='glass' and HX(p[v]) in HEM and v[1]<111)}; T.append((name,d,top,S,more)); was|=set(S)
        for v in S: p[v]=CL
    rest={(x,y) for y in range(128) for x in range(128) if p[x,y][3]}; at={}
    for name,d,top,S,more in sorted(T,key=lambda t:t[0]!='far'):
        by={}
        for (x,y),c in S.items(): by.setdefault(y,{})[x]=c
        go=lambda y:round(d*max(0,min(1,(y-top)/(FOOT-top))))
        for y,r in by.items():
            for x,c in r.items(): at[x+go(y),y]=(name,c)
        if more:
            t=min(y for y,r in by.items() if len(r)>=6); base=by[t]
            for i in range(1,more+1):
                for x,c in base.items(): at.setdefault((x+go(t-i),t-i),(name,c))
    for v,(n,c) in at.items():
        if v not in rest: p[v]=c
    COAT[name_ or who,KEY[0]]=rest
    for y in range(80,125):                     # between the legs
        x=24
        while x<98:
            if (x,y) in was and not p[x,y][3]:
                e=x
                while (e,y) in was and not p[e,y][3]: e+=1
                l,r=p[x-1,y],p[e,y]
                if l[3] and r[3] and e-x<=7 and (who!='glass' or (x-1,y) not in rest and (e,y) not in rest):
                    ln=at.get((x-1,y),('rest',))[0] if (x-1,y) not in rest else 'rest'; rn=at.get((e,y),('rest',))[0] if (e,y) not in rest else 'rest'
                    c=l if ln=='far' else r if ln=='near' else l
                    if lum(c)<20: c=p[x-2,y] if c is l and p[x-2,y][3] else p[e+1,y] if p[e+1,y][3] else c
                    for i in range(x,e): p[i,y]=c
                x=e
            else: x+=1
    return im
def heel(im,x0,x1,col,ground=123):
    """A heel that PixelLab let hover a pixel or two stands on the ground like in the other frames."""
    p=im.load()
    for x in range(x0,x1+1):
        ys=[y for y in range(112,ground+1) if p[x,y][3]]
        if not ys: continue
        b=ys[-1]
        for y in range(b,ground): p[x,y]=rgb('050101' if x==x0 else col)
        p[x,ground]=rgb('050101') if x>x0 else CL
def slide(im,d,P,arm=None):
    """A part moves by d pixels; with arm=(y0,y1) it only leans: nothing at y0, all of d at y1. What it uncovers becomes open (the cloak hangs behind) or closes like its neighbours."""
    p=im.load(); L={v:p[v] for v in poly(P) if p[v][3]}; inner={v for v in L if all((v[0]+a,v[1]) in L or p[v[0]+a,v[1]][3] for a in (-1,1))}
    for v in L: p[v]=CL
    N={}
    for (x,y),c in L.items():
        t=1 if arm is None else max(0,min(1,(y-arm[0])/(arm[1]-arm[0]))); N[x+round(d*t),y]=c
    for v,c in N.items(): p[v]=c
    for x,y in sorted(L,key=lambda v:(v[1],-v[0]*d)):
        if p[x,y][3]: continue
        a=[p[x-1,y],p[x+1,y]]
        if a[0][3] and a[1][3]: p[x,y]=min(a,key=lum) if lum(min(a,key=lum))<60 else rgb('0f0101' if who_is=='glass' else '050101')
def rims(p,who,skip,dy):
    if who!='bird': return
    for y in range(33,124):
        for x in range(8,100):
            c=p[x,y]
            if not c[3] or (x,y) in skip or (y-dy<40 and x>62): continue
            l=lum(c)
            if c[0]>c[2]+18 and c[0]>c[1]+2 and l>26 and HX(c) not in ('c8c479','d0b67a','ded08c'): p[x,y]=rgb('ded08c' if l>172 else 'd0b67a' if l>140 else 'bca26b' if l>104 else '8e7454' if l>72 else '51432a' if l>40 else '1f1c14')
            elif y-dy<50 and HX(c) in ('70996c','7fab6a','a8c78f','acae6a','51603b'): p[x,y]=rgb({'70996c':'4f9456','7fab6a':'4f9456','a8c78f':'c8c479','acae6a':'c8c479','51603b':'24613d'}[HX(c)])
def head_points(who,start=None):
    return c9.head(who) if start is None else start
def trim(im,times=4):
    """The outline is one pixel wide: a dark pixel at the open edge that touches no colour goes."""
    p=im.load(); n=0
    for _ in range(times):
        line=lambda c:lum(c)<24 or lum(c)<30 and sat(c)<14          # the dark teal of the sleeves is cloth
        G=[(x,y) for y in range(1,127) for x in range(1,127) if p[x,y][3] and line(p[x,y]) and any(not p[x+a,y+b][3] for a,b in N4) and not any(p[x+a,y+b][3] and not line(p[x+a,y+b]) for a,b in N8)]
        for v in G: p[v]=CL
        n+=len(G)
        if not G: break
    return n
def spikes(im):
    """Single dark pixels that stick out of the outline."""
    p=im.load()
    for _ in range(2):
        for v in [(x,y) for y in range(46,126) for x in range(1,127) if p[x,y][3] and lum(p[x,y])<26 and sum(p[x+a,y+b][3]>0 for a,b in N8)<=2 and sum(p[x+a,y+b][3]>0 for a,b in N4)<=1]: p[v]=CL
RED=lambda c:c[0]>c[1]+20 and lum(c)>18
def panes(im,k,C):
    """The glass man's coat: the skirt plate behind the passing fist and the front pane of the second step are the ones of the first step."""
    p=im.load()
    if k in (2,5,6):
        q=frame('glass',1,{a:b for a,b in C.items() if a!='cloak'})[0].load()
        if k==5:
            for y in range(75,103):
                e=max([x for x in range(62,72) if HX(p[x,y]) in HEM] or [66])
                for x in range(e+1,80): p[x,y]=q[x,y]
        else:
            for y in range(70,83):
                for x in range(56,66):
                    c=p[x,y]
                    if (lum(c)<14 or HX(c)=='391939') and q[x,y+1][3] and (x,y) not in OWN: p[x,y]=q[x,y+1]
    if k in (1,5):                              # what is left of the coat's front strip beside the shin
        for y in range(100,111):
            for x in range(74,82): p[x,y]=CL
    for _ in range(2):
        for y in range(84,106):
            for x in range(34,80):
                if not p[x,y][3]: continue
                n=[p[x+a,y+b] for a,b in N4]; m=max(set(n),key=n.count)
                if m[3] and n.count(m)>=3 and lum(m)>24 and p[x,y]!=m: p[x,y]=m
def tidy(im):
    p=im.load(); n=0
    for g in parts(p)[1:]:
        for v in g: p[v]=CL
        n+=len(g)
    for _ in range(2):
        for y in range(40,127):
            for x in range(1,127):
                if p[x,y][3] and sum(p[x+a,y+b][3]>0 for a,b in N8)<=1: p[x,y]=CL; n+=1
                elif not p[x,y][3] and sum(p[x+a,y+b][3]>0 for a,b in N4)==4: p[x,y]=rgb('050101'); n+=1
    return n
def frame(who,k,C=None,src=None,pts=None):
    global who_is; who_is='bird' if who.startswith('bird') else 'glass'; C=C or CFG[who]; im=Image.open(src or f'e-{who}-{k+1}.png').convert('RGBA'); p=im.load(); hx,hy=C['head']
    for v in C.get('dust',{}).get(k,[]): p[v]=CL
    for v in C.get('line',{}).get(k,[]): p[v]=rgb('41111e')
    for P in C.get('dim',{}).get(k,[]):          # brown bits of the far fist that PixelLab left on the hip
        for v in poly(P):
            c=p[v]
            if c[3] and c[0]>c[2]+10 and c[0]>c[1]+2: p[v]=rgb('272525')
    L=C['legs'].get(k); KEY[0]=k
    if L: legs(im,L,who_is,who)
    if k in C.get('heel',{}): a,b,c=C['heel'][k]; d=min(t[1] for t in L); heel(im,a+d,b+d,c,C.get('ground',123))
    if k in C.get('drop',()):                   # the shins grow by a row and the soles come down to the ground line
        for y in range(126,CUT,-1):
            for x in range(128): p[x,y]=p[x,y-1]
    if k in C.get('lift',()):                   # or a row too low
        for y in range(CUT+1,127):
            for x in range(128): p[x,y]=p[x,y+1]
    for P in C['gone'].get(k,[]):
        for v in poly(P): p[v]=CL
    N=C['near'][k]; far=C['far'].get(k); ux,uy=C['up'][k]; jobs=[]
    if far: jobs.append((far,wipe_hand(p,far[0]-ux,far[1]-uy),C.get('SWING',SWING),FARS))
    jobs.append((N,wipe_hand(p,N[0]-ux,N[1]-uy)+(wipe_hand(p,*C['drawn'][k]) if k in C.get('drawn',{}) else []),C.get('HANG',HANG) if N[0]<70 else C.get('SWING',SWING),SKIN))
    for d,P,arm in C.get('slide',{}).get(k,[]): slide(im,d,P,arm)
    OWN.clear(); OWN.update((x-4+i,y-4+j) for (x,y),_,rows,_ in jobs for j,row in enumerate(rows) for i,ch in enumerate(row) if ch!='.')
    # the hand is closed before anything moves, then drawn at its place
    for (x,y),old,rows,pal in jobs:
        put_hand(p,old,x-ux,y-uy,rows,pal)
        if (k,'far' if pal is FARS else 'near') in C.get('round',()): clear_round(p,x-ux,y-uy,rows,rows is C.get('SWING',SWING))
    im=shift_up(im,ux,uy); p=im.load()
    for y in range(112,126):                    # grey specks at the soles
        for x in range(20,100):
            if p[x,y][3] and HX(p[x,y]) in ('886b4f','4c433f','715e4b','5d5347','8e7454','a08250') and sum(not p[x+a,y+b][3] for a,b in N8)>=4: p[x,y]=CL
    skip={(x+i,y+j) for x,y in ([N]+([far] if far else [])) for i in range(-6,7) for j in range(-6,7)}; dy=hy+RISE[k]
    rims(p,who_is,skip,dy)
    if 'head_by' in C: C['head_by'](im,k,hx,dy)
    else: c9.lay(who,im,pts or c9.head(who),(hx,dy))
    p=im.load()
    if who=='glass': panes(im,k,C)
    seal(im); trim(im); spikes(im); n=tidy(im); return im,n
PAIRS=((1,7),(2,6),(3,5))
def same(who,B):
    """The arms pass the same places on their way forward and on their way back, so the two pictures of one place share one drawing of the body above the belt, the arms and the coat; only the legs differ."""
    for a,b in PAIRS:
        q,p=B[a].load(),B[b].load(); cut=69 if who=='bird' else 67
        def take(v): p[v]=q[v]
        for y in range(128):
            for x in range(128):
                if y<=cut or a==2 and y<=(83 if who=='bird' else 104) or a==1 and (x>=77 and y<=81) or a==3 and x>=(70 if who=='bird' else 74) and y<=73: take((x,y))
                elif who=='bird' and a==1 and x<=57 and y<=84: take((x,y))
    if who=='glass':                            # one coat for the four pictures in which it hangs half way
        q=B[3].copy().load(); ux,uy=CFG[who]['up'][3]; coat={(x+ux,y+uy) for x,y in COAT[who,3]}; edge=lambda r,y:max([x for x in range(60,72) if r[x,y][3] and HX(r[x,y]) in HEM] or [0])
        for b in (1,5,7):
            p=B[b].load(); vx,vy=CFG[who]['up'][b]; mine={(x+vx,y+vy) for x,y in COAT.get((who,b),set())}
            for y in range(68,110):
                e,f=edge(q,y),edge(p,y); e=e or 66-(y-68)//10; f=max(f,e)
                for x in range(30,e+1):
                    if b!=5 and x<=55 and y<=83: continue       # the arm and the fist in front of it
                    if (x,y) in coat and q[x,y][3]: p[x,y]=q[x,y]
                    elif (x,y) in mine: p[x,y]=CL
                for x in range(e+1,f+1): p[x,y]=p[f+1,y]
                if b==1 and y==88: p[66,y]=rgb('713e33'); p[67,y]=rgb('0f0101')
                COAT[who,b]={v for v in COAT[who,b] if v[1]+vy!=y or v[0]+vx>e}|{(x-vx,y-vy) for x in range(30,e+1) if (x,y) in coat}
def hang(who,k,im,C):
    p=im.load(); body=dict(((x,y),p[x,y]) for y in range(128) for x in range(128) if p[x,y][3]); front,back=C['cloak'](k,dy=C['cloak_at']+RISE[k]); behind=poly(C['behind'][k]) if k in C.get('behind',{}) else set(); ux,uy=C['up'][k]; behind-={(x+ux,y+uy) for x,y in COAT.get((who,k),())}      # the far leg swings back on the other side of the cloak, the coat never does
    for v,c in {**back,**front}.items():
        if 0<=v[0]<128 and 0<=v[1]<122 and (v not in body or v in front and v in behind): p[v]=c; (SEEN.setdefault((who,k),set()).add if v in front else SEEN.setdefault((who,k),set()).discard)(v)
    return tidy(im)
def bodies(who):
    C={a:b for a,b in CFG[who].items() if a!='cloak'}; B=[frame(who,k,C)[0] for k in range(8)]
    for k,L in CFG[who].get('crumbs',{}).items():
        for v in L: B[k].putpixel(v,CL)
    same(who,B)
    for b in B: seal(b); trim(b); spikes(b); tidy(b)
    return B
def run(who):
    B=bodies(who)
    for k,b in enumerate(B): b.save(f'n-{who}-{k+1}.png')
    n=[hang(who,k,b,CFG[who]) for k,b in enumerate(B)]; print(who,'tidied',n,[g.getbbox() for g in B])
    for k,g in enumerate(B): g.save(f'g-{who}-{k+1}.png')
    print('colours',wc.sheet(B,f'{who}-sheet.png')); json.dump([sorted(v for v in SEEN[who,k] if B[k].load()[v][3]) for k in range(8)],open(f'cloak-{who}.json','w'))      # which pixels are the plume or the shards, for the masks
if __name__=='__main__':
    for w in sys.argv[1:]: run(w)
