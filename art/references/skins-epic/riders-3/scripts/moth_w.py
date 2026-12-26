# moth_w.py: Zmierzchnica, her, seated from the parts of her new walk (../reszta-gm/walk_mf.py, warstwy/zmierzchnica-ona); wing, thigh, knee and glove as with him (moth_m.py), the wing in her brighter gold
from sitlib import *
B=module(S+'reszta-gm/walk_mf.py','walk_mf'); wd=os.getcwd(); os.chdir(S+'reszta-gm'); L=B.layers(); LEG=B.legs(1)['near']; os.chdir(wd)
A=L['arm']; ox,oy=B.OX,B.OY; poly=B.poly; D=S+'reszta-gm/warstwy/zmierzchnica-ona/part-'
mv=lambda S_,dx,dy:{(x+dx,y+dy):c for (x,y),c in S_.items()}
def part(n):
    p=Image.open(D+n+'.png').convert('RGBA'); q=p.load(); return {(x,y):q[x,y][:3]+(255,) for y in range(128) for x in range(128) if q[x,y][3]>=128}
P={n:part(n) for n in ('antennae','far-fur','far-hip-plate','hair','head','lower-wing','near-fur','near-hip-plate','ring-and-skull','trunk','upper-wing','upper-wing-without-ring')}
U=3; US=3; ROOT=(53,50); AT=(52,50+U); FX,FY=.87,.815; LEAN=.02
gold=lambda c:c[0]>c[2]+50 and c[0]>c[1]
def raised2(A,sh,up,fore):
    pt=lambda p,g,l:(p[0]+l*math.sin(math.radians(g)),p[1]+l*math.cos(math.radians(g))); E=pt(sh,up,A.up); T=B.sprite.turn; r=lambda p:(round(p[0]*2)/2,round(p[1]*2)/2)
    return {**T(A.f,A.E,fore-A.b0,r(E)),**T(A.u,A.S,up-A.a0,r(sh))}
def wing(S_,dx=0,dy=0,fx=FX,fy=FY,like=None):
    Q=scaled(mv(S_,ox+(53-52),oy),fx,ROOT,(AT[0]+dx,AT[1]+dy),sy=fy,like=like or (lambda c:1.55 if gold(c) and lum(c)>70 else 1.0)); return {(x-round(max(0,y-AT[1])*LEAN),y):c for (x,y),c in Q.items()}
def compose(up=12,fore=86,sit=None,mask='epic-sit-mm2-mask.png'):
    """sit: his leg and glove by PixelLab (mm-sit.png), hers are the same armour"""
    C={}; tag={}
    def lay(n,S_):
        for v,c in S_.items():
            if 0<=v[0]<128 and 0<=v[1]<128: C[v]=c; tag[v]=n
    lay('lower',wing(P['lower-wing'],1.4,-1.5,fx=.9,fy=.83)); lay('upper',wing(P['upper-wing']))
    lay('leg',thigh(poly([(56,75),(66,72.6),(77,73),(83.6,76),(87.2,80),(87.2,87),(82,89.4),(62,90),(54,89),(54,81)]),('8f84cf','5b4d9c','3d335e','251d44','15102b')))
    lay('shin',{(x+14,y-11):c for (x,y),c in LEG.items() if y>=90 and (y-11>=89 or x+14>=83)})
    fist={}
    if sit:
        q=Image.open(sit).convert('RGBA').load(); m=Image.open(mask).load()
        for y in range(128):
            for x in range(128):
                if not m[x,y]: continue
                c=q[x,y][:3]+(255,)
                if not(x>=77 and y<71+US):
                    if q[x,y][3]>=128: C[x,y]=c; tag[x,y]='leg'
                    elif tag.get((x,y)) in ('leg','shin'): C.pop((x,y)); tag.pop((x,y))
                elif q[x,y][3]>=128: fist[x,y+U-US]=c
    T=mv(P['trunk'],ox,oy); lay('torso',{(x,y+U):c for (x,y),c in T.items() if y<71})
    lay('hip',{(x-1+round(max(0,(y-74))*-.14),y+1-round(max(0,(y-74))*.2)):c for (x,y),c in mv(P['near-hip-plate'],ox,oy).items()})
    arm=raised2(A,(A.S[0]+ox+1,A.S[1]+oy+U),up,fore); W_=[y for x,y in arm if x==75]
    lay('hair',mv({v:c for v,c in P['hair'].items() if not (v[0]<36 and v[1]<12)},ox,oy+U))
    if fist: arm={v:c for v,c in arm.items() if v[0]<78}
    lay('arm',arm); lay('arm',{(x+GL[0],y+GL[1]):c for (x,y),c in fist.items()}); lay('ff',mv(P['far-fur'],ox,oy+U)); lay('head',mv(P['head'],ox,oy+U)); lay('fur',mv(P['near-fur'],ox+1,oy+U)); lay('ant',mv(P['antennae'],ox,oy+U))
    im=draw(C); p=im.load()
    for v in [(x,y) for (x,y) in C if tag[x,y] not in ('ant','hair') and lum(C[x,y])>26]:
        for a,b in N4:
            u=(v[0]+a,v[1]+b)
            if 0<=u[0]<128 and 0<=u[1]<128 and not p[u][3]: p[u]=H('3a2412') if tag[v] in ('fur','ff') else K
    return im,tag
GL=(0,0)
if __name__=='__main__': im,tag=compose(sit=sys.argv[1] if len(sys.argv)>1 else None); im.save('g-mw.png'); look(im,'v1.png').save('soft-mw.png')
