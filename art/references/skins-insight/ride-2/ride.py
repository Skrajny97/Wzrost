# ride.py: the rides of Autorski Wgląd after the accepted walks (26-27.12.2026). Every rider is one whole drawing by
# PixelLab; this program sets it on the riders' canvas (96 x 104: the sole on row 92, the eye then falls on row 31 or 32),
# puts single pixels right (outlines, reins, stray points) and gives the face the colours of the accepted walk.
#   narrator-male-big.png     drawn at the walk's size (128 x 128); PixelLab's own resize made narrator-male-small.png
#   system-male.png, system-female.png, narrator-female-1.png, -2.png   drawn at the riders' own size, so that eye,
#                             nose, mouth and chin have whole pixels of their own; the head of the accepted walk was
#                             the source of the face (art/inputs/riders/insight6-*.png on the art branch)
# Rows are added or taken out only below the head, columns only behind or in front of it: the two riders of Zbroja
# Systemu lie on the rows and columns of the rides the author had accepted before he asked for a clearer face.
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
def back(im,cs):
    """columns out of the wing and the cloak, behind the body"""
    o=Image.new('RGBA',(W,HT),CL)
    for i,x in enumerate(x for x in range(W) if x not in cs): o.paste(im.crop((x,0,x+1,HT)),(i+len(cs),0))
    return o
def front(im,c):
    """one column out of fist and thigh, in front of the head"""
    o=im.copy(); o.paste(Image.new('RGBA',(W-c,HT),CL),(c,0)); o.paste(im.crop((c+1,0,W,HT)),(c,0)); return o
def face(im,box,gain,ramp,lips,lip,eye,light):
    """each skin pixel of the face takes the nearest colour of the accepted walk's face, lips and eye theirs; no pixel changes its place"""
    p=im.load(); L=[]; ramp=[H(c) for c in ramp]
    for y in range(box[1],box[3]):
        for x in range(box[0],box[2]):
            q=p[x,y]
            if q[3] and q[0]>q[1]+14 and q[1]>q[2]+4 and q[0]>88: l=lum(q)*gain; p[x,y]=min(ramp,key=lambda c:abs(lum(c)-l)); L.append((x,y))
    for v in lips: p[v]=H(lip)
    for v in eye: p[v]=H(light)
    return L
def system_male():
    im,p=load('system-male'); p[24,77]=CL; im=front(back(seat(less(im,(41,51,63,75)),67),(9,13,16)),53); q=im.load()
    q[33,56]=q[33,57]; q[12,42]=q[13,42]; q[12,43]=q[13,43]; q[49,34]=H('875238')
    return im,face(im,(37,27,51,39),1.07,('e4b495','d9a788','be8a6d','966247','875238'),[(46,35),(47,35)],'966247',[(45,31),(46,31)],'74ede1')
def system_female():
    im,p=load('system-female')
    for v in ((24,30),(21,33),(22,32)):
        if min(p[v][:3])>150: p[v]=H('4db8a8')
    im=seat(more(im,(38,63,72))); q=im.load()
    for x in range(52,64):
        for y in range(55,63):
            if q[x,y][3] and q[x,y][0]>q[x,y][2]+12: q[x,y]=CL
    for i in range(7): q[52+i,55+i]=(R1,R2)[i%2]
    L=face(im,(39,28,50,40),1.12,('e6b899','cc997b','9b674c','7f4a31'),[(44,34)],'965d4a',[(42,31),(43,31)],'6de7dd')
    for v,c in {(45,32):'29353c',(46,33):'cc997b',(43,36):'cc997b',(44,36):'7f4a31'}.items(): q[v]=H(c)
    return im,[v for v in L+[(46,33)] if v!=(44,34)]          # the lips keep their colour in every tone
def narrator_female(n,rows,box,hair,fingers):
    im,p=load(f'narrator-female-{n}'); im=seat(more(im,rows),65); q=im.load(); head=(40,27,48,39)
    for a,b,c,d in (head,box):
        for y in range(b,d):
            for x in range(a,c):
                m={'e6ad87':'e6b899','d6b793':'e6b899','c39072':'d09e7f'}.get(HX(q[x,y]))
                if q[x,y][3] and m: q[x,y]=H(m)
    for v in hair: q[v]=H('ae8150')
    for v,c in {(42,32):'cad5cd',(43,32):'87b89c',(44,32):'4d755a',(44,36):'923425',(45,36):'923425',(46,34):'b17e61'}.items(): q[v]=H(c)
    at=lambda b,cs:[(x,y) for y in range(b[1],b[3]) for x in range(b[0],b[2]) if q[x,y][3] and HX(q[x,y]) in cs]
    L=[v for v in at(head,('e6b899','d09e7f','b17e61')) if v not in hair]+at(box,('e6b899','d09e7f','c39072','c08c6e','b17e61'))
    for v,c in fingers.items(): q[v]=H(c)
    return im,L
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
FIST={(57,53):'d09e7f',(57,54):'d09e7f',(55,55):'d09e7f',(56,55):'c08c6e',(57,55):'b17e61',(57,56):'d09e7f',(55,57):'c39072',(56,57):'b17e61'}
ALL={'skin-narrator-male':narrator_male,'skin-system-male':system_male,'skin-system-female':system_female,
     'skin-narrator-female':lambda:narrator_female(1,(),(52,52,60,59),[(41,38)],FIST),'skin-narrator-female-2':lambda:narrator_female(2,(77,),(52,51,60,58),[],{})}
if __name__=='__main__':
    path=os.path.join(ROOT,'tools','rider-tones.json'); game='--game' in sys.argv; T=open(path,encoding='utf8').read().split('\n')
    for look,f in ALL.items():
        im,L=f(); print(look,len(L),'pixels of skin')
        if not game: im.save(os.path.join(HERE,look+'-ride.png')); continue
        if look.endswith('-2'): continue
        im.save(os.path.join(ROOT,'src','client','art','riders',look+'.png')); i=[k for k,l in enumerate(T) if l.startswith(f'  "{look}":')][0]
        e=json.loads('{'+T[i].strip().rstrip(',')+'}')[look]; e['pixels']={'0':[list(v) for v in sorted(L)]}; T[i]=f'  "{look}": {json.dumps(e)}'+(',' if T[i].endswith(',') else '')
    if game: open(path,'w',encoding='utf8').write('\n'.join(T))
