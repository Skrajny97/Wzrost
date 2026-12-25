# even_check.py: how evenly a walk moves, part by part and frame by frame, read from the finished sheets (8 frames of 128 x 128).
#   planted foot   left edge (heel) and right edge (toe) of the standing sole on its two lowest rows; an even walk takes equal steps
#   on the road    the game's road runs back 94 pixels a second and a walk shows 8 pictures a second, so 11.75 pixels a picture; how far the heel slips on it while the foot stands
#   near, far foot the middle of either foot through the whole cycle; it cannot be told apart when it passes the standing one
#   head, torso    where the first frame's head and chest lie again: no sideways move, the same rise and fall in both halves
#   hands, cloak, skirt, shoulder piece   the middle of the part; the best cosine of one step (4 frames) or of both (8 frames) is the even motion, the distance from it is the hitch
# usage: python3 even_check.py [out.json]
import json,math,sys
from PIL import Image
F='/tmp/claude-0/s/948221237035/scratchpad/skins/ruch/final/'; HX=lambda c:'%02x%02x%02x'%c[:3]; lum=lambda c:.3*c[0]+.59*c[1]+.11*c[2]
def frames(f): im=Image.open(f).convert('RGBA'); return [im.crop((128*k,0,128*k+128,128)) for k in range(8)]
def runs(xs,gap=2):
    out=[]
    for x in sorted(set(xs)):
        if out and x-out[-1][1]<=gap: out[-1][1]=x
        else: out.append([x,x])
    return out
def soles(im,k):
    p=im.load(); lo=max(y for y in range(100,128) for x in range(128) if p[x,y][3]); best=None
    # the standing foot: with both feet down it is the front one in frames 1 and 5 and the rear one in frames 4 and 8
    for low in (lo,lo-1):
        r=[q for q in runs([x for y in (low-1,low) for x in range(28,100) if p[x,y][3]]) if q[1]-q[0]>=7]
        if not r: continue
        c=max(r,key=lambda q:q[0]) if k%4==0 else min(r,key=lambda q:q[0]) if k%4==3 else max(r,key=lambda q:q[1]-q[0])
        if best is None or k%4==3 and c[0]<best[0]-3: best=c
    return best
def swing(im,k,s):
    p=im.load(); X=[(x,y) for y in range(108,126) for x in range(24,100) if p[x,y][3] and not cloth(p[x,y])]; X=[(x,y) for x,y in X if (x>s[1]+1 if k%4==3 else x<s[0]-1)]
    if len(X)<18: return None
    return sum(x for x,_ in X)/len(X)+.5
def cloth(c): return c[1]>c[0]+34 and c[1]>90 or c[2]>c[0]+34 and c[2]>90 and c[1]>40            # peacock green, glass blue
def match(F,box,reach=7):
    x0,y0,x1,y1=box; a=F[0].load(); P=[(x,y,a[x,y]) for y in range(y0,y1) for x in range(x0,x1) if a[x,y][3]]; out=[]
    for f in F:
        q=f.load(); best=None
        for dy in range(-reach,reach+1):
            for dx in range(-reach,reach+1):
                e=0
                for x,y,c in P:
                    X,Y=x+dx,y+dy; d=q[X,Y] if 0<=X<128 and 0<=Y<128 else (0,0,0,0); e+=40000 if not d[3] else sum((d[i]-c[i])**2 for i in range(3))
                e+=abs(dx)+abs(dy)
                if best is None or e<best[0]: best=(e,dx,dy)
        out.append(best[1:])
    return out
def chest(F,rise,rows):
    """The front edge of the chest, found again at the height of the head."""
    out=[]
    for f,(dx,dy) in zip(F,rise):
        p=f.load(); L=[]
        for y in rows:
            e=None
            for x in range(62,100):
                if p[x,y+dy][3]: e=x
                elif e is not None: break
            L.append(e)
        L.sort(); out.append(L[len(L)//2])
    return out
def middle(F,test,box):
    out=[]
    for f in F:
        p=f.load(); L=[(x,y) for y in range(box[1],box[3]) for x in range(box[0],box[2]) if p[x,y][3] and test(p[x,y])]; out.append((sum(x for x,_ in L)/len(L)+.5,sum(y for _,y in L)/len(L)+.5) if len(L)>3 else None)
    return out
def fists(F):
    """Near and far fist by their skin, the far one is darker."""
    near,far=[],[]
    for f in F:
        p=f.load(); S={(x,y) for y in range(60,90) for x in range(36,98) if p[x,y][3] and HX(p[x,y]) in ('eab087','cb8e71','97653f','6d4939')}; T={(x,y) for y in range(60,90) for x in range(36,98) if p[x,y][3] and HX(p[x,y]) in ('c08a69','a5704f','7a5038','543627')}
        def big(S):
            best=[]
            S=set(S)
            while S:
                q=[S.pop()]; n=[]
                while q:
                    u=q.pop(); n.append(u)
                    for a in (-1,0,1):
                        for b in (-1,0,1):
                            v=(u[0]+a,u[1]+b)
                            if v in S: S.remove(v); q.append(v)
                if len(n)>len(best): best=n
            return ((min(x for x,_ in best)+max(x for x,_ in best)+1)/2,(min(y for _,y in best)+max(y for _,y in best)+1)/2) if len(best)>=24 else None
        near.append(big(S)); far.append(big(T))
    return near,far
def cosine(v,period):
    """Largest distance of the numbers from the best cosine of that period (frames that do not show the part are left out)."""
    pts=[(k,x) for k,x in enumerate(v) if x is not None]; n=len(pts); m=[[0]*3 for _ in range(3)]; r=[0]*3
    for k,x in pts:
        b=(1,math.cos(2*math.pi*k/period),math.sin(2*math.pi*k/period))
        for i in range(3):
            r[i]+=b[i]*x
            for j in range(3): m[i][j]+=b[i]*b[j]
    for i in range(3):
        d=m[i][i]
        if abs(d)<1e-9: return None
        m[i]=[q/d for q in m[i]]; r[i]/=d
        for j in range(3):
            if j!=i: f=m[j][i]; m[j]=[q-f*w for q,w in zip(m[j],m[i])]; r[j]-=f*r[i]
    return max(abs(x-(r[0]+r[1]*math.cos(2*math.pi*k/period)+r[2]*math.sin(2*math.pi*k/period))) for k,x in pts)
step=lambda v:[None if v[k] is None or v[(k+1)%8] is None else round(v[(k+1)%8]-v[k],1) for k in range(8)]
gold=lambda c:HX(c) in ('fff3b0','fde987'); violet=lambda c:c[2]>c[1]+38 and c[0]>c[1]+30 and c[2]>84; eye=lambda c:HX(c) in ('726ebc','6869c9','2f287a','706ba4'); tips=lambda c:c[2]>200 and c[1]>150 and c[0]<120
fur=lambda c:min(c[:3])>105 and c[0]>c[2]+14; feather=lambda c:c[1]>c[0]+26 and c[1]>c[2]+10 and c[1]>74; red=lambda c:c[0]>c[1]+70 and c[2]<70 and c[0]<176
copper=lambda c:c[0]>c[1]*1.9 and c[0]>c[2]*2 and lum(c)>14; ink=lambda c:HX(c) in ('141115','161723','1e2843','364464','3f547e')
LOOKS={
 'Zmierzchnica (accepted)':dict(f=F+'zmierzchnica-male-walk.png',head=(60,14,80,36),chest=range(50,58),shoulder=(fur,(34,34,72,52)),cloak=('golden skull',gold,(2,76,50,116)),
    near=[(47.5,77.5),(55.6,76.9),(61,76.9),(74,74.4),(86.9,70.4),(81.3,72.6),(71.7,75.7),(60.1,77.1)],far=[(88.3,71),(82,74.7),None,None,None,None,None,(76.6,74)]),
 'Ptak, old':dict(f='old/ptak-old.png',head=(58,18,78,38),chest=range(49,56),shoulder=(feather,(40,36,66,50)),cloak=('peacock eye',eye,(2,80,50,116))),
 'Ptak, new':dict(f=F+'ptak-z-wyraju-male-walk.png',head=(58,18,78,38),chest=range(49,56),shoulder=(feather,(40,36,66,50)),cloak=('peacock eye',eye,(2,80,50,116))),
 'Witraż, old':dict(f='old/witraz-old.png',head=(54,6,76,38),chest=range(44,54),shoulder=(red,(46,34,70,48)),cloak=('glass tips',tips,(2,84,48,120)),skirt=(violet,(30,88,70,112))),
 'Ptak, woman':dict(f='birdw-sheet.png',head=(58,18,78,38),chest=range(49,56),shoulder=(feather,(44,36,60,50)),cloak=('peacock eye',eye,(2,80,50,116)),hair=(copper,(30,56,58,68))),
 'Witraż, woman':dict(f='glassw-sheet.png',head=(54,6,76,38),chest=range(44,54),shoulder=(red,(46,36,72,49)),cloak=('glass tips',tips,(2,84,48,120)),skirt=(violet,(30,96,90,114)),hair=(ink,(38,50,58,62))),
 'Witraż, new':dict(f=F+'zywy-witraz-male-walk.png',head=(54,6,76,38),chest=range(44,54),shoulder=(red,(46,34,70,48)),cloak=('glass tips',tips,(2,84,48,120)),skirt=(violet,(30,88,70,112))),
}
ROAD=94/8
def change(F):
    """How much of the figure is drawn anew from one picture to the next, in per cent."""
    out=[]
    for k in range(8):
        a,b=F[k].load(),F[(k+1)%8].load(); n=d=0
        for y in range(128):
            for x in range(128):
                u,v=a[x,y],b[x,y]
                if not (u[3] or v[3]): continue
                n+=1; d+=(u[3]>0)!=(v[3]>0) or max(abs(u[i]-v[i]) for i in range(3))>24
        out.append(round(100*d/n))
    return out
def measure(n,L):
    F=frames(L['f']); H=match(F,L['head']); R={}; s=[soles(f,k) for k,f in enumerate(F)]
    for t,i in (('planted foot, heel',0),('planted foot, toe',1)):
        x=[q[i] for q in s]; st=[x[k]-x[k+1] for k in (0,1,2,4,5,6)]; R[t]=(x,'steps '+' '.join(map(str,st[:3]))+' | '+' '.join(map(str,st[3:])),max(st)-min(st))
    x=[q[0] for q in s]; g=[round(x[k]-x[k//4*4]+ROAD*(k%4),1) for k in range(8)]; R['slip on the game road']=(g,'pixels forward since the foot came down',max(max(g[a:a+4])-min(g[a:a+4]) for a in (0,4)))
    w=[None if k%4==2 else swing(f,k,q) for k,(f,q) in enumerate(zip(F,s))]; m=[(q[0]+q[1]+1)/2 for q in s]
    for t,o in (('near foot, middle',0),('far foot, middle',4)): v=[round(m[k],1) if k//4*4==o else None if w[k] is None else round(w[k],1) for k in range(8)]; R[t]=(v,'',None)
    a=[R['near foot, middle'][0][k] for k in range(8)]; b=R['far foot, middle'][0]; b=b[4:]+b[:4]; R['far foot, middle']=(R['far foot, middle'][0],'half a cycle after the near one, differs by',round(max(abs(p-q) for p,q in zip(a,b) if p is not None and q is not None),1))
    R['head, sideways']=([a for a,_ in H],'',max(a for a,_ in H)-min(a for a,_ in H)); hy=[b for _,b in H]; R['head, up and down']=(hy,'the two steps differ by',max(abs(hy[k]-hy[k+4]) for k in range(4))); R['head, largest drop']=([hy[(k+1)%8]-hy[k] for k in range(8)],'',max(hy[(k+1)%8]-hy[k] for k in range(8)))
    c=chest(F,H,L['chest']); c=[v-c[0] for v in c]; R['chest, front edge']=(c,'',max(c)-min(c))
    near,far=(L['near'],L['far']) if 'near' in L else fists(F)
    a=[None if q is None else round(q[0],1) for q in near]; R['near hand']=(a,'steps '+' '.join(f'{d:g}' for d in step(a)),cosine(a,8))
    a=[None if q is None else round(q[0],1) for q in far]; R['far hand']=(a,'in and out of its front end',abs(abs(a[0]-a[7])-abs(a[1]-a[0])) if a[7] and a[1] else 99)
    t,b=L['shoulder']; v=[round(q[0],1) for q in middle(F,t,b)]; R['shoulder piece']=(v,'steps '+' '.join(f'{d:g}' for d in step(v)),cosine(v,8))
    nm,t,b=L['cloak']; q=middle(F,t,b); v=[round(a[0],1) for a in q]; R['cloak']=(v,f'{nm}, steps '+' '.join(f'{d:g}' for d in step(v)),cosine(v,4)); u=[round(a[1],1) for a in q]; R['cloak, height']=(u,'',cosine(u,4))
    if 'hair' in L: t,b=L['hair']; v=[min(x for y in range(b[1],b[3]) for x in range(b[0],b[2]) if f.load()[x,y][3] and t(f.load()[x,y])) for f in F]; R['hair, outer edge']=(v,'steps '+' '.join(f'{d:g}' for d in step(v)),cosine(v,4))
    if 'skirt' in L: v=[round(a[0],1) for a in middle(F,*L['skirt'])]; R['skirt']=(v,'violet panes, steps '+' '.join(f'{d:g}' for d in step(v)),cosine(v,4))
    g=change(F); R['drawn anew, per cent']=(g,'',max(g)-min(g)); return R
if __name__=='__main__':
    A={}
    for n,L in LOOKS.items():
        A[n]=measure(n,L); print(f'\n{n}')
        for t,(v,note,bad) in A[n].items(): print(f'  {t:22} {" ".join(f"{q:>6}" if q is not None else "     -" for q in v)}   {"" if bad is None else f"uneven {bad:4.1f}"}   {note}')
    T=[t for t in A[next(iter(A))]]+['skirt']; print('\nunevenness'.ljust(26)+''.join(n.rjust(24) for n in A))
    for t in dict.fromkeys(T):
        r=[A[n].get(t,(0,0,None))[2] for n in A]
        if any(q is not None for q in r): print(f'  {t:22}'+''.join(('-' if q is None else f'{q:.1f}').rjust(24) for q in r))
    if len(sys.argv)>1: json.dump({n:{t:{'frames':v,'uneven':None if b is None else round(b,2)} for t,(v,_,b) in r.items()} for n,r in A.items()},open(sys.argv[1],'w'),ensure_ascii=False,indent=1)
