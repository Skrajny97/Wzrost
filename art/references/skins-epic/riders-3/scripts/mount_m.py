# mount_m.py: Duch Gór, him, seated from the parts of his new walk (../reszta-gm/walk_dm.py, warstwy/duch-gor-on); the drawing lies at (-10, 0). The waterfall runs over the croup and breaks into foam on the horse's flank
from sitlib import *
B=module(S+'reszta-gm/walk_dm.py','walk_dm'); wd=os.getcwd(); os.chdir(S+'reszta-gm'); L=B.layers(); LEG=B.legs(1)['near']; os.chdir(wd)
A=L['arm']; ox,oy=B.OX,B.OY; poly=B.poly; D=S+'reszta-gm/warstwy/duch-gor-on/part-'
mv=lambda S_,dx,dy:{(x+dx,y+dy):c for (x,y),c in S_.items()}
def part(n):
    p=Image.open(D+n+'.png').convert('RGBA'); q=p.load(); return {(x,y):q[x,y][:3]+(255,) for y in range(128) for x in range(128) if q[x,y][3]>=128}
P={n:part(n) for n in ('beard','boulder','fall-deep','fall-front','firs','foam','front-plate','hair','head','hip-plate','ledge-without-boulder','trunk')}
U=0; US=0; GX=1; ROOT=(46,50); AT=(47,50+U); FX,FY=.80,.845; LEAN=.03
def raised2(A,sh,up,fore):
    pt=lambda p,g,l:(p[0]+l*math.sin(math.radians(g)),p[1]+l*math.cos(math.radians(g))); E=pt(sh,up,A.up); T=B.sprite.turn; r=lambda p:(round(p[0]*2)/2,round(p[1]*2)/2)
    return {**T(A.f,A.E,fore-A.b0,r(E)),**T(A.u,A.S,up-A.a0,r(sh))}
def water(S_,dx=0,fx=FX,like=None):
    Q=scaled(mv(S_,ox,oy),fx,ROOT,(AT[0]+dx,AT[1]),sy=FY,like=like or (lambda c:1.25 if lum(c)>205 else 1.0)); return {(x-round(max(0,y-AT[1])*LEAN),y):c for (x,y),c in Q.items()}
def rounded(S_):
    """on the road the foam stands on a straight line; on the flank it ends in round heads"""
    x0,x1=min(x for x,_ in S_),max(x for x,_ in S_); y1=max(y for _,y in S_); n=5; w=(x1-x0+1)/n; rim=H('2b5a86'); out={}
    for (x,y),c in S_.items():
        u=(x-x0+.5)/w; i=min(n-1,int(u)); t=(u-i-.5)*2; edge=y1-(1.0,0,.6,0,1.6)[i]-(1-math.sqrt(max(0,1-t*t*.96)))*w*.42
        if y<=edge: out[x,y]=c
    for x in range(x0,x1+1):
        Y=[y for xx,y in out if xx==x]
        if Y: out[x,max(Y)]=rim
    for v in list(out):
        if (v[0]-1,v[1]) not in out and v[1]>y1-7 or (v[0]+1,v[1]) not in out and v[1]>y1-7: out[v]=rim
    return out
def compose(up=12,fore=84,sit=None,mask='epic-sit-dm2-mask.png'):
    C={}; tag={}
    def lay(n,S_):
        for v,c in S_.items():
            if 0<=v[0]<128 and 0<=v[1]<128: C[v]=c; tag[v]=n
    de=water(P['fall-deep'],-1); fr=water(P['fall-front']); fo=rounded(water(P['foam']))
    for y in {y for _,y in fr}:                   # no slit between the two sheets of water
        a=max(x for x,yy in fr if yy==y); r=[x for x,yy in de if yy==y]
        if r:
            for x in range(a,min(r)): de[x,y]=de[min(r)+1,y] if (min(r)+1,y) in de else de[min(r),y]
    for y in range(54,98):                        # behind the narrow waist water, not a hole
        r=[x for x,yy in de if yy==y]
        if r:
            for x in range(max(r)-1,54 if y<72 else 51): de[x,y]=de.get((x,y)) if x<max(r)-1 else H('24507a')
    lay('deep',de); lay('fall',fr); lay('foam',fo)
    lay('leg',thigh(poly([(55,76),(66,75),(77,75.4),(84,77.4),(87.6,80.4),(88,89),(82,91.6),(62,92),(53,91),(52,82)]),('5c6d45','46583a','35452d','273527','1b2519')))
    lay('shin',{(x+14,y-11):c for (x,y),c in LEG.items() if (y>=95 or (y>=88 and x+14>=82)) and not (x+14>88 and y-11<88)})
    fist={}
    if sit:
        q=Image.open(sit).convert('RGBA').load(); m=Image.open(mask).load()
        for y in range(128):
            for x in range(128):
                if not m[x,y]: continue
                c=q[x,y][:3]+(255,)
                if not(x>=77 and y<73+US):
                    if q[x,y][3]>=128: C[x,y]=c; tag[x,y]='leg'
                    elif tag.get((x,y)) in ('leg','shin'): C.pop((x,y)); tag.pop((x,y))
                elif q[x,y][3]>=128: fist[x,y+U-US]=c
    lay('hip',{(x+GX-1+round(max(0,(y-76))*-.12),y+1-round(max(0,(y-76))*.15)):c for (x,y),c in mv(P['hip-plate'],ox,oy).items()})
    lay('torso',{(x+GX,y+U):c for (x,y),c in mv(P['trunk'],ox,oy).items()})
    arm=raised2(A,(A.S[0]+ox+GX+1,A.S[1]+oy+U),up,fore)
    if fist: arm={v:c for v,c in arm.items() if v[0]<78}
    lay('arm',arm); lay('arm',fist)
    for n in ('ledge-without-boulder','firs','head','hair','beard','boulder'): lay(n,mv(P[n],ox+GX,oy+U))
    im=draw(C); p=im.load()
    for v in [(x,y) for (x,y) in C if tag[x,y] not in ('foam','fall','deep') and lum(C[x,y])>26]:
        for a,b in N4:
            u=(v[0]+a,v[1]+b)
            if 0<=u[0]<128 and 0<=u[1]<128 and not p[u][3]: p[u]=K
    return im,tag
if __name__=='__main__': im,tag=compose(sit=sys.argv[1] if len(sys.argv)>1 else None); im.save('g-dm.png'); look(im,'v1.png').save('soft-dm.png')
