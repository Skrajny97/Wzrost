# checkw.py: her walk measured like his: feet (boots alone, without the gown over them), head, trunk, collar, hands, panel, cloud
import sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/even','/tmp/claude-0/s/948221237035/scratchpad/skins/wrath2']
from PIL import Image
import even_check as e, walkw as W, gown
from hint2 import lum
from check2 import best
F=[Image.open(f'w-W-{k+1}.png').convert('RGBA') for k in range(8)]
B=[]
for k in range(8):
    im=Image.new('RGBA',(128,128),(0,0,0,0)); p=im.load()
    for (n,x,y),c in sorted(W.boot(k).items(),key=lambda t:t[0][0]!='far'): p[x,y]=c
    B.append(im)
s=[]
for k,im in enumerate(B):                                      # the planted boot: the lowest row and its two ends
    p=im.load(); Y=max(y for y in range(128) for x in range(128) if p[x,y][3]); X=sorted(x for x in range(128) if p[x,Y][3] or p[x,Y-1][3]); runs=[[X[0]]]
    for x in X[1:]: runs[-1].append(x) if x-runs[-1][-1]<=2 else runs.append([x])
    r=max(runs,key=len); s.append((r[0],r[-1],Y))
print('planted boot heel',[q[0] for q in s],'toe',[q[1] for q in s],'ground row',[q[2] for q in s])
for a in (0,4): g=[round(s[a+i][0]-s[a][0]+94/8*i,1) for i in range(4)]; print('  slip on the game road',g)
print('crown, face  ',[best(F[0],g,(56,0,80,38)) for g in F]); print('waist        ',[best(F[0],g,(66,58,76,68)) for g in F]); print('near collar  ',[best(F[0],g,(42,38,60,50)) for g in F])
def mid(f,box,test):
    p=f.load(); L=[(x,y) for y in range(box[1],box[3]) for x in range(box[0],box[2]) if p[x,y][3] and test(p[x,y])]; return (round(sum(x for x,_ in L)/len(L)+.5,1),round(sum(y for _,y in L)/len(L)+.5,1),len(L)) if len(L)>6 else None
light=lambda c:c[0]>c[2]+34 and c[0]>c[1]+18 and lum(c)>118; dark=lambda c:c[0]>c[2]+34 and c[0]>c[1]+18 and 60<lum(c)<=132
N=[(38,70,56,92),(42,70,60,92),(50,68,66,92),(62,66,76,86),(66,64,82,86),(62,66,76,86),(50,68,66,92),(42,70,60,92)]
near=[mid(f,b,light) for f,b in zip(F,N)]; print('near hand    ',near,'uneven',round(e.cosine([q[0] for q in near],8),2)); print('far hand     ',[mid(f,(76,64,92,86),dark) for f in F])
silver=lambda c:lum(c)>170 and max(c[:3])-min(c[:3])<30
tip=[]
for f in F:
    p=f.load(); L=[(y,x) for y in range(96,112) for x in range(70,88) if p[x,y][3] and silver(p[x,y])]; y=max(L)[0]; tip.append((max(x for q,x in L if q==y),y))
print('panel, tip   ',tip); print('gown, front edge at y 92 and 112',[(max(x for x in range(60,95) if f.load()[x,92][3]),max(x for x in range(60,95) if f.load()[x,112][3])) for f in F])
print('boxes',[f.getchannel('A').getbbox() for f in F],'half-clear',sum(sum(f.getchannel('A').histogram()[1:255]) for f in F))
C=[]
for k in range(8):
    a,b=F[k].load(),F[(k+1)%8].load(); P=[(x,y) for y in range(100,122) for x in range(1,42) if a[x,y][3] and lum(a[x,y])>60 and a[x,y][2]>a[x,y][0]-4]; C.append(round(100*sum(any(b[x+i,y+j]==a[x,y] for i in range(-2,3) for j in range(-2,3) if 0<=x+i<128 and 0<=y+j<128) for x,y in P)/len(P)))
print('cloud found again within two pixels, per cent',C)
