# glass_m.py: Żywy Witraż, him, seated from the whole parts of his new walk (../reszta-bw/glasswalk.py). Like the bird's, his mask stands high, so everything above the hip sits U pixels deeper
from sitlib import *
B=module(S+'reszta-bw/glasswalk.py','glasswalk'); wd=os.getcwd(); os.chdir(S+'reszta-bw')
A=B.A; P=B.P; poly=B.poly; ox,oy=B.OFF; mv=B.move; BLADE={n:B.blade(n,2) for n in B.ORDER}; LEG=B.near_leg(1); hx,hy=B.glasslayers.HEAD_AT; os.chdir(wd)
U=1; US=3; ROOT=(50,51); AT=(49.5,51+U); FX,FY=.84,.81; SPREAD=.10
def coat():
    """the near side of the coat falls back from the belt and lies open over the thigh"""
    C0=mv(P['coat'],ox,oy); out={}
    for y in range(70,104):
        t=(y-70)/33; ys=round(71+t*41); row=[x for x,yy in C0 if yy==ys]
        if not row: continue
        a,b=min(row),max(row); e=68.6-.4*t-8.6*t**1.3; s=54.4-5.6*t-1.5*t**2          # front and back edge on the horse
        for x in range(math.floor(s),math.ceil(e)+1):
            u=(x+.5-s)/(e-s)
            if 0<=u<1:
                c=C0.get((int(a+u*(b-a+1)),ys))
                if c: out[x,y]=c
    return out
def strip():
    """the narrow strip of the front lies along the thigh's upper line down to the knee"""
    S0=mv(P['strip'],ox,oy); X=[x for x,_ in S0]; Y=[y for _,y in S0]; x0,x1,y0,y1=min(X),max(X),min(Y),max(Y); out={}
    for x in range(67,86):
        t=(x-67)/18; top=71.4+1.0*t+3.4*t**2.2; ys=round(y0+t*(y1-y0))
        for j in range(4):
            c=S0.get((round(x1-j*(x1-x0)/3.0),ys))
            if c: out[x,round(top)+j]=c
    return out
def compose(up=13,fore=86,sit=None):
    C={}; tag={}
    def lay(n,S_):
        for v,c in S_.items():
            if 0<=v[0]<128 and 0<=v[1]<128: C[v]=c; tag[v]=n
    lay('lining',scaled(mv(P['lining'],ox,oy),FX,ROOT,AT,sy=FY))
    for n in B.ORDER:
        Q=scaled(BLADE[n],FX,ROOT,AT,sy=FY,like=lambda c:1.3 if lum(c)>165 else 1.1 if lum(c)<10 else 1); lay(n,{(x-round(max(0,y-AT[1])*SPREAD),y):c for (x,y),c in Q.items()})
    lay('leg',thigh(poly([(56,75),(66,72),(77,72.6),(84,76),(87,80),(87,88),(82,90),(62,90.6),(53,89.6),(53,81)]),('d42a3f','b01c34','8a1530','5c0f2a','36091f')))
    lay('shin',{(x+14,y-11):c for (x,y),c in LEG.items() if y>=96})
    fist={}
    if sit:
        q=Image.open(sit).convert('RGBA').load(); m=Image.open('epic-sit-gm2-mask.png').load()
        for y in range(128):
            for x in range(128):
                if not m[x,y]: continue
                c=q[x,y][:3]+(255,)
                if not(x>=77 and y<71+US):
                    if q[x,y][3]>=128: C[x,y]=c; tag[x,y]='leg'
                    elif tag.get((x,y)) in ('leg','shin'): C.pop((x,y)); tag.pop((x,y))
                elif q[x,y][3]>=128: fist[x,y+U-US]=c
    if not sit: lay('strip',strip())
    lay('coat',{v:c for v,c in coat().items() if not (sit and tag.get(v)=='leg' and False)})
    lay('torso',mv(P['torso'],ox,oy+U)); lay('torso',mv(P['breast'],ox,oy+U)); lay('torso',mv(P['fpaul'],ox,oy+U)); lay('neck',mv(P['neck'],ox+hx,oy+U)); lay('neck',mv(P['collar'],ox,oy+U))
    arm=raised(A,(B.SH[0]+1,B.SH[1]+U),up,fore)
    if fist: arm={v:c for v,c in arm.items() if v[0]<78}
    lay('arm',arm); lay('arm',fist); lay('paul',mv(P['paul'],ox+1,oy+U)); lay('crown',mv(P['crown'],ox+hx,oy+hy+U)); lay('head',mv(P['head'],ox+hx,oy+hy+U))
    im=B.finish(dict(C),{v for v,t in tag.items() if t=='crown'}|{v for v,t in tag.items() if t=='paul' and lum(C[v])<44},'0a0306'); return im,tag
if __name__=='__main__': im,tag=compose(sit=sys.argv[1] if len(sys.argv)>1 else None); im.save('g-gm.png'); look(im,'v1.png').save('soft-gm.png')
