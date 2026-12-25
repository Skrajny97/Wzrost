# make8.py: the four portraits of round eight put together from their drafts, cleaned by rule and by hand
import sys
import base8 as b
from base8 import *
from base8b import join
HX=lambda c:'%02x%02x%02x'%c[:3]
N8=[(a,c) for a in (-1,0,1) for c in (-1,0,1) if a or c]; N4=((1,0),(-1,0),(0,1),(0,-1)); CL=(0,0,0,0)
def solid(im):
    """One figure: no half-clear pixels, no loose crumbs."""
    p=im.load(); seen={}; parts=[]
    for y in range(128):
        for x in range(96):
            c=p[x,y]
            if c[3]: p[x,y]=(*c[:3],255) if c[3]>127 else CL
    for y in range(128):
        for x in range(96):
            if p[x,y][3] and (x,y) not in seen:
                q=[(x,y)]; seen[x,y]=1; n=[]
                while q:
                    u=q.pop(); n.append(u)
                    for a,c in N8:
                        v=(u[0]+a,u[1]+c)
                        if 0<=v[0]<96 and 0<=v[1]<128 and p[v][3] and v not in seen: seen[v]=1; q.append(v)
                parts.append(n)
    parts.sort(key=len,reverse=True)
    for n in parts[1:]:
        for v in n: p[v]=CL
    print('   loose parts taken away',[len(n) for n in parts[1:]]); return im
BONE=[(26,None),(38,'4a3826'),(54,'7a6448'),(74,'a88f68'),(100,'cdb78c'),(256,'e6d6ae')]
def dragon2(head=1,armour=3):
    im=b.dragon(); im=join(im,g('epic8-drag-armour',armour),'epic-drag8-armour'); im=join(im,g('epic8-drag-head',head),'epic-drag8-head'); p=im.load()
    for y in range(4,122):                      # the bow is made of the dragon's bone, like his mask
        for x in range(9,31):
            c=p[x,y]
            if not c[3] or 52<=y<=66 and x>=(13 if y>54 else 20): continue
            if sat(c)<16 and lum(c)>24:
                l=lum(c); h=next(h for t,h in BONE if l*1.25<t); p[x,y]=rgb(h or '2a1e16')
    J={'de9871':'eab087','c07e5c':'cb8e71','ae5837':'97653f','a77a67':'cb8e71','9d6a4f':'b27460','9e5d3d':'97653f','8a4e36':'97653f','86402b':'6d4939','723e2b':'6d4939','65392f':'5a3a28'}
    for y in range(26,37):                      # his jaw in the game's own skin, with a calm mouth under the teeth
        for x in range(45,58):
            if p[x,y][3] and HX(p[x,y]) in J: p[x,y]=rgb(J[HX(p[x,y])])
    for v,h in {(46,31):'b27460',(47,31):'97653f',(48,31):'97653f',(49,31):'97653f',(50,31):'b27460',(51,31):'eab087',(52,31):'cb8e71',(53,31):'b27460',(54,31):'6d4939',(47,32):'eab087',(48,32):'eab087',(49,32):'eab087',(50,32):'eab087',(51,32):'cb8e71',(52,32):'97653f',(46,32):'97653f',(47,33):'b27460',(48,33):'cb8e71',(49,33):'cb8e71',(50,33):'b27460',(51,33):'97653f',(49,30):'cb8e71',(50,30):'cb8e71',(53,30):'cb8e71',(54,30):'b27460',(55,30):'6d4939',(54,29):'b27460',(55,29):'97653f',(55,28):'97653f',(48,30):'e6d6b9',(44,30):'c3aa86',(51,103):'fed04a',(82,103):'fed04a',(29,90):'d2a066'}.items():
        if p[v][3]: p[v]=rgb(h)
    for y in range(60,66):                      # a whole buckle instead of a broken one
        for x in range(46,52):
            rim=x in (46,51) or y in (60,65); corner=x in (46,51) and y in (60,65)
            p[x,y]=rgb('050101' if corner else ('d4ba94' if y==60 or x==46 else '8e7454') if rim else '26130a')
    p[48,62]=p[49,62]=rgb('fed04a'); p[48,63]=p[49,63]=rgb('ae5837')
    glow=[(x,y) for y in range(80,112) for x in range(30,90) if p[x,y][3] and p[x,y][0]>200 and p[x,y][2]<90]
    for y in range(76,120):                     # the burning hem lights up the edges of his legs
        for x in range(36,71):
            c=p[x,y]
            if not c[3] or sat(c)>20 or lum(c)<26: continue
            d=min(((x-a)**2+(y-h)**2)**.5 for a,h in glow)
            if d<4.3: k=(4.3-d)/4.3*.75+.12; p[x,y]=(min(255,int(c[0]+k*105)),int(c[1]+k*26),int(c[2]-k*4),255)
    return im
def wyraj2(face=1,brow=None):
    im=join(b.wyraj(),g('epic8-wyraj-mask2',face),'epic-wyraj8b')
    if brow is not None: im=join(im,g('epic8-wyraj-brow',brow),'epic-wyraj8c')
    p=im.load()
    for y in range(57,65):                      # the hand on the bow gets the light skin of his face and of the other hand
        for x in range(13,25):
            h={'6f482f':'97653f','976a4e':'cb8e71'}.get(HX(p[x,y]))
            if p[x,y][3] and h: p[x,y]=rgb(h)
    for y in range(4,125):
        for x in range(96):
            c=p[x,y]
            if c[3] and min(c[:3])>205 and not (44<=x<=56 and 21<=y<=27): p[x,y]=rgb('57edcd' if x<33 else 'f5e48b')
    for v,h in {(16,68):'c2954d',(16,69):'c2954d',(16,70):'e5be6f',(19,53):'050101',(19,54):'050101',(24,23):'050101'}.items(): p[v]=rgb(h)
    for v in ((19,9),(19,10),(19,11),(19,12)): p[v]=CL
    K={'O':'0d0200','H':'eab087','L':'e4ab85','M':'cb8e71','N':'b27460','D':'97653f'}
    for y,row in enumerate(('OHLLLMO.','ODDDLMMO','OLLLLMMN','ODDDLMMN','OLLLMMNN','ODDDMMNO','.OLMMNO.','..OOOO..')):       # the hand on his belt with its fingers
        for x,ch in enumerate(row):
            if ch!='.': p[53+x,59+y]=rgb(K[ch])
    return im
def glass3(robe=2,chest=None):
    im=join(b.glass(),g('epic8-glass-mask',2),'epic-glass8'); im=join(im,g('epic8-glass-robe',robe),'epic-glass8b')
    if chest is not None: im=join(im,g('epic8-glass-chest',chest),'epic-glass8c')
    p=im.load(); K={'O':'160101','H':'eab087','L':'cb8e71','M':'b27460','N':'97653f','D':'6d4939'}
    for y,row in enumerate(('.OOOOO..','OHLLMNO.','ODDDLMNO','OLLMLMND','ODDDLMND','OLLMMNND','ODDDMNDO','.OLMNDO.','..OOOO..')):      # the hand on his belt: a whole fist with its fingers
        for x,ch in enumerate(row):
            if ch!='.': p[53+x,60+y]=rgb(K[ch])
    p[52,66]=rgb('160101')
    return im
def porcelain3(head=1):
    im=join(b.porcelain(),g('epic8-porc-armour',2),'epic-porc8-armour'); im=join(im,g('epic8-porc-crown',head),'epic-porc8b'); p=im.load()
    E={28:(47,'6b4a1c 6b4a1c 6b4a1c'),29:(47,'ffdc62 fffbe0 ffdc62'),30:(47,'b5802a ffb02e b5802a')}      # two burning golden eyes of the same size
    for y,(x,row) in E.items():
        for k,h in enumerate(row.split()): p[x+k,y]=rgb(h); p[x+6+k,y]=rgb(h)
    for v,h in {(46,28):'a4a6b0',(46,29):'90919f',(50,29):'a4a6b0',(52,28):'bbbdc4',(52,29):'c4c8ce',(52,30):'c4c8ce',(56,29):'90919f',(56,28):'8e8f95',(46,30):'dee0e2',(50,30):'afb5c5'}.items(): p[v]=rgb(h)
    gold=lambda c:c[3] and c[0]>c[2]+48 and c[0]>c[1]+8 and c[0]>120
    am=Image.open(O+'epic-porc8-armour-mask.png').convert('L').load(); H=(52.5,47.5); D=lambda v:((v[0]+.5-H[0])**2+(v[1]+.5-H[1])**2)**.5
    A=[(x,y) for y in range(28,90) for x in range(20,78) if am[x,y]>127 and p[x,y][3]]; G=[v for v in A if gold(p[v])]; L={v:lum(p[v]) for v in A}
    for v in A:                                 # the porcelain a little cooler and darker, so that the light in its cracks shows
        if v not in G and sat(p[v])<34 and L[v]>84: l=L[v]; p[v]=rgb('eef3fb' if l>243 else 'dbe3f0' if l>228 else 'c3cde0' if l>208 else 'a7b3cb' if l>180 else '8793ae' if l>140 else '626d8a')
    for y in range(27,125):                     # the robe, gloves, boots and mask in the same cool white
        for x in range(96):
            c=p[x,y]
            if c[3] and (x,y) not in L and sat(c)<20 and 84<lum(c)<244: p[x,y]=(max(0,c[0]-10),max(0,c[1]-3),min(255,c[2]+10),255)
    for v in G:                                 # white gold over his heart, where it was struck, gold in the cracks that run from there
        d=D(v); p[v]=rgb('fffbe0' if d<2.4 else 'fff0a8' if d<4.6 else 'ffdc62' if L[v]>140 or d<9 else 'f0a83a' if L[v]>104 else 'b5782a')
    for v in G:
        d=D(v)
        if d<8:
            for i,j in N4:
                u=(v[0]+i,v[1]+j)
                if u in L and u not in G and sat(p[u])<60 and L[u]>150: p[u]=rgb('ffe9a0' if d<4 else 'f1dfb4')
    F=[(x,y) for y in range(63,68) for x in range(50,59) if lum(p[x,y])<24 and sum(lum(p[x+i,y+j])>90 for i,j in N4)>=3]
    for v in F: p[v]=rgb('56617e')               # the fingers of the glove on his belt, without black holes between them
    edge=[(x,y) for y in range(4,33) for x in range(33,66) if not p[x,y][3] and any(p[x+a,y+c][3] and (y<30 or 42<x<58) for a,c in N4)]
    for v in edge: p[v]=rgb('0a0c18')           # the crown of shards gets the dark outline of the rest of the figure
    return im
if __name__=='__main__':
    for n,f in (('dragon',dragon2),('wyraj',lambda:wyraj2(1,1)),('glass',lambda:glass3(2,1)),('porcelain',porcelain3)):
        if len(sys.argv)<2 or n in sys.argv[1:]: print(n); solid(f()).save(f'm-{n}.png')
