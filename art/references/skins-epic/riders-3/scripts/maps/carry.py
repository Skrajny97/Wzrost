# carry.py him|her: the walk's own pane numbers carried through the program that seated the rider (a layer's colours take the number as their alpha); prints the tables for glass_him_ride.py / glass_her_ride.py
import sys,os,glob,math
from collections import defaultdict,Counter
from PIL import Image
w=sys.argv[1]; S='/tmp/claude-0/s/948221237035/scratchpad/skins/'; E='/tmp/claude-0/s/948221237035/scratchpad/ptakwt/art/references/skins-epic/effects/'
os.environ.setdefault('SKINS',S[:-1]); sys.path.insert(0,E)
import importlib
fig=importlib.import_module(f'glass_{w}_walk'); still={}
for f in glob.glob(S+f'mapy/g{w}/*.png'):
    im=Image.open(f).convert('RGBA'); p=im.load(); still[os.path.basename(f)[:-4]]={(x,y):p[x,y] for y in range(128) for x in range(128) if p[x,y][3]}
TOLD=fig.told(still); K={v:k for k,v in fig.PART.items()}
os.chdir(S+'ride6'); sys.path.insert(0,S+'ride6'); sys.argv=['x']
R=importlib.import_module('glass_m' if w=='him' else 'glass_w'); P=R.P; info={}
def numbered(cells,told):
    out={}
    for v,c in cells.items():
        t=told.get(v); out[v]=c[:3]+(t[1] if t and t[1] and t[0] not in (255,254,4) else 255,)
        if t and t[0] not in (255,254,4): info[t[1]]=(K.get(t[0],t[0]),t[2] if t[2]<128 else 'long')
    return out
for n in ('torso','breast','coat','strip') if w=='him' else ('trunk','breast','over','strip'):
    if n in P: P[n]=numbered(P[n],TOLD[f'P.{n}'])
A=R.A; A.src=numbered(A.src,TOLD['A.src' if w=='him' else 'P.arm'])
if hasattr(A,'cache'): A.cache.clear()
C={}
def lay(S_,n):
    for v,c in S_.items(): C[v]=(c[3] if len(c)>3 else 255,n)
sh=(R.B.SH[0]+1,R.B.SH[1]+R.U); mv=R.mv
if w=='him':
    ox,oy,hx,hy,U=R.ox,R.oy,R.hx,R.hy,R.U
    lay(R.coat(),'coat'); lay(mv(P['torso'],ox,oy+U),'chest'); lay(mv(P['breast'],ox,oy+U),'chest'); lay(mv(P['neck'],ox+hx,oy+U),'-'); lay(mv(P['collar'],ox,oy+U),'-')
    lay({v:c for v,c in R.raised(A,sh,13,86).items() if v[0]<78},'arm'); lay(mv(P['paul'],ox+1,oy+U),'-')
else:
    U=R.U; lay(mv(P['trunk'],0,U),'chest'); lay(mv(P['breast'],0,U),'chest'); lay(mv(P['neck'],0,U),'-'); lay({v:c for v,c in R.raised(A,sh,13,86).items() if v[0]<78},'arm'); lay(mv(P['paul'],1,U),'-')
L={}
for y in range(104):
    for x in range(96):
        V=Counter()
        for i in range(6):
            for j in range(6): V[C.get((math.floor((x+(i+.5)/6+7)/.7578),math.floor((y+(j+.5)/6-8)/.7578)))]+=1
        t=V.most_common(1)[0][0]
        if t: L[x,y]=t
if w=='her':
    import glass_w_low as LOW
    G,T=LOW.gown()
    for v,c in G.items():
        if T[v] in ('tier','panes') and (v not in L or L[v][1]=='chest'): L[v]=(c[3] if len(c)>3 else 255,'over')
fin=Image.open(S+f'jezdzcy3/zywy-witraz-{"on" if w=="him" else "ona"}.png').convert('RGBA').load()
Q=defaultdict(list)
for v,(n,part) in L.items():
    if n!=255: Q[part,n].append(v)
for part in ('chest','coat','over','arm'):
    rows=[(n,V) for (q,n),V in sorted(Q.items()) if q==part]
    if rows: print(part.upper(),'= {'); print(', '.join(f"{n}: ('{info[n][0]}', {info[n][1]}, {sum(x+.5 for x,_ in V)/len(V):.1f}, {sum(y+.5 for _,y in V)/len(V):.1f}, {len(V)})" for n,V in rows)); print('}')
hues=[(230,60,60),(60,200,90),(70,120,250),(240,200,60),(200,80,230),(60,220,220),(250,140,60),(160,160,250),(180,240,120)]
W=Image.new('RGB',(129,86),(20,20,24)); o=W.load()
for y in range(86):
    for x in range(64):
        v=(x+2,y+9); c=fin[v]; o[x,y]=c[:3] if c[3] else (74,80,76); t=L.get(v); o[65+x,y]=hues[t[0]%9] if t and t[0]!=255 else (74,80,76) if not c[3] else tuple(int(q*.45) for q in c[:3])
W.resize((129*14,86*14),0).save(S+'mapy/m1.png')
o=Image.new('RGBA',(96,104),(0,0,0,0)); q=o.load()
for v,(n,part) in L.items():
    if n!=255: q[v]=(n,n,n,255)
o.save(E+f'glass_{w}_ride.png'); print('panes in the picture:',len({n for n,_ in L.values()}-{255}))
