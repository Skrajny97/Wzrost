# ride.py: the rides of Autorski Wgląd after the accepted walks (26-27.12.2026). Every rider is one whole drawing by
# PixelLab; this program sets it on the riders' canvas (96 x 104: the sole on row 92, the eye then falls on row 30 to 32),
# puts single pixels right (outlines, reins, stray points) and gives the face the colours of the accepted walk.
#   narrator-male-big.png    drawn at the walk's size (128 x 128); PixelLab's own resize made narrator-male-small.png
#   narrator-female.png      drawn at the riders' own size
#   system-male-large.png, system-female-large.png   Zbroja Systemu from scratch, 72 x 108, the way of all the accepted
#                            riders: the portrait and the rider's mannequin (art/prompts.json, rider6-skin-system-*-slim)
#   system-male-1.png, -2.png, system-female-1.png, -2.png   the same riders painted whole once more at the riders' own
#                            size, so that eye, nose and mouth have pixels of their own; two of each for the author
# No row or column of a head is added or taken away.
#   python3 ride.py         writes <name>-ride.png here and says which pixels are skin
#   python3 ride.py --game  writes the riders and their skin pixels into the game (then tools/rider-tones.py)
import json,os,sys
from PIL import Image
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.join(HERE,'..','..','..','..'); W,HT=96,104
CL=(0,0,0,0); H=lambda s:tuple(int(s[i:i+2],16) for i in (0,2,4))+(255,); HX=lambda c:'%02x%02x%02x'%c[:3]
BK,R1,R2=H('050507'),H('6b4430'),H('4a2d1f'); lum=lambda c:.3*c[0]+.59*c[1]+.11*c[2]
def load(n):
    im=Image.open(os.path.join(HERE,n+'.png')).convert('RGBA'); p=im.load()
    for x in range(im.width):
        for y in range(im.height): p[x,y]=p[x,y][:3]+(255,) if p[x,y][3]>127 else CL
    return im,p
def seat(im,toe=66,sole=92):
    p=im.load(); w,h=im.size; s=max(y for y in range(h) for x in range(w//2,w) if p[x,y][3]); t=max(x for y in range(s-6,s+1) for x in range(w) if p[x,y][3])
    o=Image.new('RGBA',(W,HT),CL); o.paste(im,(toe-t,sole-s)); return o
def more(im,ys):
    """after each row of ys the same row once more"""
    o=Image.new('RGBA',(W,HT+len(ys)),CL); y=0
    for s in range(HT):
        for _ in range(2 if s in ys else 1): o.paste(im.crop((0,s,W,s+1)),(0,y)); y+=1
    return o
def less(im,ys):
    """without the rows ys, each like the row after it"""
    o=Image.new('RGBA',(W,HT),CL); y=0
    for s in range(HT):
        if s not in ys: o.paste(im.crop((0,s,W,s+1)),(0,y)); y+=1
    return o
def move(im,dx,dy): o=Image.new('RGBA',(W,HT),CL); o.paste(im,(dx,dy)); return o
def paint(p,D):
    for v,c in D.items(): p[v]=H(c) if c else CL
def strap(p,L):
    for i,v in enumerate(L): p[v]=(R1,R2)[i%2]
def off(p,box,light=999):
    """the drawing's own reins off (and pure white between them)"""
    for x in range(box[0],box[2]):
        for y in range(box[1],box[3]):
            c=p[x,y]
            if c[3] and (c[0]>c[2]+10 and c[0]>c[1]+6 or min(c[:3])>light): p[x,y]=CL
def inside(P,x,y):
    n=False; j=len(P)-1
    for i in range(len(P)):
        a,b=P[i]; c,d=P[j]
        if (b>y+.5)!=(d>y+.5) and x+.5<(c-a)*(y+.5-b)/(d-b)+a: n=not n
        j=i
    return n
def glow(im,x0):
    """the thin lines of light on the armour (x >= x0, not the wing, not the head) in the turquoise of the accepted walk"""
    p=im.load()
    for y in range(HT):
        for x in range(x0,W):
            c=p[x,y]
            if y<37 and x<=(47 if y<30 else 60): continue
            if c[3] and c[1]-c[0]>=40 and c[2]-c[0]>=25 and c[1]>=100: l=lum(c); p[x,y]=H('2f8f88' if l<104 else '43b3a5' if l<128 else '57d2c2' if l<165 else '74ede1' if l<215 else 'd9fffa')
    return im
def wider(im,head,cols,dx):
    """below the head each column of cols stands twice (shoulder and breast); the head keeps every pixel and its place"""
    p=im.load(); g=Image.new('RGBA',(W,HT),CL); h=g.load(); o=Image.new('RGBA',(W,HT),CL); q=o.load()
    for y in range(HT):
        X=0
        for x in range(W):
            c=p[x,y]
            if inside(head,x,y): h[x,y]=c if c[3] else CL; c=CL
            for _ in range(2 if x in cols else 1):
                if X<W: q[X,y]=c
                X+=1
    o=move(o,dx,0); o.alpha_composite(g); return o
SKIN=('e6b899','d9a788','d09e7f','c39072','be8a6d','966247','875238','7f4a31','a48279','a17464')
def skin_at(im,box): p=im.load(); return [(x,y) for y in range(box[1],box[3]) for x in range(box[0],box[2]) if p[x,y][3] and HX(p[x,y]) in SKIN]
def system_male_1():
    im,p=load('system-male-1'); p[60,40]=p[61,40]=H('050608'); p[60,41]=H('1c2528'); off(p,(63,46,76,56)); strap(p,[(63,46),(64,47),(64,48),(65,49),(66,50),(67,51),(68,51),(69,52)])
    paint(p,{(49,24):'d9a788',(49,25):'d9a788',(50,25):'f2fbf8',(51,25):'1f9aa0',(52,25):'d9a788',(53,26):'be8a6d',(54,26):None,(49,27):'d9a788',(54,27):'966247',(53,28):'875238',(54,28):None,(51,29):'966247',(52,29):'966247',(53,29):'875238',(53,30):'875238',(53,31):'7f4a31',(50,32):'966247',(51,32):'875238',(52,32):'7f4a31'})
    for y in range(24,33):
        for x in range(49,55):
            if HX(p[x,y])=='d8ab8d': p[x,y]=H('e6b899')
    p[21,35]=H('4db8a8'); im=glow(move(im,-6,5),35)
    im=wider(im,[(34.9,18),(52,18),(52,38),(45,38),(43,37),(41,35),(35.9,35),(34.9,31),(33.9,31),(33.9,25)],(39,45),-1); return im,skin_at(im,(42,28,50,39))
def system_male_2():
    im,p=load('system-male-2'); im=move(im,-7,12); p=im.load()
    for y in (23,24,25,26): p[47,y]=H('74ede1')
    M={'d9a788':'e6b899','ae8973':'be8a6d','d4bba9':'d9a788','c0b2a2':'d9a788'}
    for y in range(27,35):
        for x in range(40,49):
            if p[x,y][3] and HX(p[x,y]) in M and not (x==44 and y>27): p[x,y]=H(M[HX(p[x,y])])
    paint(p,{(44,27):'d9a788',(45,28):'f2fbf8',(46,28):'1f9aa0',(47,28):'d9a788',(48,29):'be8a6d',(48,30):'966247',(47,31):'d9a788',(46,32):'966247',(47,32):'875238',(47,33):'875238',(45,34):'be8a6d',(46,34):'966247',(47,34):'7f4a31'})
    off(p,(52,47,72,62)); strap(p,[(56,52),(57,53),(58,54),(59,54),(60,55),(61,56),(62,56)]); im=move(less(im,(78,82)),0,2); return im,skin_at(im,(39,28,50,38))
def lady(f,dx,dy,eye,nose,lips,reins,fix):
    im,p=load(f); off(p,(60,44,84,66),225); paint(p,fix); ex,ey=eye
    for y in range(ey-2,ey+7):
        for x in range(ex-2,ex+6):
            h=HX(p[x,y]) if p[x,y][3] else ''
            if h in ('e2b9a7','dcab96','e8a893','eec1ab'): p[x,y]=H('e6b899')
            elif h in ('d4a18e','d2bba4','cdb29e','d0947b'): p[x,y]=H('d9a788')
    for i,c in enumerate(('e4f4f1','5cc9c2','1d7d84')): p[ex+i,ey]=H(c)
    p[nose]=H('966247'); lx,ly=lips[0]
    for v,c in {(ex-1,ey+1):'d9a788',(ex-1,ey+2):'d9a788',(ex-1,ey+3):'d09e7f',(lx-1,ly):'d9a788',(lx-1,ly+1):'c39072',(lx+1,ly+1):'d9a788',(ex+3,ey+2):'d9a788'}.items():
        if p[v][3]: p[v]=H(c)
    for v in lips: p[v]=H('923425')
    strap(p,reins); im=move(im,dx,dy); p=im.load()
    for y in range(37,43):          # the middle of the shoulder plate is steel, only its edge is light
        for x in range(33,39):
            c=p[x,y]; l=lum(c)
            if c[3] and c[1]-c[0]>=40 and c[1]>90: p[x,y]=H('8fb0b3' if l>150 else '6f9094' if l>115 else '4f6b70')
    return im,[v for v in skin_at(im,(39,28,49,38)) if v not in [(a+dx,b+dy) for a,b in lips]]
def system_female_1(): return lady('system-female-1',-9,8,(51,22),(55,24),((52,26),(53,26)),[(66,47),(67,48),(68,49),(69,49),(70,50),(71,51)],{(38,12):'4db8a8',(27,76):'0b151d',(51,28):'875238',(52,28):'966247'})
def system_female_2(): return lady('system-female-2',-7,0,(49,30),(53,32),((50,34),(51,34)),[(64,55),(65,56),(66,56),(67,57),(68,58),(69,58)],{(37,42):'4db8a8',(37,43):'4db8a8',(49,36):'875238',(50,36):'966247'})
def narrator_female():
    im,p=load('narrator-female'); im=seat(more(im,(77,)),65); q=im.load(); head,hand=(40,27,48,39),(52,51,60,58)
    for a,b,c,d in (head,hand):
        for y in range(b,d):
            for x in range(a,c):
                m={'e6ad87':'e6b899','d6b793':'e6b899','c39072':'d09e7f'}.get(HX(q[x,y]))
                if q[x,y][3] and m: q[x,y]=H(m)
    for v,c in {(42,32):'cad5cd',(43,32):'87b89c',(44,32):'4d755a',(44,36):'923425',(45,36):'923425',(46,34):'b17e61'}.items(): q[v]=H(c)
    at=lambda b,cs:[(x,y) for y in range(b[1],b[3]) for x in range(b[0],b[2]) if q[x,y][3] and HX(q[x,y]) in cs]
    return im,at(head,('e6b899','d09e7f','b17e61'))+at(hand,('e6b899','d09e7f','c39072','c08c6e','b17e61'))
def narrator_male():
    im,p=load('narrator-male-small'); im=seat(im); p=im.load(); p[33,27]=BK; p[40,38]=H('3c3b42'); p[40,39]=H('4d4c54')
    for x in (30,31,32,33): p[x,73]=H('0d0d1b')
    for v in ((54,59),(56,60)): p[v]=R2
    p[55,59]=H('33251c'); L=[]
    for a,b,c,d in ((39,32,47,39),(49,51,58,60)):
        for y in range(b,d):
            for x in range(a,c):
                q=p[x,y]
                if q[3] and q[0]>q[1]+18 and q[1]>q[2]+4 and q[0]>90 and q[1]/q[0]<.8: p[x,y]=tuple(min(v,round(q[i]*(1.04,1.115,1.133)[i])) for i,v in enumerate((236,190,158)))+(255,); L.append((x,y))
    return im,L
ALL={'skin-narrator-male':narrator_male,'skin-narrator-female':narrator_female,'skin-system-male':system_male_1,'skin-system-female':system_female_1,'skin-system-male-2':system_male_2,'skin-system-female-2':system_female_2}
RIM={'skin-system-female':.45}      # her lips are no rim of the skin
if __name__=='__main__':
    path=os.path.join(ROOT,'tools','rider-tones.json'); game='--game' in sys.argv; T=open(path,encoding='utf8').read().split('\n')
    for look,f in ALL.items():
        im,L=f(); print(look,len(L),'pixels of skin')
        if not game: im.save(os.path.join(HERE,look+'-ride.png')); continue
        if look.endswith('-2'): continue
        im.save(os.path.join(ROOT,'src','client','art','riders',look+'.png')); i=[k for k,l in enumerate(T) if l.startswith(f'  "{look}":')][0]
        e=json.loads('{'+T[i].strip().rstrip(',')+'}')[look]; e.update({'rims_below':RIM[look]} if look in RIM else {}); e['pixels']={'0':[list(v) for v in sorted(L)]}; T[i]=f'  "{look}": {json.dumps(e)}'+(',' if T[i].endswith(',') else '')
    if game: open(path,'w',encoding='utf8').write('\n'.join(T))
