# fix9_glass.py: the glass man's walk frame by frame, from f-glassb-<k>.png (the version with the calm cloak) into g-glass-<k>.png and glass-sheet.png: crisp fists, clean cloak tips,
# in frames 7 and 8 the clear legs of the other version (f-glass-<k>.png), in frame 5 no far arm behind the cloak
import sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art3','/tmp/claude-0/s/948221237035/scratchpad/skins/walk']
from PIL import Image
from finish3 import inside
import walk_clean as wc
from fix9_bird import jaw,rgb,HX,lum,sat,N4,N8,CL,HANG,SWING,SKIN,FARS,poly,tidy
D=eval(open('place-glassb.txt').read()); SURE={'cb8e71','eab087','d7936c','c27853'}; MAYBE={'886b4f','aa6344','715e4b','713e33','8d4f39'}
NEAR={1:(47,78,HANG),2:(53,78,HANG),3:(63,78,HANG),4:(70,76,SWING),5:(87,71,SWING),6:(80,74,SWING),7:(71,77,SWING),8:(60,77,HANG)}
FAR={1:(87,71,SWING),2:(82,72,SWING)}
def hand(p,x,y,rows,pal):
    old=[(a,b) for a in range(x-7,x+8) for b in range(y-7,y+8) if p[a,b][3] and (HX(p[a,b]) in SURE and (a-x)**2+(b-y)**2<44 or HX(p[a,b]) in MAYBE and (a-x)**2+(b-y)**2<(52 if pal is FARS else 30))]
    for v in old: p[v]=(1,2,3,255)
    for j,row in enumerate(rows):
        for i,ch in enumerate(row):
            if ch!='.': p[x-4+i,y-4+j]=rgb(pal[ch])
    for _ in range(6):
        for v in old:
            if p[v]!=(1,2,3,255): continue
            n=[p[v[0]+a,v[1]+b] for a,b in N8]
            if sum(not c[3] for c in n)>=2: p[v]=CL; continue
            n=[c for c in n if c[3] and c!=(1,2,3,255) and HX(c) not in SURE|MAYBE and HX(c) not in SKIN.values()]
            if n: p[v]=max(set(n),key=lambda c:(n.count(c),-lum(c)))
    for v in old:
        if p[v]==(1,2,3,255): p[v]=rgb('050101')
blue=lambda c:c[3] and c[2]>c[0]+14 and c[1]>=c[0]-3
GONE={7:[(49,107.6),(56,109.4),(66.4,110.6),(68,97.4),(74.6,97.4),(75,103),(73.6,112),(78,118),(78,124),(46,124),(46,112)],8:[(49,107.6),(56,109.4),(64.6,110.6),(66,99),(70,97.6),(76.6,97.6),(74,104),(76,112),(80,118),(80,124),(46,124),(46,112)]}
LEGS={7:[[(61,99),(66,95),(76,95),(74,104),(72,114),(80,118),(80,124),(59,124),(60,108)],[(44,105.4),(52,105),(61,109),(60,122),(49,122),(43,112)]],
      8:[[(44,103.6),(52,104),(58,107),(56,114),(61,118),(60,123),(41,123),(42,113)],[(61,108),(65,99),(66,91.6),(72,91.6),(82,98),(80,104),(72,111),(79,117),(79,123),(66,123),(60,112)]]}
def legs(im,k,src,dx):
    """The clear legs of the other version under this one's robe."""
    p=im.load(); q=src.load(); red=lambda c:c[3] and not blue(c) and (c[0]>c[2]+4 or lum(c)<30)
    for v in poly(GONE[k]):
        if p[v][3] and not blue(p[v]) and HX(p[v]) not in ('4c433f','886b4f','715e4b') and not (p[v][2]>p[v][1]+30 and p[v][0]>60 and p[v][2]>p[v][0]-20): p[v]=CL
    for P in LEGS[k]:
        for v in poly(P):
            c=q[v]; u=(v[0]+dx,v[1])
            if red(c) and HX(c) not in ('4c433f','886b4f','715e4b') and not (c[1]>c[0]*.52 and lum(c)>90) and not p[u][3]: p[u]=c
def tips(p):
    """No brown specks on the shards of the cloak."""
    n=0
    for _ in range(3):
        for y in range(80,122):
            for x in range(8,60):
                c=p[x,y]
                if not c[3] or HX(c) not in ('886b4f','4c433f','715e4b','aa6344','251e2d','34171d','cb8e71'): continue
                N=[p[x+a,y+b] for a,b in N8]; b=sum(1 for q in N if blue(q)); r=sum(1 for q in N if q[3] and q[0]>q[1]+22 and lum(q)>20)*(2 if x>34 else 1)
                if b>=1 and r<=1 or not b and r==0 and sum(not q[3] for q in N)>=4:
                    p[x,y]=CL if sum(not q[3] for q in N)>=3 else rgb('192559'); n+=1
    return n
def holes(p,most=16):
    """Small gaps between the robe and the legs are the dark inside of the robe."""
    seen=set(); n=0
    for y0 in range(84,120):
        for x0 in range(30,96):
            if p[x0,y0][3] or (x0,y0) in seen: continue
            g,todo=[],[(x0,y0)]; seen.add((x0,y0)); big=False
            while todo:
                x,y=todo.pop(); g.append((x,y))
                if len(g)>400: big=True; break
                for a,b in N4:
                    q=(x+a,y+b)
                    if 0<=q[0]<128 and 0<=q[1]<128 and q not in seen and not p[q][3]: seen.add(q); todo.append(q)
            if not big and len(g)<=most:
                for q in g: p[q]=rgb('1c0a10')
                n+=len(g)
    return n
def fix(k,F,E):
    im=F[k].copy(); p=im.load()
    if k==5:                                    # the far arm swings behind the cloak, so nothing of it shows
        for v in poly([(46,57),(53.6,57),(53.4,68),(50,74),(49.6,79),(45,79)]):
            c=p[v]
            if c[3] and not blue(c) and not (v[0]>=52 and lum(c)<24): p[v]=rgb('192559' if (v[0]+v[1])%5 else '1a2863')
    if k in GONE: legs(im,k,E[k],1)
    if k in FAR: x,y,r=FAR[k]; hand(p,x,y,r,FARS)
    x,y,r=NEAR[k]; hand(p,x,y,r,SKIN); dx,dy=D[k-1]; jaw(p,(66+dx,28+dy,78+dx,38+dy)); a=tips(p); n=tidy(im)+holes(p); print(k,'specks on the cloak',a,'tidied',n,im.getbbox()); return im
if __name__=='__main__':
    F={k:Image.open(f'f-glassb-{k}.png').convert('RGBA') for k in range(1,9)}; E={k:Image.open(f'f-glass-{k}.png').convert('RGBA') for k in range(1,9)}; G=[fix(k,F,E) for k in range(1,9)]
    for k,g in enumerate(G): g.save(f'g-glass-{k+1}.png')
    print('colours',wc.sheet(G,'glass-sheet.png'))
