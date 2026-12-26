# mount_w.py: Duch Gór, her, seated from the parts of her new walk (../reszta-bw/mwwalk.py); thigh, knee and glove as PixelLab drew them for him, a little slimmer; the water comes later, from his finished rider
from sitlib import *
B=module(S+'reszta-bw/mwwalk.py','mwwalk'); wd=os.getcwd(); os.chdir(S+'reszta-bw')
A=B.ARM; P=B.P; mv=B.move; HAIR=B.hair(0); LEG=B.near_leg(1); BR=B.braid(1); os.chdir(wd); poly=B.mwlayers.poly if hasattr(B.mwlayers,'poly') else module(S+'reszta-gm/lib.py','gmlib').poly
OY=B.OY; U=2; GX=0; HX,HY=.86,.92; HR=(60,24); LEG_SY=.90; FIST=.86
def borrowed():
    """his thigh, knee and steel fist (dm-sit.png), slimmer about the thigh's upper line, the fist about its wrist"""
    q=Image.open(S+'ride6/dm-sit.png').convert('RGBA').load(); m=Image.open(S+'ride6/epic-sit-dm2-mask.png').load(); T={}; F_={}
    for y in range(128):
        for x in range(128):
            if m[x,y] and q[x,y][3]>=128: (F_ if x>=77 and y<73 else T)[x,y]=q[x,y][:3]+(255,)
    return scaled(T,1.0,(0,76),(0,76.6),sy=LEG_SY,need=.45),scaled(F_,FIST,(79,66),(76.6,64.8),need=.45)
def compose(up=12,fore=84):
    C={}; tag={}
    def lay(n,S_):
        for v,c in S_.items():
            if 0<=v[0]<128 and 0<=v[1]<128: C[v]=c; tag[v]=n
    dy=OY+U; T,F_=borrowed(); lay('shin',{(x+14,y-11):c for (x,y),c in LEG.items() if y>=95 and not (x+14>88 and y-11<88)}); lay('leg',T)
    lay('shin',{(x+14,y-11):c for (x,y),c in LEG.items() if y>=97 and not (x+14>88 and y-11<88)})
    lay('peak',mv(P['peak'],GX,dy)); lay('hair',scaled(HAIR,HX,HR,(HR[0]+GX,HR[1]+dy),sy=HY)); lay('shelf',mv(P['shelf'],GX,dy)); lay('shelf',mv(P['icicles'],GX,dy)); lay('firs',mv(P['firs'],GX,dy))
    lay('trunk',{v:c for v,c in mv(P['trunk'],GX,dy).items() if v[1]<78})
    lay('hip',{(x+GX-1+round(max(0,(y-65))*-.10),y+dy+1-round(max(0,(y-65))*.12)):c for (x,y),c in P['hip'].items()})
    arm=raised(A,(B.SH[0]+GX+1,B.SH[1]+U),up,fore); lay('arm',arm)
    lay('head',mv(P['head'],GX,dy)); lay('boulder',mv(P['rock'],GX,dy)); lay('braid',mv(BR,GX,dy))
    lay('arm',{v:c for v,c in arm.items() if v[0]<76 and v[1]>=57 and v[0]>=56}); lay('arm',F_)                  # the bent forearm passes before the end of the braid
    im=draw(C); p=im.load(); soft=('peak','hair','shelf','firs','head','braid')
    for v in [v for v in C if tag[v] not in soft and lum(C[v])>26]:
        for a,b in N4:
            u=(v[0]+a,v[1]+b)
            if 0<=u[0]<128 and 0<=u[1]<128 and not p[u][3]: p[u]=H('05080c')
    return im,tag
if __name__=='__main__': im,tag=compose(); im.save('g-dw.png'); look(im,'v1.png').save('soft-dw.png')
