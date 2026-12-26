# check2.py: what the order asked for besides the feet: head and trunk path, collar against arm, bolt, clouds, hair
import sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/even','/tmp/claude-0/s/948221237035/scratchpad/skins/wrath2']
from PIL import Image
import walk
from hint2 import lum
F={d:[Image.open(f'w-{d}-{k+1}.png').convert('RGBA') for k in range(8)] for d in 'AB'}
def best(a,b,box,R=4):
    """the shift that carries a's box into b, and how much of it then is pixel for pixel the same"""
    p,q=a.load(),b.load(); x0,y0,x1,y1=box; P=[(x,y) for y in range(y0,y1) for x in range(x0,x1) if p[x,y][3]]; r=[]
    for dx in range(-R,R+1):
        for dy in range(-R,R+1): r.append((-sum(p[x,y]==q[x+dx,y+dy] for x,y in P if 0<=x+dx<128 and 0<=y+dy<128),abs(dx)+abs(dy),dx,dy))
    n,_,dx,dy=min(r); return dx,dy,round(-100*n/len(P))
for d in 'AB':
    f=F[d]; print(d); print('  crown, face  ',[best(f[0],g,(56,0,80,40)) for g in f]); print('  belt         ',[best(f[0],g,(64,63,74,69)) for g in f])
    print('  near collar  ',[best(f[0],g,(40,38,62,51)) for g in f])
    box=(1,100,42,122) if d=='A' else (4,104,38,122)
    c=[]
    for k in range(8):
        a,b=f[k].load(),f[(k+1)%8].load(); P=[(x,y) for y in range(box[1],box[3]) for x in range(box[0],box[2]) if a[x,y][3] and lum(a[x,y])>60 and a[x,y][2]>a[x,y][0]-4]
        near=sum(any(b[x+i,y+j]==a[x,y] for i in range(-2,3) for j in range(-2,3) if 0<=x+i<128 and 0<=y+j<128) for x,y in P); c.append(round(100*near/len(P)))
    print('  cloud: pixels found again within two pixels in the next frame, per cent',c)
    if d=='A':
        S=[]
        for g in f:
            p=g.load(); L={}
            for y in range(83,99):
                for x in range(14,46):
                    q=p[x,y]
                    if q[3] and (q[0]>210 and q[1]>150 and q[0]-q[2]>60 or min(q[:3])>225): L.setdefault(y,[]).append(x)
            S.append(L)
        ys=sorted(set.intersection(*[set(L) for L in S])); print('  bolt, rows',ys[0],'to',ys[-1],'left edge per frame at three heights',[[min(L[y]) for y in (ys[0],ys[len(ys)//2],ys[-1])] for L in S],'width the same in all:',all(len({len(L[y]) for L in S})<=2 for y in ys))
    H=[]
    for g in f:
        p=g.load(); H.append([min(y for y in range(12,60) if p[x,y][3] and lum(p[x,y])>70) if any(p[x,y][3] and lum(p[x,y])>70 for y in range(12,60)) else None for x in (18,26,34,42,50)])
    print('  hair, upper edge at x 18 26 34 42 50:',*H,sep='\n     ')
