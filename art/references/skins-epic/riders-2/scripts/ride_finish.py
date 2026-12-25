# finish.py: the fitted Duch Gór riders finished: capes that end above the foot, stone hands, short reins, the walk's own skin colours and the iris in the walk's blue; nothing else of the faces is touched
import json,sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art3','/tmp/claude-0/s/948221237035/scratchpad/skins/even']
from PIL import Image
from finish3 import inside
import bakefn as B
import film10 as f
from fit import fit,H,CL,lum,N4,N8
OUT='/tmp/claude-0/s/948221237035/scratchpad/skins/jezdzcy2/'; HX=lambda c:'%02x%02x%02x'%c[:3]
poly=lambda P:{(x,y) for y in range(104) for x in range(96) if inside(P,x+.5,y+.5)}
SKIN={'e5ad90':'eab087','dfa17e':'eab087','dba989':'eab087','d2a286':'cb8e71','bf8f73':'cb8e71','bd8773':'cb8e71','a97862':'b27460','916a5a':'b27460','b17c67':'b27460','a8816e':'b27460','a76f5e':'b27460','927464':'97653f','af8d7d':'b27460','765742':'6d4939','614b3e':'6d4939','821c1a':'a81e2a','95493c':'c83a46'}
R={
 'd-male-3':dict(name='duch-gor-on-1',face=(31,27,43,38),iris={(39,32):'f2fbfc',(40,32):'4fb4ea'},cape=([(13,45),(31,45),(31,47),(24.9,50),(24.9,62),(23,64),(24,71),(30.8,75.6),(32,93),(26,98),(2,98),(2,90),(9,80),(12.6,66),(15,55),(15,46)],45,.80),fist=[(51.9,47),(58,47),(58,59),(51.9,59)],reins=(57,55)),
 'd-male-1':dict(name='duch-gor-on-2',face=(33,27,45,39),iris={(40,32):'f2fbfc',(41,32):'4fb4ea',(42,32):'1c4a7a'},cape=([(17,46),(31,46),(31,49),(28.9,52),(28.9,62),(26.9,64),(28,71),(32,76),(33,90),(25,96),(4,96),(4,90),(12,82),(16,66),(17.6,56),(18.8,48)],46,.82),fist=[(51.9,49),(60,49),(60,61),(51.9,61)],reins=(58,57)),
 'd-female-3':dict(name='duch-gor-ona-1',face=(39,26,49,38),iris={(45,31):'f2fbfc',(46,31):'2f9fe8'},cape=([(26,45),(33.5,45),(34.5,50),(34.5,62),(33.9,68),(36,70),(39,78),(39,88),(31,94),(15,94),(15,84),(20,74),(24,58),(26.8,46)],45,.87),fist=None,reins=None,cut=57),
 'd-female-1':dict(name='duch-gor-ona-2',face=(40,27,50,38),iris={(46,31):'f2fbfc',(47,31):'2f9fe8'},cape=([(24,45),(33,45),(34,49),(34,60),(32,66),(33,70),(37,76),(38,88),(29,94),(14,94),(14,86),(18,76),(23,58),(25,46)],45,.87),fist=None,reins=None,cut=58),
}
def cape(im,P,top,s):
    """The cape alone a little shorter: rows of its falling water go, spread over its whole length; the body stays in front."""
    p=im.load(); S={v:p[v] for v in poly(P) if p[v][3]}; c=Image.new('RGBA',im.size,CL); q=c.load()
    for v,k in S.items(): q[v]=k; p[v]=CL
    g,_=B.scale_lines(B.grid(c),top,s,[[1.0]*96 for _ in range(104)])
    for y in range(104):
        for x in range(96):
            if g[y][x][3] and not p[x,y][3]: p[x,y]=g[y][x]
def finish(n):
    F=R[n]; im=fit(n); p=im.load(); cape(im,*F['cape']); x0,y0,x1,y1=F['face']
    for y in range(y0,y1+1):
        for x in range(x0,x1+1):
            if p[x,y][3] and HX(p[x,y]) in SKIN: p[x,y]=H(SKIN[HX(p[x,y])])
    for v,h in F['iris'].items(): p[v]=H(h)
    if F['fist']:
        for v in poly(F['fist']):
            c=p[v]
            if c[3] and c[0]>=c[2]+4 and lum(c)>24: l=lum(c); p[v]=H('7896a8' if l>98 else '556b7c' if l>74 else '3c4f62' if l>48 else '1f2e39')
    if F['reins']:
        x,y=F['reins']
        for i,(a,b) in enumerate(((0,0),(1,0),(2,0),(3,1),(4,1),(5,2),(-1,2),(0,2),(1,3),(2,3),(3,4),(4,4),(5,5))):
            if not p[x+a,y+b][3]: p[x+a,y+b]=H(('6b4430','4a2d1f')[i%2])
    if F.get('cut'):                               # reins no longer than the other riders' own
        for y in range(48,70):
            for x in range(F['cut']+8,96): p[x,y]=CL
    return im
def horse(im,k=0):
    M=f.G['mounts']['horse']; sh=Image.open(f.S+'skins/walk/horse.png').convert('RGBA'); w,h=M['width'],M['height']; sx,sy=M['seats'][k]; L=Image.new('RGBA',(w+40,h+60),CL); L.alpha_composite(sh.crop((k*w,0,k*w+w,h)),(20,50)); L.alpha_composite(im,(20+sx-42,50+sy-67)); return L.crop(L.getchannel('A').getbbox())
if __name__=='__main__':
    z=8; bg=(40,48,34,255); N=list(R); W=Image.new('RGB',(len(N)*(96*z+6),104*z),(90,90,90))
    for i,n in enumerate(N):
        im=finish(n); im.save(f'r-{n}.png'); g=Image.new('RGBA',im.size,bg); g.alpha_composite(im); W.paste(g.convert('RGB').resize((96*z,104*z),0),(i*(96*z+6),0)); print(n,im.getchannel('A').getbbox())
    W.save('v1.png')
    z=4; H4=[horse(Image.open(f'r-{n}.png').convert('RGBA'),k) for n in N for k in (0,)]; w=max(h.width for h in H4); h=max(h.height for h in H4); W=Image.new('RGB',(len(H4)*(w*z+6),h*z),(26,33,20))
    for i,a in enumerate(H4): g=Image.new('RGBA',(w,h),(26,33,20,255)); g.alpha_composite(a,(0,h-a.height)); W.paste(g.convert('RGB').resize((w*z,h*z),0),(i*(w*z+6),0))
    W.save('v2.png'); print(W.size)
