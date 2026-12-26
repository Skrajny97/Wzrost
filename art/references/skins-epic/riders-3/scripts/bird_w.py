# bird_w.py: Ptak z Wyraju, her, seated from the parts of her new walk (../reszta-bw/birdwwalk.py); like his, everything above the hip sits U pixels deeper
from sitlib import *
B=module(S+'reszta-bw/birdwwalk.py','birdwwalk'); wd=os.getcwd(); os.chdir(S+'reszta-bw')
A=B.ARM; P=B.P; poly=B.poly; ox,oy=B.OFF; mv=B.move
FEATH={n:B.feather(n,2) for n in B.ORDER}; PL=B.plume(0); HAIR=B.hair(0); LEG=B.near_leg(1); FIN=B.finish; os.chdir(wd)
U=3; FX,FY=.95,.815; ROOT=(53,48); AT=(52.5,48+oy+U); HX,HY=.94,.95; HR=(60,30)
def compose(up=11,fore=86,sit=None):
    C={}; tag={}
    def lay(n,S_):
        for v,c in S_.items():
            if 0<=v[0]<128 and 0<=v[1]<128: C[v]=c; tag[v]=n
    bright=lambda c:1.35 if lum(c)>150 or c[2]>c[1]+30 else 1.1 if lum(c)<10 else 1
    lay('cloth',scaled(B.CLOTHS,FX,ROOT,AT,sy=FY))
    for n in B.ORDER: lay(n,scaled(mv(FEATH[n],0,0),FX,(ROOT[0],ROOT[1]+oy),AT,sy=FY,like=bright))
    lay('leg',thigh(poly([(57,75),(66,72),(77,72.8),(83.6,76),(86.8,80),(86.8,88),(82,90),(63,90.4),(54,89),(54,81)]),('7fc98a','2f9a68','1f7a56','14493a','1b2225','0f1315')))
    lay('shin',{(x+14,y-11):c for (x,y),c in LEG.items() if y>=88 and not (y<100 and x<67)})
    fist={}
    if sit:
        q=Image.open(sit).convert('RGBA').load(); m=Image.open('epic-sit-bw-mask.png').load()
        for y in range(128):
            for x in range(128):
                if not m[x,y]: continue
                c=q[x,y][:3]+(255,)
                if not(x>=77 and y<74):
                    if q[x,y][3]>=128: C[x,y]=c; tag[x,y]='leg'
                    elif tag.get((x,y)) in ('leg','shin'): C.pop((x,y)); tag.pop((x,y))
                elif q[x,y][3]>=128: fist[x,y]=c
    lay('hip',{(x-1+round(max(0,(y-74))*-.12),y+1-round(max(0,(y-74))*.2)):c for (x,y),c in mv(P['hip'],ox,oy).items()})
    lay('torso',mv(P['torso'],ox,oy+U)); lay('torso',mv(P['farm'],ox,oy+U)); lay('neck',mv(P['neck'],ox,oy+U)); lay('lock',mv(P['lock2'],ox,oy+U))
    pl=mv(PL,ox,oy+U+1); low={}
    for x,y in pl: low[x]=max(low.get(x,0),y)
    h=scaled(HAIR,HX,HR,(HR[0]+ox,HR[1]+oy+U),sy=HY); lay('hair',{v:c for v,c in h.items() if v[1]>low.get(v[0],0)})
    arm=raised(A,(B.SH[0]+1,B.SH[1]+U),up,fore)
    if fist: arm={v:c for v,c in arm.items() if v[0]<78}
    lay('arm',arm); lay('arm',fist); lay('mantle',mv(P['mantle'],ox+1,oy+U)); lay('lock',mv(P['lock'],ox,oy+U)); lay('plume',pl); lay('mask',mv(P['mask'],ox,oy+U))
    im=FIN(dict(C),{v for v,t in tag.items() if t=='hair'}); return im,tag
if __name__=='__main__': im,tag=compose(sit=sys.argv[1] if len(sys.argv)>1 else None); im.save('g-bw.png'); look(im,'v1.png').save('soft-bw.png')
