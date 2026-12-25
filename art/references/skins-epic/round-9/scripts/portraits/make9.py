# make9.py: the four portraits of round nine: the women of Ptak z Wyraju and Żywy Witraż, each with the accepted man's mask pixel by pixel
import sys
from base9 import *
MB=Image.open(S+'skins/ocena7/lucznik-A-gra.png').convert('RGBA').load(); MG=Image.open(S+'skins/ocena7/kleryk-A-gra.png').convert('RGBA').load()
def bird_mask(im,dx,dy):
    p=im.load()
    for y in range(20,29):
        for x in range(44,56):
            if y==28 and x in (47,52,53,55): continue
            p[x+dx,y+dy]=MB[x,y]
def glass_mask(im,dx,dy):
    p=im.load(); skin=lambda c:c[3] and c[0]>190 and c[1]>120 and c[2]>90 and c[0]-c[2]>60 and c[1]-c[2]>25 and not c[1]>235
    for y in range(22,32):
        for x in range(45,58):
            c=MG[x,y]
            if not c[3] or (y>=31 and (x<48 or x>54)) or (y>30 and lum(c)<16): continue
            p[x+dx,y+dy]=c
SK=[(52,'5a3a28'),(78,'6d4939'),(104,'97653f'),(132,'b27460'),(164,'cb8e71'),(256,'eab087')]
def skin(im,areas,gain=1.0):
    p=im.load(); n=0
    for P in areas:
        for v in poly(P):
            c=p[v]
            if c[3] and c[0]>c[2]+24 and c[0]>c[1]+14 and lum(c)>34 and not (c[1]<c[0]*.42 and c[0]>120): l=lum(c)*gain; p[v]=rgb(next(h for t,h in SK if l<t)); n+=1
    return n
def put(im,rows):
    p=im.load()
    for (x,y),row in rows.items():
        for i,h in enumerate(row.split()):
            if h!='.': p[x+i,y]=CL if h=='-' else rgb(h)
def string(im,x0,y0,y1,steps,dy=0):
    """The taut string of the bow from tip to tip, in the man's turquoise."""
    p=im.load()
    for y in range(y0,y1+1): p[x0+sum(y>=s for s in steps),y+dy]=rgb('57edcd')
PAL={'O':'0d0402','L':'eab087','M':'cb8e71','D':'b27460','N':'97653f','n':'6d4939','H':'f3c5a0'}
FIST_B=['.OOOOO..','OHLLLMO.','ODDLLLMO','OLLLLLMN','ODDDLLMN','OLLLLMNO','.OOLMNO.','...OOO..']
FIST_S=['.OOOOO.','OHLLLMO','ODDLLMO','OLLLLMN','ODDLLMN','OLLLMNO','.OOOOO.']
HANG=['..OLLO..','OHLLLLO.','OLLLLLMO','OLLLLLMO','OLDLDLMO','OLDLDMNO','.OOOOOO.']
def hand(im,x0,y0,rows):
    p=im.load()
    for y,row in enumerate(rows):
        for x,ch in enumerate(row):
            if ch!='.': p[x0+x,y0+y]=rgb(PAL[ch])
def solid(im):
    p=im.load(); seen=set(); parts=[]
    for y in range(128):
        for x in range(96):
            c=p[x,y]; p[x,y]=(*c[:3],255) if c[3]>127 else CL
    for y in range(128):
        for x in range(96):
            if p[x,y][3] and (x,y) not in seen:
                q=[(x,y)]; seen.add((x,y)); n=[]
                while q:
                    u=q.pop(); n.append(u)
                    for a,c in N8:
                        v=(u[0]+a,u[1]+c)
                        if 0<=v[0]<96 and 0<=v[1]<128 and p[v][3] and v not in seen: seen.add(v); q.append(v)
                parts.append(n)
    parts.sort(key=len,reverse=True)
    for n in parts[1:]:
        for v in n: p[v]=CL
    print('   loose parts taken away',[len(n) for n in parts[1:]],im.getbbox()); return im
def bird_a():
    im=g('epic9-bird-woman-a2',2); p=im.load(); bird_mask(im,-1,1); print('   skin',skin(im,[[(44,28),(54,28),(54,38),(46,38)],[(13,55),(25,55),(25,66),(13,66)],[(52,54),(60,54),(60,62),(52,62)]],1.04))
    put(im,{(47,31):'b23c40 b23c40 c4474a',(47,32):'cb8e71 d9666a eab087',(40,29):'2f8653',(40,30):'2f8653',(40,31):'2f8653'})
    hand(im,52,55,FIST_S); string(im,26,15,105,(32,44,56,78,89,101)); return im
def bird_b():
    im=g('epic9-bird-woman-b2',0); p=im.load(); q=g('epic9-bird-woman-a2',1).load(); bird_mask(im,-1,3)
    for v in poly([(60,64),(71,64),(71,78),(60,78)]):            # her hanging hand, bare and closed
        if q[v][3] or p[v][3]: p[v]=q[v]
    print('   skin',skin(im,[[(44,31),(53,31),(53,41),(46,41)],[(13,55),(25,55),(25,67),(13,67)],[(62.6,68),(71,68),(71,75.4),(62.6,75.4)]],1.04))
    put(im,{(47,33):'b23c40 b23c40 c4474a',(47,34):'cb8e71 d9666a eab087',(40,33):'175c4b'})
    hand(im,62,69,HANG); string(im,26,16,106,(33,45,57,79,91,103)); return im
def glass_a():
    im=g('epic9-glass-woman-a2',3); p=im.load(); q=g('epic9-glass-woman-a2',0).load()
    for v in poly([(42,39),(57,39),(58,46),(56,58),(43,58),(41,46)]):       # a breastplate without a cross
        u=(v[0]-2,v[1]+2)
        if q[u][3]: p[v]=q[u]
    for v in poly([(8,6),(24,6),(24,46),(8,46)]): p[v]=CL                   # the plain staff of the man instead of the twisted one
    for v in poly([(8,6),(24,6),(24,46),(8,46)]):
        u=(v[0]-1,v[1]+2)
        if 0<=u[0] and q[u][3]: p[v]=q[u]
    glass_mask(im,-1,-3); print('   skin',skin(im,[[(45,28),(55,28),(55,40),(45,40)],[(14,44),(24,44),(24,56),(14,56)],[(52,54),(62,54),(62,64),(52,64)]],1.0))
    hand(im,53,55,FIST_B); put(im,{(48,31):'eab087 8e1f33 b2304a b2304a 8e1f33',(48,32):'eab087 cb8e71 d0606e d0606e cb8e71'}); return im
def glass_b():
    im=g('epic9-glass-woman-b2',0); glass_mask(im,-2,-1); print('   skin',skin(im,[[(44,30),(54,30),(54,42),(44,42)],[(14,46),(24,46),(24,58),(14,58)],[(51,56),(61,56),(61,66),(51,66)]],1.0))
    hand(im,52,57,FIST_B); put(im,{(48,33):'8e1f33 b2304a b2304a 8e1f33',(48,34):'cb8e71 d0606e d0606e cb8e71',(55,64):'160101'}); p=im.load()
    for v in poly([(20,20),(60,20),(60,36),(46,36),(36,50),(34,68),(20,68)]):       # a blue shine on the raven hair
        h={'272734':'2b3352','383d45':'4d6087'}.get(HX(p[v]))
        if p[v][3] and h and not (v[0]<23 and v[1]>28 and v[1]<50 and v[0]<21): p[v]=rgb(h)
    return im
JOBS={'bird-A':bird_a,'bird-B':bird_b,'glass-A':glass_a,'glass-B':glass_b}
if __name__=='__main__':
    for n,f in JOBS.items():
        if len(sys.argv)<2 or n in sys.argv[1:]: print(n); solid(f()).save(f'm-{n}.png')
