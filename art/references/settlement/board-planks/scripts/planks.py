# planks.py: the ground of the Osada's notice board from PixelLab's four walls of round two (board-planks-2). They share one layout of planks and grain, so every plank is cut at its gaps and goes down in one version and back up in another: it closes on itself without a seam and nothing on it comes twice. Fourteen planks, each rolled by its own height, so no line runs across the wall.
import os
import numpy as np
from PIL import Image
LUM=np.array([.3,.59,.11]); lum=lambda a:a.astype(float)@LUM; WID=(25,23,24,22,26,24,24); H=168
def walls(): return [np.asarray(Image.open(f'p2-{i}.png').convert('RGB')).astype(float) for i in range(4)]
def gaps(a):
    m=np.median(lum(a),axis=0); e=0; G=[]
    for w in WID[:-1]:
        e+=w; c=range(e-3,e+4); k=min(c,key=lambda x:m[x]); i=j=k
        while m[i-1]<27: i-=1
        while m[j+1]<27: j+=1
        G.append((i,j))
    return G
def strips(a):
    """Each plank without its gap, from the first column after one gap to the last before the next."""
    G=gaps(a); L=[0]+[j+1 for i,j in G]; R=[i for i,j in G]+[H]; return [a[:,l:r] for l,r in zip(L,R)]
def level(s,t):
    """One brightness for the whole height of a plank, and the same for both of its halves."""
    row=np.median(lum(s),axis=1); soft=np.convolve(np.pad(row,15,mode='edge'),np.ones(31)/31,'valid'); return s*np.clip(t/soft,.85,1.18)[:,None,None]
# plank of the layout, the version it goes down in, the one it comes back in, its roll
ORDER=[(0,0,1,40),(1,2,3,250),(2,0,3,120),(3,1,2,10),(4,1,0,190),(5,3,0,300),(6,0,1,80),(3,0,3,220),(0,2,3,150),(5,2,1,60),(2,1,2,275),(6,2,3,20),(1,1,0,205),(4,2,3,110)]
def ground():
    S=[strips(a) for a in walls()]; out=[]
    for p,a,b,r in ORDER:
        A,B=S[a][p],S[b][p]; w=min(A.shape[1],B.shape[1]); A,B=A[:,:w],B[:,:w]; t=(np.median(lum(A))+np.median(lum(B)))/2; one=np.concatenate([level(A,t),level(B,t)[::-1]])
        for y0 in (H,0):                          # a few rows of the join run into one another
            for d in range(3):
                i,j=(y0-1-d)%(2*H),(y0+d)%(2*H); k=.5-.15*d; u,v=one[i].copy(),one[j].copy(); one[i]=u*(1-k)+v*k; one[j]=v*(1-k)+u*k
        g=np.zeros((2*H,2,3)); g[:,0]=(20,11,7); g[:,1]=(27,16,10); out.append(np.roll(np.concatenate([g,one],1),r,axis=0))
    return np.clip(np.concatenate(out,1),0,255)
LEVELS=[8,16,22,27,31,35,38,41,44,47,50,53,56,60]
def crisp(a):
    """A short ramp of browns with long runs along the grain, as in the wood of the Osada's houses: the brightness is calmed along the plank, but not across the knots and cracks, and every step has one colour."""
    L=lum(a); h=L.shape[0]; w=np.stack([np.roll(L,d,axis=0) for d in range(-4,5)]); m=np.median(w,axis=0); calm=np.where((L<30)|(np.abs(L-m)>5),L,m); base=np.median(calm); calm=np.where(calm>30,base+(calm-base)*1.12,calm)
    q=np.digitize(calm,[(x+y)/2 for x,y in zip(LEVELS,LEVELS[1:])])
    for _ in range(2):                           # a single pixel that differs by one step from both along the grain joins them
        u,d=np.roll(q,1,axis=0),np.roll(q,-1,axis=0); q=np.where((u==d)&(np.abs(q-u)==1),u,q)
    pal=[]
    for k,v in enumerate(LEVELS):
        c=a[q==k]; c=c.mean(axis=0) if len(c)>40 else np.array([1.33,.86,.55])*v; warm=np.array([1.36,.89,.56])*v; c=.45*c*(v/max(1,float(c@LUM)))+.55*warm; pal.append(tuple(int(round(min(255,t))) for t in c))
    im=Image.fromarray(q.astype(np.uint8),'P'); im.putpalette([t for c in pal for t in c]); return im,pal
def picture():
    a=ground(); cut_=[c for c in range(a.shape[1])]; extra=a.shape[1]-336; widths=[]; x=0
    G=[i for i in range(a.shape[1]) if lum(a[:, i:i+1]).mean()<14]                                # left column of every gap
    for g in G[1:1+extra]: cut_.remove(g-1)                                                       # the last column of a plank goes where the tile is too wide
    return a[:,cut_]
if __name__=='__main__':
    a=picture(); im,pal=crisp(a); im.save('board-planks.png',optimize=True); print(im.size,os.path.getsize('board-planks.png'),'bytes',len(set(im.get_flattened_data())),'colours',['%02x%02x%02x'%c for c in pal])
    b=np.asarray(im.convert('RGB')).astype(float); print('brightness',[round(float(v)) for v in np.percentile(lum(b),(1,10,50,90,99))]); r=lum(b)
    print('step over the seams: top to bottom',round(float(np.abs(r[0]-r[-1]).mean()),2),'usual step',round(float(np.abs(np.diff(r,axis=0)).mean()),2))
    c=(0,0,168,110); z=6; W=Image.new('RGB',(2*(168*z+8),110*z),(200,60,160))
    for i,f in enumerate((Image.fromarray(np.round(a).astype(np.uint8)),im)): W.paste(f.convert('RGB').crop(c).resize((168*z,110*z),0),(i*(168*z+8),0))
    W.save('v1.png')
