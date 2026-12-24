# small repairs by hand, in the finished picture's own pixels: {name: {(x, y): 'rrggbb' or None for clear}}
E={
 # the golden rim of the shoulder ran up into the beak like a pipe
 'lucznik-A':{(37,34):'010706',(38,34):'04132a',(39,34):'04132a',(36,35):'010706',(37,35):'04132a',(38,35):'0d183a',(39,35):'04132a',(36,36):'010706',(37,36):'04132a',(38,36):'0d183a',(35,37):'040b07',(36,37):'0d0200',(37,37):'010706'},
 # a white blot between the legs is a thin bowstring again
 'lucznik-B':{(42,88):'dcc79b',(42,89):'dcc79b',(42,90):'dcc79b',(43,91):'f4ead0',(43,92):'f4ead0',(44,92):'010106',(42,93):'010106',(43,93):'010618',(44,93):'f4ead0',(43,94):'010106',(44,94):'f4ead0',(43,95):'010106',(44,95):'dcc79b',(43,96):'010106',(44,96):'010106',(45,96):'dcc79b',(44,97):None},
}
def apply(name,im):
    p=im.load()
    for (x,y),c in E.get(name,{}).items(): p[x,y]=(0,0,0,0) if c is None else (int(c[:2],16),int(c[2:4],16),int(c[4:],16),255)
    return im
_edits=apply
def lum(c): return .3*c[0]+.59*c[1]+.11*c[2]
def steel(t):  # the ramp of clean iron: 0 dark, 1 bright
    a,b,c=(38,44,60),(104,114,138),(196,208,226)
    u,v,k=(a,b,t*2) if t<.5 else (b,c,t*2-1)
    return tuple(round(u[i]+(v[i]-u[i])*k) for i in range(3))+(255,)
def apply(name,im):
    im=_edits(name,im); p=im.load()
    if name=='kleryk-A':
        # the staff is one unbroken rod: its core is found row by row along the line from the hook to the ground
        prev=None
        for y in range(36,108):
            if 51<=y<=60: prev=None; continue  # the hand
            ex=81-(y-36)*14/71; xs=[x for x in range(round(ex)-3,round(ex)+4) if p[x,y][3]]
            if len(xs)<2: continue
            x=max(xs,key=lambda x:lum(p[x,y])); t=.62-.34*(y-36)/71+(.14 if y%9 in (2,3) else 0)
            p[x,y]=steel(t)
            if prev is not None and prev!=x and abs(prev-x)==1: p[x,y-1]=steel(t-.12)  # a step has no gap
            prev=x
        for x,y,t in ((88,25,.45),(87,26,.45),(86,27,.42),(86,28,.42),(86,29,.42),(87,30,.45)): p[x,y]=steel(t)
        for y in range(31,39): p[87,y]=steel(.55 if y%2 else .22)
    if name=='kleryk-B':
        # its iron was almost black: the neutral greys go onto the same steel ramp
        for y in range(128):
            for x in range(96):
                c=p[x,y]
                if c[3] and max(c[:3])-min(c[:3])<22 and 26<lum(c)<125: p[x,y]=steel(min(.8,(lum(c)-20)/110))
        for y in range(30,39):
            if p[11,y][3]: p[11,y]=steel(.55 if y%2 else .22)
    return im
_storm=apply
CHITIN=[(5,1,21),(16,10,34),(27,18,57),(33,22,71),(45,32,90),(62,44,105),(73,53,126),(90,69,143),(94,89,167),(113,106,191),(124,135,203),(128,152,208),(137,169,216)]
def chitin(im,spread=1.0):
    """The near-black body onto the indigo ramp of the accepted drawing of the same being: neutral greys only, so wings, fur and blades stay."""
    p=im.load(); W,H=im.size
    for y in range(H):
        for x in range(W):
            c=p[x,y]
            if y<32 or x<17 or x>80 or (y>76 and x<29 and y<84): continue  # the antennae and the blades keep their bone
            if c[3] and max(c[:3])-min(c[:3])<=14 and 13<lum(c)<100:
                k=(lum(c)-13)/62*spread; p[x,y]=(*CHITIN[min(len(CHITIN)-1,1+int(max(0,k)*(len(CHITIN)-2)))],255)
    return im
def apply(name,im):
    im=_storm(name,im)
    if name=='cien-B': im=chitin(im)
    return im
_moth=apply
LAST={'cien-B':{(41,32):'5a4028',(41,33):'5a4028',(46,33):'0a0605',(49,34):'4a3222',(60,48):'9a8460'}}
def apply(name,im):
    im=_moth(name,im); p=im.load()
    for (x,y),c in LAST.get(name,{}).items(): p[x,y]=(int(c[:2],16),int(c[2:4],16),int(c[4:],16),255)
    return im
