# odd.py: single pixels of a foreign colour (none of their eight neighbours is like them) take the colour of the nearest neighbour; faces stay out of it
from PIL import Image
from collections import Counter
N8=[(a,b) for a in (-1,0,1) for b in (-1,0,1) if a or b]
def dist(a,b): return ((a[0]-b[0])**2*.6+(a[1]-b[1])**2+(a[2]-b[2])**2*.5)**.5
def odd(im,skip,near=46,far=52):
    p=im.load(); out={}
    for y in range(im.height):
        for x in range(im.width):
            c=p[x,y]
            if not c[3] or (x,y) in skip: continue
            N=[p[x+a,y+b] for a,b in N8 if 0<=x+a<im.width and 0<=y+b<im.height and p[x+a,y+b][3]]
            if len(N)<6: continue
            d=sorted((dist(c,n),n) for n in N)
            if d[0][0]>near:
                m=Counter(n[:3] for n in N).most_common(1)[0]; t=m[0]+(255,) if m[1]>1 else sorted(N,key=lambda n:sum(dist(n,k) for k in N))[0]
                if dist(c,t)>far: out[x,y]=(c,t)
    for v,(c,t) in out.items(): p[v]=t
    return out
if __name__=='__main__':
    import sys
    from place import place
    F=['p-dm-97a-1.png','p-dm-97b-2.png','p-gm-97a-1.png','p-gm-97b-1.png','p-gf-97a-1.png','p-gf-97b-2.png']; z=8; W=Image.new('RGB',(len(F)*(70*z//2+4),2*(80*z//2+4)),(90,90,90))
    for i,f in enumerate(F):
        im=Image.open(f).convert('RGBA'); face={(x,y) for x in range(26,52) for y in range(10,43)}
        for j in (0,1):
            if j: o=odd(im,face); print(f,len(o),{v:('%02x%02x%02x'%a[:3],'%02x%02x%02x'%b[:3]) for v,(a,b) in list(o.items())[:14]})
            g=Image.new('RGBA',im.size,(40,48,34,255)); g.alpha_composite(im); W.paste(g.convert('RGB').crop((0,14,70,94)).resize((70*z//2,80*z//2),0),(i*(70*z//2+4),j*(80*z//2+4)))
    W.save('v2.png'); print(W.size)
