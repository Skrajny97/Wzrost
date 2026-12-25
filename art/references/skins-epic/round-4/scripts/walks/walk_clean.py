# walk_clean.py <warrior|mage> <run id part>: the frames in the start frame's colours, the face (and the crown) of the start frame laid on every frame
# at the head's place, then one sheet of 8 x 128, its outline cleaned with the project's tools. Writes out-<who>.png and says where the head goes.
import glob,os,subprocess,sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art2','/tmp/claude-0/s/948221237035/scratchpad/skins/art3']
from PIL import Image
from finish3 import inside
T='/tmp/claude-0/s/948221237035/scratchpad/invwt/tools/'
HEAD={'warrior':[(68,21),(77,21),(80,24),(80,35),(74,37),(70,34),(68,31)],
      'mage':[(53,4),(80,4),(80,33),(76,38),(69,38),(66,35),(63,33),(62,29),(59,26),(54,22)]}
def frames(who,part):
    F=sorted(glob.glob(f'frames/skin-epic-{who}-male-*{part}-[1-8].png')); assert len(F)==8,F
    subprocess.run(['python3','-W','ignore',T+'walk-palette.py',f'start-{who}.png',*F],check=True,capture_output=True)
    return [Image.open(f[:-4]+'-clean.png').convert('RGBA') for f in F]
def offset(start,fr,poly):
    s=start.load(); a=fr.load(); pts=[(x,y,s[x,y]) for y in range(128) for x in range(128) if s[x,y][3] and inside(poly,x+.5,y+.5)]
    best=None
    for dy in range(-6,7):
        for dx in range(-14,15):
            e=0
            for x,y,c in pts:
                X,Y=x+dx,y+dy
                q=a[X,Y] if 0<=X<128 and 0<=Y<128 else (0,0,0,0)
                e+=60000 if not q[3] else sum((q[i]-c[i])**2 for i in range(3))
            if best is None or e<best[0]: best=(e,dx,dy)
    return best[1:],pts
def lay(who,F):
    start=Image.open(f'start-{who}.png').convert('RGBA'); out=[]
    for k,fr in enumerate(F):
        (dx,dy),pts=offset(start,fr,HEAD[who]); p=fr.load(); out.append((dx,dy))
        if who=='mage':           # the old crown goes first, so no spike stands twice
            for y in range(0,24+dy):
                for x in range(50+dx,82+dx):
                    if 0<=x<128 and y>=0: p[x,y]=(0,0,0,0)
        for x,y,c in pts:
            if 0<=x+dx<128 and 0<=y+dy<128: p[x+dx,y+dy]=c
        if who=='mage':           # hair under the crown's rim, where the old one was wiped
            s=start.load()
            for y in range(17,25):
                for x in range(56,78):
                    if s[x,y][3] and not p[x+dx,y+dy][3]: p[x+dx,y+dy]=s[x,y]
    return out
def sheet(F,name):
    cols=sorted({f.getpixel((x,y))[:3] for f in F for y in range(128) for x in range(128) if f.getpixel((x,y))[3]}); assert len(cols)<256,len(cols)
    idx={c:i+1 for i,c in enumerate(cols)}; S=Image.new('P',(1024,128),0); S.putpalette([0,0,0]+[v for c in cols for v in c]+[0]*(3*(255-len(cols)))); q=S.load()
    for k,f in enumerate(F):
        p=f.load()
        for y in range(128):
            for x in range(128):
                if p[x,y][3]: q[k*128+x,y]=idx[p[x,y][:3]]
    S.save(name,transparency=0); return len(cols)
def specks(F,least=4):
    """Little islands that touch nothing go."""
    n=0
    for f in F:
        p=f.load(); seen=set()
        for y0 in range(128):
            for x0 in range(128):
                if (x0,y0) in seen or not p[x0,y0][3]: continue
                g,todo=[],[(x0,y0)]; seen.add((x0,y0))
                while todo:
                    x,y=todo.pop(); g.append((x,y))
                    for a in (-1,0,1):
                        for b in (-1,0,1):
                            q=(x+a,y+b)
                            if 0<=q[0]<128 and 0<=q[1]<128 and q not in seen and p[q][3]: seen.add(q); todo.append(q)
                if len(g)<least:
                    n+=len(g)
                    for q in g: p[q]=(0,0,0,0)
    return n
def run(who,part,fix=None):
    F=frames(who,part); place=lay(who,F); print('head',place); print('specks',specks(F))
    if fix: fix(F)
    print('colours',sheet(F,f's0-{who}.png'))
    print(subprocess.run(['python3','-I',T+'walk-outline.py',f's0-{who}.png',f's1-{who}.png'],capture_output=True,text=True).stdout.strip()[-300:])
    print(subprocess.run(['python3','-I',T+'walk-dark-outline.py',f's1-{who}.png',f'out-{who}.png','--dark-edges'],capture_output=True,text=True).stdout.strip()[-300:])
    im=Image.open(f'out-{who}.png').convert('RGBA'); R=[im.crop((128*k,0,128*k+128,128)) for k in range(8)]
    if who=='mage':               # the crown is light: it keeps its bright edge, without the black line the tools draw round everything
        s=Image.open('start-mage.png').convert('RGBA').load(); H=place
        for f,(dx,dy) in zip(R,H):
            p=f.load()
            for y in range(0,24+dy):
                for x in range(48+dx,84+dx):
                    if 0<=x<128 and y>=0: p[x,y]=(0,0,0,0)
            for y in range(0,25):
                for x in range(48,84):
                    if s[x,y][3] and 0<=y+dy<128: p[x+dx,y+dy]=s[x,y]
    for k,f in enumerate(R): f.save(f'f-{who}-{k+1}.png')
    return R
if __name__=='__main__': run(sys.argv[1],sys.argv[2])
