# sw2.py: the second pattern of the System's woman from the side: his own plates on a slim body, his wing and cloak, a visor of the same make over a fine chin, long black locks down her back
from fin import *
import smparts,smlegs
from sysdye import *
from nw1 import warp
P=smparts.parts(); W=smlegs.bird('birdwlegs','legsw')
def dark(c,up): return K if lum(c)<14 else dye(c,up)
LEGW=[{v:dark(c,1.12) for v,c in l.items()} for l in W]
MAN=[(38,57,79),(50,57,79),(56,57,77),(64,58,77),(70,58,78)]; HER=[(38,61,76.6),(44,61,78.6),(48,60.8,80),(52,61,79.4),(55,62,77),(59,63.4,75),(63,63.6,75),(66,62.6,76),(70,60.4,77.4)]
MANH=[(69,56,72),(88,55,70)]; HERH=[(69,59.6,73),(78,57.4,72.6),(87,58,70)]
HA=['04080b','08131a','0d2129','14353c','1f5559','2e7f80','49a8a4']
def lock(P0,w0,w1,n=60,light=.55,ph=0):
    """one lock: dark towards its lower edge, one line of light along its back, a fine point"""
    cr=lambda a,b,c,d,t:.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t**3); Q=[P0[0]]+P0+[P0[-1]]; pts=[]
    for i in range(len(P0)-1):
        for j in range(n): t=j/n; pts.append((cr(Q[i][0],Q[i+1][0],Q[i+2][0],Q[i+3][0],t),cr(Q[i][1],Q[i+1][1],Q[i+2][1],Q[i+3][1],t),(i+t)/(len(P0)-1)))
    V={}
    for i,(x,y,t) in enumerate(pts):
        a,b=pts[max(0,i-3)],pts[min(len(pts)-1,i+3)]; dx,dy=b[0]-a[0],b[1]-a[1]; L=math.hypot(dx,dy) or 1; nx,ny=-dy/L,dx/L; w=(w0*min(1,.7+1.4*t)*(1-t**2.4)+w1)/2
        for k in range(-12,13):
            u=k/12; ridge=math.exp(-((u-.35)/.28)**2); s=.16+light*ridge*(.35+.65*math.exp(-((t-.42-ph)/.26)**2))+.10*(1-abs(u)); V.setdefault((math.floor(x+nx*u*w),math.floor(y+ny*u*w)),[]).append(s)
    return {v:H(HA[max(0,min(6,round(sum(q)/len(q)*6)))]) for v,q in V.items()}
LOCKS=[([(72.6,18.6),(67,17.6),(61.4,20.4),(56.6,27),(50.6,34),(44.6,38),(38.6,36.6)],4.8,.8,.0),([(71,20.4),(65.6,21),(60.8,26),(57,35),(52,43),(46.4,48),(41.4,47.4)],5.2,.8,.03),([(70.4,22),(65,24.6),(61,32),(58,42),(53.6,51),(48,57),(43,57.4)],5.8,.8,.05),([(70,26),(65.6,29.6),(62,38),(59.6,48),(56,58),(51,65),(46,66.4)],5.8,.8,.08),([(70,30),(66.6,34.6),(63.4,43),(61.4,53),(59,62),(55,71)],5.0,.9,.1)]
def hair():
    H_={}
    for P0,a,b,ph in LOCKS:
        L=lock(P0,a,b,ph=ph)
        for x,y in L:
            for i,j in N4:
                v=(x+i,y+j)
                if v not in L and v not in H_: H_[v]=H('010406')
        for x,y in L:
            for i,j in N4:
                v=(x+i,y+j)
                if v not in L and v in H_ and lum(H_[v])>9: H_[v]=H('04080b')
        H_.update(L)
    return H_
C_={**{k:v for k,v in dict(K='000106',a='04080b',b='08131a',c='0d2129',d='14353c',e='1f5559',l='e8b592',m='dda587',n='bc8770',o='8a5744',q='a34f49',R='c4746a',x='2e6f70',y='40c0b7',z='77f8df',w='ecfffe',r='10191e').items()},'1':'1a2329','2':'2f3942','3':'4a5660','4':'5d6f78','5':'7f8a92','6':'a7b4ba'}
R={15:(65,"KKKKKKK"),16:(63,"KbccccbbaKK"),17:(62,"KbcdcccbbbaayK"),18:(61,"KbcdccbbcbKK34zK"[:16]),19:(61,"KbdcbccbcbK3445zK"),20:(60,"KbcdcbcdcbbK3445wK"),21:(60,"KcdcbcdcbbK33445wK"),22:(60,"KcdbcddcbbK3344xzK"),23:(60,"KdcbcdcbbaK3334xzK"),24:(60,"KdbcddcbcaK3334xyK"),25:(60,"KcbcdcbbcaK3345565K"),26:(60,"KbcddcbcbaK334KKzK4K"),27:(60,"KbcdcbbcbaK23KyzwK4K"),28:(60,"KbdcbbcbbaK2334KKK34K"),29:(60,"KcdcbbcbaaK23344r2234K"),30:(60,"KcdbbcbbaaK23345rl223K"),31:(60,"KdcbbcbaaaK23345rllmnK"),32:(60,"KdbbcbbaaaK23345rlllK"),33:(60,"KcbbcbaaaaK2335rllqRK"),34:(60,"KcbcbaaaaaK235rmllqRK"),35:(60,"KbbcbaaaaaKr25rmlllK"),36:(60,"KbcbaaaaaaKrrrmmlllK"),37:(61,"KbbaaaaaaKKrrnmmmK"),38:(62,"KKaaaaaaKrrrrKKKK")}
def head(dx=-1,dy=0):
    out={}
    for y,(x0,r) in R.items():
        i0=next((i for i,c in enumerate(r) if c in '12345rx' and i>5),len(r))
        if y<18: i0=len(r)-(2 if y==17 else 0)
        for i,c in enumerate(r):
            if i>=i0: out[x0+i+dx,y+dy]=H(C_[c])
    return out
def scale(S,a,b,sx,sy):
    im=Image.new('RGBA',(128,128),CL); q=im.load()
    for v,c in S.items(): q[v]=c
    t=Image.new('RGBA',(128,128),CL); put(t.load(),im,a,b,sx,sy,soft=False); q=t.load(); return {(x,y):q[x,y] for y in range(128) for x in range(128) if q[x,y][3]}
def her_parts():
    Q={}; Q['wing']=P['wing']; Q['cape']=P['cape']; Q['trunk']=warp(P['trunk'],MAN,HER,38,70); Q['collar']=move(warp(P['collar'],[(38,69,79),(45,69,79)],[(38,69,76.4),(45,69,78.4)],38,45),0,0)
    Q['hip']=warp(P['hip'],MANH,HERH,69,88); Q['farhip']=move(P['farhip'],-1,0); Q['arm']=scale(P['arm'],(58,43),(60.4,43),.80,.95); Q['shoulder']=scale(P['shoulder'],(62,43),(62.6,43.4),.82,.86); Q['hair']=hair(); Q['head']=head(); return Q
FALL={}
NECK={v:H('101e25') for v in poly([(63,34),(72,35),(76,38.6),(76,42),(68,43),(62,41)])}
for v in seg([(64,40),(69,42),(75,41)]): NECK[v]=H('2ea9a5')
def lined_(S,C):
    out=dict(S)
    for x,y in S:
        for a,b in N4:
            if (x+a,y+b) not in S and (x+a,y+b) in C and lum(S[x,y])>20: out[x+a,y+b]=H('05080b')
    return out
def pattern():
    Q=her_parts(); C={}; lay=C.update; ox,oy=2,-1
    lay({v:c for v,c in Q['cape'].items() if not (v[1]>=104 and 32<=v[0]<44 or v[1]>=113)}); lay({v:(K if lum(c)<9 else (int(c[0]*.62),int(c[1]*.62+3),int(c[2]*.62+4),255)) for v,c in move(LEGW[4],ox+1,oy).items()}); lay(Q['farhip']); lay(move(LEGW[0],ox,oy)); lay(Q['wing']); lay(Q['trunk']); lay(Q['collar']); lay(Q['hip']); lay(NECK); lay(Q['hair']); lay(lined_(Q['arm'],C)); lay(lined_(Q['shoulder'],C)); lay({v:c for v,c in Q['hair'].items() if v[1]<37 and v[0]>=57}); lay(Q['head'])
    return finish(C,{v for v in Q['wing']}|set(Q['hair']))
if __name__=='__main__':
    im=pattern(); im.save('sw-p2.png'); print(im.getbbox())
    from grid import grid
    print(grid([im],(14,8,98,126),'b.png',9))
