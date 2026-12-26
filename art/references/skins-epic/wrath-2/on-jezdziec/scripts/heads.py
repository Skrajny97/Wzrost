# heads.py: the last masked pass of his rider: his true body at the rider's size (PixelLab's /resize of the walk's own frame), the head at 0.84 of the walk's, softly reduced, as a pattern,
# and the bolt on the cloak as a pattern; PixelLab draws both anew in their masks
import os,sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/ride3','/tmp/claude-0/s/948221237035/scratchpad/skins/wrath2']
from PIL import Image
from heads3 import poly,layer,soft_at,grow
from grid import grid
HERE=os.getcwd(); os.chdir('/tmp/claude-0/s/948221237035/scratchpad/skins/wrath2'); import wprep; os.chdir(HERE)
W2='/tmp/claude-0/s/948221237035/scratchpad/skins/wrath2/'; CL=(0,0,0,0); K=(0,1,6,255); H=lambda h:tuple(int(h[i:i+2],16) for i in (0,2,4))+(255,)
HEAD=[(55,0),(84,0),(84,27),(76.4,29),(76.4,41),(72,46.6),(69.6,44),(65,38.6),(62,33.6),(60.6,27),(55,24)]
def head(s=.84,b=(46,41.6)):
    im=Image.open('p-wm.png').convert('RGBA'); p=im.load(); L=soft_at(layer(W2+'w-A-1.png',HEAD,(128,128)),s,(70.4,44.6),b); q=L.load(); new={(x,y) for y in range(104) for x in range(96) if q[x,y][3]}
    collar=poly([(23,36),(32,35.4),(39.6,36),(42,40),(46,44.6),(49,46),(48,37),(54,38),(54,52),(23,52)]); old=poly([(33,8),(54,8),(54,28),(50.4,29),(50.4,37),(47.4,43.4),(45,43),(40,37.6),(38.4,32),(37,29),(33,27)])
    keep={v for v in collar if p[v][3] and v not in new and not (p[v][0]>120 and p[v][0]>p[v][2]+25)}
    for v in old:
        if v not in keep: p[v]=CL
    for v in new: p[v]=q[v]
    # hair behind the band, where the greater head left a gap
    for x in range(33,41):
        for y in range(27,35):
            if not p[x,y][3] and p[x-1,y][3]: p[x,y]=p[x-1,y]
    o=Image.open('p-wm.png').convert('RGBA').load()             # no gap between jaw and collar
    for v in poly([(38,33),(41,35),(46,41),(49,43),(49,47),(45,45),(41,41.6),(38,38)]):
        if not p[v][3]: p[v]=o[v][:3]+(255,) if o[v][3] else H('6d4939')
    from wprep import cols,rows                                  # the crown crisp, his own, a little smaller
    import mend_lib
    a=mend_lib.load(W2+'fin-A2.png').load(); C={v:a[v] for v in mend_lib.poly([(56,0),(84,0),(84,26),(56,26)]) if a[v][3] and (a[v][0]>a[v][2]+20 or min(a[v][:3])>225)}
    C=rows(cols(C,(61,66,75)),(4,8,13,17))
    for v in poly([(32,0),(56,0),(56,27),(35.9,27),(33,25)]):
        if p[v][3] and (p[v][0]>p[v][2]+14 or min(p[v][:3])>200 or v[1]<24): p[v]=CL
    for (x,y),c in C.items(): p[x-27,y+1]=c
    for x in range(39,48):
        for y in range(23,26):
            if not p[x,y][3] and (x-43)**2/30+(y-27)**2/20<1: p[x,y]=H('8f92a4' if y<24 else 'b9bccb')
    for v,h in {(43,29):'4a3b46',(44,29):'4a3b46',(45,29):'4a3b46',(46,29):'4a3b46',(44,30):'5b3324',(45,30):'5b3324',(46,30):'5b3324',(47,30):'8a5a45',(45,31):'ffffff',(46,31):'f2a71b',(47,31):'eab087',(44,31):'c98d6f'}.items(): p[v]=H(h)
    M=grow(old|new,1)-keep; return im,M
def bolt():
    im,_=head(); p=im.load(); s=Image.open('full-wm-3.png').convert('RGBA').load(); gold=lambda c:c[0]>205 and c[1]>150 and c[0]>c[2]+30 or min(c[:3])>225
    Z=poly([(27.4,50),(31.4,50),(31.4,62),(29,70),(28,78),(22,78),(22,66),(25.4,57)]); q=Image.open('soft-3.png').convert('RGBA').load()
    for v in Z:                                   # the cloth without the old bolt
        c=p[v]
        if c[3] and (c[0]>c[2]+4 or min(c[:3])>150): p[v]=H('3e3264') if (v[0]*2+v[1]//3)%5 else H('292045')
    for y in range(55,96):                        # his bolt, line by line at 0.758
        X=[x for x in range(28,56) if s[x,y][3] and gold(s[x,y])]
        if not X: continue
        yy=round(y*.758+8)
        for x in (min(X),max(X)):
            xx=round((x+.5)*.758-7.5)
            if (xx,yy) in Z: p[xx,yy]=H('fff7cf') if x==min(X) else H('f5c451')
    return im,grow({v for v in Z if p[v][3]},0)
if __name__=='__main__':
    T=[]
    for n,f in (('head',head),('bolt',bolt)):
        im,M=f(); m=Image.new('L',im.size,0); u=im.copy(); t=u.load()
        for v in M:
            m.putpixel(v,255)
            if (v[0]+v[1])%3==0: t[v]=(255,0,200,255)
        im.save(f'epic-wm-{n}.png'); m.save(f'epic-wm-{n}-mask.png'); u.save(f'mk-{n}.png'); T+=[f'epic-wm-{n}.png',f'mk-{n}.png']
    print(grid(T,(2,6,58,82),11,'v1.png',4))
