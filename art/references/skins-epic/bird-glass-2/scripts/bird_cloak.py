# bird_cloak.py: the bird man's cloak as a fan of the portrait's own feathers, laid behind the body of bm-a1: a pattern for PixelLab
from lib import *
from feather import feather
from row import row
OLD=[(40,51),(46.6,50),(49.6,50.6),(51.6,52),(51.6,60),(50.4,64),(50.4,69),(51.4,72),(53.4,75),(55,80),(55,87),(56,89),(60,90.4),(61,92),(60,95),(57,99),(52,104.6),(50,107),(50,124),(0,124),(0,70)]
TEAL=('0a2a30','0f423f','07191e')
def cloth(p,P,step=5.4,lean=.34):
    S=poly(P)
    for x,y in S: f=(x+(y-50)*lean)%step; p[x,y]=H(TEAL[1] if f<1.2 and y>60 else TEAL[2] if f>step-1.5 else TEAL[0])
    for x,y in S:
        if any((x+a,y+b) not in S and not p[x+a,y+b][3] for a,b in N4): p[x,y]=H('020c06')
    return S
VAR={
 'one':dict(base=[(47.4,50),(58,50),(58,70),(58,92),(54,102),(49,109),(40,106),(28,98),(20,92),(36,74),(45,60)],
   F=[([(48,52),(40,72),(4.6,86)],4.8,.62),([(52,56),(55,84),(53,106)],5.0,.55),([(48,51),(41,76),(9,98)],5.8,.86),([(48.6,51),(44.6,82),(15,110)],6.2,.94),([(50.4,51),(51.6,86),(45.4,118)],6.0,.9),([(49.2,51),(47.8,84),(28.6,120.4)],6.4,1.0)]),
 'two':dict(base=[(47.4,50),(58,50),(58,70),(58,92),(54,102),(49,109),(40,106),(28,98),(20,92),(36,74),(45,60)],
   F=[([(48,52),(40,72),(6,90)],5.4,.66),([(52,56),(55,84),(53,108)],5.0,.55),([(48,51),(42,78),(10.6,104)],6.0,.84),([(48.6,51),(45.6,82),(20.6,115.6)],6.4,.92),([(50.4,51),(51.6,86),(46,117)],6.0,.86),([(49.2,51),(48.6,84),(33.4,121)],6.4,.96),([(48.4,51),(44,72),(22,94)],5.2,1.0),([(49.6,51),(48.6,76),(38,101)],5.4,1.05)])}
def make(base,v,out):
    im=load(base); p=im.load(); keep=im.copy().load(); O=poly(OLD)
    for u in O: p[u]=CL
    lay=Image.new('RGBA',(128,128),CL); q=lay.load(); cloth(q,VAR[v]['base'])
    for P,w,s in VAR[v]['F']:
        for u,c in feather(P,w,s).items(): q[u]=c
    for y in range(128):
        for x in range(128):
            if q[x,y][3] and not p[x,y][3]: p[x,y]=q[x,y]
    M={(x,y) for y in range(128) for x in range(128) if q[x,y][3] and p[x,y]==q[x,y] and not (keep[x,y][3] and (x,y) not in O)}|O
    grow=set(M)
    for x,y in M:
        for a,b in N8:
            u=(x+a,y+b)
            if 0<=u[0]<128 and 0<=u[1]<128 and not keep[u][3]: grow.add(u)
    save(im,grow,out); return im
if __name__=='__main__':
    a=make('bm-a1.png','one','bird-cloak-1'); b=make('bm-a1.png','two','bird-cloak-2')
    print(row([a,b,show('bird-cloak-1')],(0,0,90,126),'v1.png',3,8))
