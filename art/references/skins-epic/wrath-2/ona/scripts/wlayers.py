# wlayers.py: hints and masks of her layers. gown: the whole side of her gown without the near arm, the brocade panel narrow on the very front edge; arm: the near arm slimmer with a small hand
from PIL import Image
from mend_lib import poly,load,save
from hint2 import lum
from grid import grid
K=(0,1,6,255); CL=(0,0,0,0); N4=((1,0),(-1,0),(0,1),(0,-1)); H=lambda h:tuple(int(h[i:i+2],16) for i in (0,2,4))+(255,)
SRC='fin-W0.png'
def at(T,y):
    for (a,p),(b,q) in zip(T,T[1:]):
        if y<=b: return p+(q-p)*max(0,y-a)/(b-a)
    return T[-1][1]
BACK=[(49,54),(54,54.4),(58,56.6),(62,59),(65,59.4),(68,57.6),(71,55.4),(75,53.4),(80,52),(86,50.8),(92,50),(100,48.6),(110,47.4),(116,49),(121,51)]
FRONT=[(69,77),(75,78),(85,78.6),(95,79),(105,79.6),(115,80.6),(121,81)]           # the last pixel of the gown in front
PANEL=[(69,75),(74,74),(82,73.2),(92,73),(98,73.2)]                                  # the panel's near border
EDGE0=[(70,68),(84,66.5),(88,65.6),(93,64.6),(99,63.6),(105,62.6),(111,61.6),(114,60.6),(117,59.6),(121,59.4)]   # the silver edge as it was
EDGE=[(69,73.4),(76,72),(84,70.6),(92,68.8),(100,67),(108,65.2),(114,64),(121,63)]                               # and further forward: room for the folds
ARMZONE=poly([(52,49.6),(64,49.6),(64.6,62),(66,68),(68.4,74),(68.4,86.4),(57,86.4),(52,83)])
def gown():
    im=load(SRC); p=im.load(); s=load(SRC).load()
    for x,y in ARMZONE:                           # bodice and the dark inside of the cloak behind her back
        b=at(BACK,y)
        if x+.5<b-1: p[x,y]=(18,13,34,255) if (x*2+y)%9 else (30,22,54,255)
        elif x+.5<b: p[x,y]=K
        elif y<64: t=(x-b)/(67-b); p[x,y]=(23,22,43,255) if t<.18 else (44,43,75,255) if t<.55 else (32,31,59,255)
    for y in range(66,121):
        b=at(BACK,y); e0,e=at(EDGE0,y),at(EDGE,y); f=at(FRONT,y); pn=at(PANEL,y) if y<=98 else None
        belt=66+max(0,(75-72))*0
        for x in range(46,84):
            c=x+.5
            if y<72 and x>=64: continue           # belt and bodice stay
            if c<b: continue
            if c>f+1: 
                if y<=120: p[x,y]=CL
                continue
            if c>f: p[x,y]=K; continue
            if c<e:                               # near side: the folds drawn a little wider, together at the waist
                u=(c-b)/(e-b); yy=max(y,87); b0=at(BACK,yy); q=s[int(b0+u*(at(EDGE0,yy)-b0)),yy if y>=87 else 88+(y%2)]; p[x,y]=q if q[3] and not (q[0]>q[2]+30 and y<98) else (59,60,94,255)
                if y<87 and lum(p[x,y])>125: p[x,y]=(59,60,94,255)
                if c+1>=e: p[x,y]=H('c9ccd6' if y>84 else 'a9abb8')
            elif c<e+1: p[x,y]=K
            else:                                 # inner pleats
                w=(c-e)/(f-e); k=int((c-64)/1.7+y*.02)%4; p[x,y]=[(14,14,33,255),(32,31,59,255),(59,60,94,255),(23,22,43,255)][k]
    tip=(78.4,106)
    for y in range(69,107):                       # the panel on the front edge
        n=at(PANEL,y) if y<=98 else at([(98,73.2),(106,77.6)],y); f=at(FRONT,y) if y<=101 else at([(101,79.4),(106,78.6)],y)
        if y<71 and n<75: n=75
        for x in range(70,82):
            c=x+.5
            if not n<=c<=f: continue
            if c<n+1: p[x,y]=H('d9dbe4')
            elif c>f-1: p[x,y]=H('b4b7c4')
            else:
                i=round(c-n); g=(i==3); p[x,y]=H('e0a93f') if g and y%9<7 or y>96 and (i+y)%3==0 else H('b4b7c4') if (i+y)%2 else H('3a3b5e')
        if y>=98 and p[int(n)-1,y][3]: p[int(n)-1,y]=K
    for x in range(58,65):                        # the belt's thin silver edge runs on to the back
        y=round(62.4+(x-58)*.28)
        if x+.5>at(BACK,y): p[x,y]=H('9a9cae'); p[x,y+1]=K
    for y in range(64,68):
        for x in range(int(at(BACK,y))+1,64): p[x,y]=(23,22,43,255) if y<66 else (44,43,75,255)
    M={v for v in ARMZONE if v[0]+.5>at(BACK,v[1])-2.4}|poly([(61,60),(66.6,60),(66.6,70),(61,70)])|poly([(64,70),(72,70.6),(76,72),(82,70),(84,121),(52,121),(53,100),(57,86)])
    M={v for v in M if not (v[0]>=64 and lum(s[v])>150 and v[1]<60) and v[1]<=120}
    return im,M
def arm():
    b,_=gown(); im=b.copy(); p=im.load(); s=load(SRC).load()
    for y in range(50,82):                        # the sleeve two pixels slimmer, the hand smaller
        L=52.6+max(0,(62-y))*.16; R=62.4 if y<62 else 62.4+(y-62)*.16
        for x in range(50,68):
            u=(x+.5-L)/(R-L)
            if 0<=u<1:
                sx=int(52.6+u*(64.4-52.6 if y<66 else 65.6-52.6)); c=s[sx,y]
                if c[3] and not (c[0]>c[2]+14): p[x,y]=c
    HAND=["..kkk..","..9a5k.","kaaaak.","kaaaa9k","k9aaa5k",".k9a95k",".k9a9k.",".k5a9k.","..k9k..","...k..."]          # a small relaxed hand, fingers together, as a hint only
    C={'k':H('3b1d12'),'a':H('eab087'),'9':H('cb8e71'),'5':H('9a5f46')}
    for x,y in {(x,y) for x in range(57,68) for y in range(75,86)}:                       # nothing of the old hand
        if p[x,y][3] and p[x,y][0]>p[x,y][2]+14: p[x,y]=b.load()[x,y]
    for j,r in enumerate(HAND):
        for i,c in enumerate(r):
            if c!='.': p[58+i,74+j]=C[c]
    return im,{v for v in ARMZONE if v[0]<66.6}
if __name__=='__main__':
    T=[]
    for n,f in (('w-gown',gown),('w-arm',arm)):
        im,M=f(); save(im,M,n); t=im.copy(); u=t.load()
        for v in M:
            if (v[0]+v[1])%3==0: u[v]=(255,0,200,255)
        t.save(f'mk-{n}.png'); T+=[f'epic-wrath-{n}.png',f'mk-{n}.png']
    print(grid(T,(40,44,86,124),12,'v1.png',4))
