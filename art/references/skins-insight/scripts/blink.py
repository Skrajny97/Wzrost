# blink.py <frames prefix or strip…>: single pixels that light up or go out for one frame only while everything round them stays: what the eye sees as flicker
import sys
from PIL import Image
from lib import *
def load(pre):
    if pre.endswith('.png'): im=Image.open(pre).convert('RGBA'); return [im.crop((k*128,0,k*128+128,128)) for k in range(im.width//128)]
    return [Image.open(f'{pre}{k}.png').convert('RGBA') for k in range(1,9)]
def blinks(F,box=(0,0,128,128),thr=60):
    P=[f.load() for f in F]; n=len(F); out=[]
    d=lambda a,b:(255 if (a[3]>0)!=(b[3]>0) else max(abs(a[i]-b[i]) for i in range(3)) if a[3] else 0)
    for k in range(n):
        a,b,c=P[k-1],P[k],P[(k+1)%n]; hit={(x,y) for y in range(box[1],box[3]) for x in range(box[0],box[2]) if d(a[x,y],b[x,y])>thr and d(c[x,y],b[x,y])>thr and d(a[x,y],c[x,y])<=24}
        lone=[v for v in hit if sum((v[0]+i,v[1]+j) in hit for i,j in N8)==0]; out.append((k+1,lone))
    return out
if __name__=='__main__':
    for pre in sys.argv[1:]:
        F=load(pre); B=blinks(F); print(pre.split('/')[-1],sum(len(l) for _,l in B),[len(l) for _,l in B])
        if '-v' in sys.argv or not pre.endswith('.png'):
            for k,l in B: print('   ',k,sorted(l)[:40])
