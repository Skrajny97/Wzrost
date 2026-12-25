# clean9.py <who>: the walks of round nine cleaned like the others: the start frame's colours, the project's outline tools, one drawing of the head (with crest or crown) in every frame
import glob,subprocess,sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art2','/tmp/claude-0/s/948221237035/scratchpad/skins/art3','/tmp/claude-0/s/948221237035/scratchpad/skins/walk']
from PIL import Image
from finish3 import inside
import walk_clean as wc
T=wc.T; CL=(0,0,0,0); N8=[(a,b) for a in (-1,0,1) for b in (-1,0,1) if a or b]
WHO={'bird':('skin-epic-bird-male','935821832',[(33,30),(44,10),(58,8),(72,10),(79,20),(83,27),(83,36),(77.4,36),(76,39.4),(70,39.4),(66.4,36),(63.4,33),(57,28.6),(53,31),(49.4,37),(46.6,43),(44,49),(32,49)]),
     'glass':('skin-epic-glass-male','660332805',[(50,2),(84,2),(84,34),(77,37.4),(68,37.4),(66,34),(62.6,32),(56,31.4),(51,27)]),
     'glassb':('skin-epic-glass-male','1587141764',[(50,2),(84,2),(84,34),(77,37.4),(68,37.4),(66,34),(62.6,32),(56,31.4),(51,27)])}
def head(who):
    s=Image.open(f'start-{who}.png').convert('RGBA'); p=s.load(); poly=WHO[who][2]
    return [(x,y,p[x,y]) for y in range(128) for x in range(128) if p[x,y][3] and inside(poly,x+.5,y+.5)]
def place(fr,pts):
    a=fr.load(); best=None
    for dy in range(-6,7):
        for dx in range(-8,9):
            e=0
            for x,y,c in pts:
                q=a[x+dx,y+dy] if 0<=x+dx<128 and 0<=y+dy<128 else CL
                e+=60000 if not q[3] else sum((q[i]-c[i])**2 for i in range(3))
            if best is None or e<best[0]: best=(e,dx,dy)
    return best[1:]
def lay(who,f,pts,d,wipe=True):
    p=f.load(); dx,dy=d; new={(x+dx,y+dy) for x,y,_ in pts}; poly=WHO[who][2]
    if wipe:                      # the drawn head goes first, with the blurred pixels round it
        for y in range(0,50):
            for x in range(20,92):
                X,Y=x+dx,y+dy
                if 0<=X<128 and 0<=Y<128 and p[X,Y][3] and any(inside(poly,x+.5+a,y+.5+b) for a,b in ((0,0),(2,0),(-2,0),(0,2),(0,-2))) and not keep(who,x,y): p[X,Y]=CL
    for x,y,c in pts:
        if 0<=x+dx<128 and 0<=y+dy<128: p[x+dx,y+dy]=c
def keep(who,x,y):
    """What of the figure lies right under the head and stays: mantle, collar, shoulder plate."""
    if who=='bird': return y>=36 and x>=48 or y>=33 and x>=61 and x<=70 and not (x>67 and y<38)
    return y>=32 and x<66 or y>=37
def run(who):
    name,part,_=WHO[who]; F=sorted(glob.glob(f'frames/{name}-2026*{part}*-[1-8].png')); assert len(F)==8,len(F)
    subprocess.run(['python3','-W','ignore',T+'walk-palette.py',f'start-{who}.png',*F],check=True,capture_output=True)
    R=[Image.open(f[:-4]+'-clean.png').convert('RGBA') for f in F]; pts=head(who); mid=[q for q in pts if q[1]>=20]
    D=[place(f,mid) for f in R]; print(who,'head',D)
    for f,d in zip(R,D): lay(who,f,pts,d)
    print('specks',wc.specks(R),'colours',wc.sheet(R,f's0-{who}.png'))
    subprocess.run(['python3','-I',T+'walk-outline.py',f's0-{who}.png',f's1-{who}.png'],check=True,capture_output=True)
    subprocess.run(['python3','-I',T+'walk-dark-outline.py',f's1-{who}.png',f'out-{who}.png','--dark-edges'],check=True,capture_output=True)
    im=Image.open(f'out-{who}.png').convert('RGBA'); R=[im.crop((128*k,0,128*k+128,128)) for k in range(8)]
    for k,(f,d) in enumerate(zip(R,D)): lay(who,f,pts,d); f.save(f'f-{who}-{k+1}.png')
    print('boxes',[f.getbbox() for f in R]); open(f'place-{who}.txt','w').write(repr(D))
if __name__=='__main__':
    for w in sys.argv[1:]: run(w)
