# wprep.py: the hints and masks of her second order. Everything outside the masks is version 1 in its new colours.
# head: a finer, lower crown made of his, a woman's strict profile (the accepted Duch Gór's, with golden eye and vein) as a pattern only, two locks, his collar narrower
# breast: the bodice turned strictly sideways: its middle line on the front edge, bust, waist
import wdye
from PIL import Image
from mend_lib import poly,load,save
from hint2 import lum
from grid import grid
K=(0,1,6,255); CL=(0,0,0,0); H=lambda h:tuple(int(h[i:i+2],16) for i in (0,2,4))+(255,); N4=((1,0),(-1,0),(0,1),(0,-1))
BASE=wdye.make(); HIM=load('fin-A2.png').load()
def cols(src,gone):
    """whole columns out, the rest closes up to the right end"""
    g=sorted(gone); return {(x+sum(u>x for u in g),y):c for (x,y),c in src.items() if x not in g}
def rows(src,gone):
    g=sorted(gone); return {(x,y+sum(u>y for u in g)):c for (x,y),c in src.items() if y not in g}
def crown():
    C={v:HIM[v] for v in poly([(57,0),(83,0),(83,26),(57,26)]) if HIM[v][3] and HIM[v][0]>HIM[v][2]+20 or HIM[v][3] and v[1]<26 and min(HIM[v][:3])>225}
    C=cols(C,(61,65,69,75)); C=rows(C,(3,6,9,12,16)); return {(x-1,y+1):c for (x,y),c in C.items()}
def head():
    import wave
    im=BASE.copy(); p=im.load()
    for v in poly([(78.6,60),(84,60),(84,84),(78.6,84)]): p[v]=CL                    # the far arm is drawn by the walk
    # the old collar goes; behind the new one the hair runs on
    for v in poly([(43.6,35),(66,33),(66,46.6),(52,50),(43.6,50)]):
        if not (v[0]>=62 and lum(p[v])>150): p[v]=CL
    hr=wave.hair('A')
    for v,c in hr.items():
        if v[0]<62 and v[1]<44: p[v]=c
    for x in range(41,62):                        # strands under the collar's back edge
        for y in range(36,45):
            if not p[x,y][3] and y<44-(x-41)*.1: p[x,y]=H('8b8ea2' if (y*3+x)%7<3 else '6f7288')
    N={v:HIM[v] for v in poly(__import__('walk').NEAR['A']) if HIM[v][3] and not HIM[v][0]>HIM[v][2]+12}
    N=cols(N,(45,48,52,55,59,63,66)); N={(x-4,y-1):c for (x,y),c in N.items()}
    for v,c in N.items():
        if not (v[0]>=62 and lum(BASE.getpixel(v))>150 and v[0]<=68): p[v]=c
    F={v:HIM[v] for v in poly([(75,36),(84,36),(84,52),(76,52),(74.6,44)]) if HIM[v][3]}
    for (x,y),c in F.items():
        if 75<=x-2<79 and lum(p[x-2,y])<120: p[x-2,y]=c
    for v in poly([(79.4,36),(84,36),(84,52),(79.4,52)]): p[v]=CL
    for y in range(40,50):
        if p[79,y][3]: p[79,y]=K
    # the face is version 1's own: only its eye, brow and vein are set straight as a pattern
    skin={(x,y) for y in range(26,30) for x in range(68,75)}
    for v in skin: p[v]=H('eab087')
    for y in range(26,30): p[67,y]=H('cb8e71'); p[75,y]=K; p[74,y]=H('d89a78')
    for v,h in {(70,28):'8c5f4c',(71,28):'8c5f4c',(72,28):'8c5f4c',(73,28):'a5715a',(70,30):'120a0c',(71,30):'120a0c',(72,30):'120a0c',(73,30):'3b2016',(69,30):'c98d6f',(70,31):'ffffff',(71,31):'f2a71b',(72,31):'ffd25e',(73,31):'eab087',(69,31):'d89a78',
        (69,33):'eab087',(68,33):'fbd75a',(69,34):'fff0a8',(68,34):'eab087',(68,35):'fbd75a',(69,35):'eab087',(67,36):'fff0a8',(70,34):'eab087',(70,33):'eab087',(72,36):'b03a3a',(73,36):'c8484a',(74,36):'b03a3a',(72,37):'c98d6f',(73,37):'9c3030'}.items(): p[v]=H(h)
    for v in poly([(57,0),(84,0),(84,26),(60,26),(57,24)]):
        if not (v[1]>=23 and v[0]<61): p[v]=CL
    for x in range(63,76):
        for y in range(20,24):
            if (x-69)**2/40+(y-25)**2/26<1: p[x,y]=H('8f92a4' if y<22 else 'b9bccb')
    for (x,y),c in crown().items(): p[x-1,y-1]=c
    for y in range(26,31): p[76,y]=CL
    for v in poly([(59,20),(61.6,20),(61.6,25),(59,25)]):
        if p[v][3] and p[v][0]>p[v][2]+14: p[v]=CL
    for y in range(26,42):                        # no gap between the streaming hair and the lock
        for x in range(58,67):
            if not p[x,y][3]: p[x,y]=H('c1c4d2' if (x+y)%4<2 else '8b8ea2')
    M=poly([(57,0),(84,0),(84,48),(80,59),(75.6,59),(75.6,50),(73,49.6),(70.4,50),(70.4,59),(64.6,59),(63,50),(42,51),(40,44),(40,37),(47,34),(57,31)])
    return im,M
def breast(src):
    im=src.copy(); p=im.load(); q=src.copy().load(); R={}
    edge={47:76,48:77,49:78,50:78,51:79,52:79,53:79,54:79,55:78,56:78,57:77,58:77,59:76,60:76,61:75,62:75,63:75,64:75,65:75,66:76,67:76,68:76,69:77,70:77,71:77,72:78,73:78,74:78}
    lock={v for v in poly([(63,44),(70.4,44),(70.4,60),(65,60)]) if lum(q[v])>105 and v[0]<70}
    for y in range(47,75):
        for x in range(63,84):
            if (x,y) in lock: continue
            if x>edge[y]: p[x,y]=K if x==edge[y]+1 else CL; continue
            s=x-3 if x>=66 else x
            c=q[s,y]
            if (s,y) in lock or lum(c)>150 and y<60 and s<70: c=H('232145')
            p[x,y]=c if c[3] else H('232145')
    for y in range(75,84):
        for x in range(80,84): p[x,y]=CL
    M=poly([(64,47),(82,47),(82,84),(79.6,84),(79.6,74),(68,74),(66.6,70),(63,64),(63,58)])-lock
    return im,M
if __name__=='__main__':
    a,Ma=head(); save(a,Ma,'w-head'); b,Mb=breast(a); save(b,Mb,'w-breast'); T=[]
    for n,(im,M) in (('h',(a,Ma)),('b',(b,Mb))):
        t=im.copy(); u=t.load()
        for v in M:
            if (v[0]+v[1])%3==0: u[v]=(255,0,200,255)
        t.save(f'mk-{n}.png'); T+=[f'mk-{n}.png']
    print(grid(['epic-wrath-w-head.png','mk-h.png','epic-wrath-w-breast.png','mk-b.png'],(38,2,86,86),13,'v1.png',4))
