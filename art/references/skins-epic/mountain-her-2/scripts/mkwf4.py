# mkwf4.py: two more patterns for the mountain woman, on her drawing (wf-b2) with PixelLab's softer head (wf-h4): the peak of dark slate with little snow, whole, without hair and firs before it; the shoulder plate, a sloping slab like his, a quarter narrower
import json,sys
from lib import *
from mwwater import dic
import mwlayers_1 as ml            # the parts as they were before the new head and mountain
from row import row
P=ml.parts(); L4=dic('wf-l4.png'); BO=dic('mw/part-boulder.png'); H4=dic('wf-h4.png')
LIT,MID,DRK,GUL=H('4a6176'),H('3c4f62'),H('2a3d52'),H('1f2e39')
def peak():
    """tip at (43,4); two faces along a ridge, on each the gullies run down with its edge, broken into pieces; snow only on the tip and in a few gullies"""
    import random
    R=random.Random(4); out={}; left=[];right=[]
    def bands(tones,wide):
        x=0; B=[]
        while x<60: w=R.choice(wide); B.append((x,x+w,R.choice(tones),R.uniform(0,9),R.uniform(5,12))); x+=w
        return B
    LB=bands([MID,MID,LIT,DRK,MID],[1,2,2,3]); RB=bands([DRK,DRK,MID,GUL,DRK],[1,2,2,3])
    for y in range(4,47):
        a=43-(y-4)*.64; b=43+(y-4)*.74; ridge=43.4+1.5*math.sin((y-4)/3.7)*min(1,(y-4)/8)
        for x in range(math.floor(a),math.ceil(b)+1):
            if not a-.3<=x<=b+.3: continue
            side=x+.5>ridge; e=(b-x) if side else (x-a); e+= .8*math.sin(y*.9+x*.2)
            for p,q,c,o,l in (RB if side else LB):
                if p<=e<q: break
            else: c=DRK if side else MID
            part=int((y+o)/l)%3
            if part==2: c=DRK if side else MID
            out[x,y]=c
    for (x,y),c in L4.items():                    # PixelLab's own foot of the mountain
        v=(x,y)
        if v in out and y>=30 and x<34 and not (c[1]>c[0]+6 and c[1]>c[2]) and c[2]>=c[0]: out[v]=c
    snow=H('e3fafd'); sh=H('91acba')
    cap={40:9,41:11,42:10,43:12,44:9,45:10,46:8}
    for (x,y) in list(out):
        if y<=cap.get(x,0): out[x,y]=snow if x<=43 else sh
    for v,h in {(42,12):'e3fafd',(42,13):'91acba',(43,13):'e3fafd',(43,14):'e3fafd',(44,15):'91acba',(39,10):'e3fafd',(39,11):'91acba',(38,12):'91acba',(38,13):'7896a8',(37,14):'7896a8',(36,15):'658497',(40,12):'91acba',(40,13):'7896a8',(46,11):'7896a8',(47,12):'7896a8',(48,14):'658497',(45,13):'658497',(46,15):'658497',(41,16):'7896a8',(40,18):'658497',(47,17):'556b7c',(49,19):'556b7c'}.items(): out[v]=H(h)
    E={}
    for x,y in out:
        for i,j in N4:
            v=(x+i,y+j)
            if v not in out and v[1]<46: E[v]=H('14212c')
    out.update(E); return {v:c for v,c in out.items() if v[1]<=45}
def slab():
    out={}
    for (x,y),c in BO.items():
        if 51<=x<=58: out[x-51+46,y-5]=c
        elif x>=64 and x<=70: out[x-64+54,y-5]=c
    return out
def base(front=True):
    p={}
    for n in ('icicles','shelf','trunk','front','hip','arm'): p.update(P[n])
    for v,c in ml.B2.items():
        if v[1]>=84 or v[1]>=66 and v not in p and v[0]>=50: p.setdefault(v,c)
    return p
def head(p):
    for (x,y),c in H4.items():
        if y<=36 and x>=53 and not (x<60 and y>=30) and not (x>=72 and y>=34): p[x,y]=c
    for v,c in P['braid'].items(): p[v]=c
def pic(p):
    im=Image.new('RGBA',(128,128),CL); q=im.load()
    for v,c in p.items():
        if 0<=v[0]<128 and 0<=v[1]<128: q[v]=c
    return im
def hints():
    A=base(); pk=peak(); q={**pk,**A}; M=set(pk)-set(P['shelf'])
    for v,c in slab().items(): q[v]=c
    head(q); M={v for v in M if q[v]==pk[v]}; M|={(x+a,y+b) for x,y in M for a,b in N8 if (x+a,y+b) not in q}
    B=base(); B.update({v:c for v,c in pk.items() if v not in B}); s=slab(); B.update(s); head(B); 
    for v,c in s.items():
        if not (v in P['braid'] or v in H4 and v[0]>=60 and v[1]<36): B[v]=c
    MS={(x+a,y+b) for x,y in s for a in (-1,0,1) for b in (-1,0,1)}; MS={v for v in MS if v not in P['braid'] and not (v[0]>=60 and v[1]<36)}
    return (q,M),(B,MS)
if __name__=='__main__':
    R=[]
    for n,(p,M) in zip(('peak','slab'),hints()):
        im=pic(p); im.save(f'in/skin2-mountain-female-{n}.png'); m=Image.new('RGB',(128,128)); r=m.load()
        for v in M:
            if 0<=v[0]<128 and 0<=v[1]<128: r[v]=(255,255,255)
        m.save(f'in/skin2-mountain-female-{n}-mask.png'); o=im.copy(); t=o.load()
        for v in M:
            if 0<=v[0]<128 and 0<=v[1]<128: c=t[v]; t[v]=(min(255,c[0]+70),c[1],c[2],255)
        R+=[im,o]
    print(row(R,(10,0,92,72),'v1.png',2,11))
