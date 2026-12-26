# bird_m.py: Ptak z Wyraju, him, seated from the layers of his new walk (../reszta-bw/birdwalk.py). His mask and neck stand higher than the other riders' heads, so everything above the hip sits U pixels deeper: eye to seat as with all riders
from sitlib import *
B=module(S+'reszta-bw/birdwalk.py','birdwalk'); wd=os.getcwd(); os.chdir(S+'reszta-bw')
A=B.arm_part(); P=B.P; poly=B.poly; ox,oy=B.OFF; mv=B.move
FEATH={n:B.feather(n,2) for n in B.ORDER}; PL=B.plume(5); LEG=B.near_leg(1); hx,hy=B.birdlayers.HEAD_AT; os.chdir(wd)
U=3; FAN=.82; ROOT=(49,51); AT=(49,52+U)
def compose(up=13,fore=86,sit=None):
    """sit: PixelLab's drawing of thigh, knee and fist (epic-sit-bm), laid into its mask; the fist goes down with the upper body"""
    C={}; tag={}
    def lay(n,S_):
        for v,c in S_.items():
            if 0<=v[0]<128 and 0<=v[1]<128: C[v]=c; tag[v]=n
    bright=lambda c:1.35 if lum(c)>150 or c[2]>c[1]+30 else 1.1 if lum(c)<10 else 1
    lay('cloth',scaled(mv(B.CLOTHS,ox,oy-2),FAN,ROOT,AT))
    for n in B.ORDER: lay(n,scaled(FEATH[n],FAN,ROOT,AT,like=bright))
    lay('leg',thigh(poly([(56,75),(66,72),(77,72.6),(84,76),(87,80),(87,88),(82,90),(62,90.6),(53,89.6),(53,81)]),('2f4c45','282f30','1f2225','16181b','0b0d0f')))
    lay('shin',{(x+14,y-11):c for (x,y),c in LEG.items() if y>=88 and not (y<100 and x<67)})
    fist={}
    if sit:
        q=Image.open(sit).convert('RGBA').load(); m=Image.open('epic-sit-bm-mask.png').load()
        for y in range(128):
            for x in range(128):
                if not m[x,y]: continue
                c=q[x,y][:3]+(255,)
                if y>=71 or x<77 and y>=69:
                    if q[x,y][3]>=128: C[x,y]=c; tag[x,y]='leg'
                    elif tag.get((x,y)) in ('leg','shin'): C.pop((x,y)); tag.pop((x,y))
                elif q[x,y][3]>=128: fist[x,y+U]=c
    lay('hip',{(x-1+round(max(0,(y-74))*-.12),y+1-round(max(0,(y-74))*.2)):c for (x,y),c in mv(P['hip'],ox,oy).items()})
    lay('torso',mv(P['torso'],ox,oy+U)); lay('torso',mv(P['farm'],ox,oy+U)); lay('neck',mv(P['neck'],ox,oy+U)); lay('neck',mv(P['collar'],ox,oy+U))
    arm=raised(A,(B.SH[0]+1,B.SH[1]+U),up,fore)
    if fist: arm={v:c for v,c in arm.items() if v[0]<78}
    lay('arm',arm); lay('arm',fist); lay('plume',mv(PL,ox+hx,oy+hy+U)); lay('mantle',mv(P['mantle'],ox+1,oy+U)); lay('mask',mv(P['mask'],ox+hx,oy+hy+U))
    im=B.finish(dict(C)); return im,tag
if __name__=='__main__': im,tag=compose(sit=sys.argv[1] if len(sys.argv)>1 else None); im.save('g-bm.png'); look(im,'v1.png').save('soft-bm.png')
