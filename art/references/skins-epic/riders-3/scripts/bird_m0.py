# bird_m.py: Ptak z Wyraju, him, seated from the layers of his new walk (../reszta-bw/birdwalk.py)
from sitlib import *
B=module(S+'reszta-bw/birdwalk.py','birdwalk'); wd=os.getcwd(); os.chdir(S+'reszta-bw')
A=B.arm_part(); P=B.P; poly=B.poly; ox,oy=B.OFF; mv=B.move
FEATH={n:B.feather(n,2) for n in B.ORDER}; PL=B.plume(5); LEG=B.near_leg(1); hx,hy=B.birdlayers.HEAD_AT; os.chdir(wd)
FAN=.85; ROOT=(49,51); AT=(49,52)
def compose(up=13,fore=86):
    C={}; tag={}
    def lay(n,S_):
        for v,c in S_.items():
            if 0<=v[0]<128 and 0<=v[1]<128: C[v]=c; tag[v]=n
    bright=lambda c:1.35 if lum(c)>150 or c[2]>c[1]+30 else 1.1 if lum(c)<10 else 1
    lay('cloth',scaled(mv(B.CLOTHS,ox,oy-2),FAN,ROOT,AT))
    for n in B.ORDER: lay(n,scaled(FEATH[n],FAN,ROOT,AT,like=bright))
    lay('leg',thigh(poly([(56,75),(66,72),(77,72.6),(84,76),(87,80),(87,88),(82,90),(62,90.6),(53,89.6),(53,81)]),('2f4c45','282f30','1f2225','16181b','0b0d0f')))
    lay('shin',{(x+14,y-11):c for (x,y),c in LEG.items() if y>=88 and not (y<100 and x<67)})
    lay('hip',{(x-1+round(max(0,(y-74))*-.12),y-round(max(0,(y-74))*.16)):c for (x,y),c in mv(P['hip'],ox,oy).items()})
    lay('torso',mv(P['torso'],ox,oy)); lay('torso',mv(P['farm'],ox,oy)); lay('neck',mv(P['neck'],ox,oy)); lay('neck',mv(P['collar'],ox,oy))
    lay('arm',raised(A,(B.SH[0]+1,B.SH[1]),up,fore)); lay('plume',mv(PL,ox+hx,oy+hy)); lay('mantle',mv(P['mantle'],ox+1,oy)); lay('mask',mv(P['mask'],ox+hx,oy+hy))
    im=B.finish(dict(C)); return im,tag
if __name__=='__main__': im,tag=compose(); im.save('g-bm.png'); look(im,'v1.png').save('soft-bm.png')
