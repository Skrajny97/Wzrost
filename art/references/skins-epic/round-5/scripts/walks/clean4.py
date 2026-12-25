# clean4.py <who>: round four's walks cleaned like the men's: the start frame's colours, the project's outline tools, one drawing of the head in every frame
import glob,subprocess,sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art2','/tmp/claude-0/s/948221237035/scratchpad/skins/art3','/tmp/claude-0/s/948221237035/scratchpad/skins/walk']
from PIL import Image
from finish3 import inside
import walk_clean as wc
T=wc.T; CL=(0,0,0,0)
WHO={'warrior-woman':('skin-epic-warrior-female','929928041',[(66,17),(80,17),(81,29),(78,35),(71,35),(68,31),(66,27)],None),
     'mage-woman':('skin-epic-mage-female','1293471852',[(53,4),(80,4),(80,33),(75,38),(72,38),(70,44),(66,44),(62,38),(57,33),(54,33),(54,20)],(50,82,24)),
     'hunter':('skin-epic-archer-male','836121069',[(61,15.4),(78.4,15.4),(79,24),(78.4,34),(76,38.6),(70.6,38.6),(67,36),(65.4,32),(63.4,29.6),(61,27)],None),
     'shadow':('skin-epic-shadow-male','618633751',[(58,9),(82,9),(82,40),(76,41),(70,41),(66,38),(61,36),(58,31)],(56,84,20))}
fur=lambda c,x,y: y>31 and x<67 and min(c[:3])>90
def head(who):
    s=Image.open(f'start-{who}.png').convert('RGBA'); p=s.load(); poly=WHO[who][2]
    return s,[(x,y,p[x,y]) for y in range(128) for x in range(128) if p[x,y][3] and inside(poly,x+.5,y+.5) and not (who=='shadow' and fur(p[x,y],x,y))]
def place(who,fr,pts,solid):
    a=fr.load(); best=None
    for dy in range(-6,7):
        for dx in range(-8,9):
            e=0
            for x,y,c in solid:
                q=a[x+dx,y+dy] if 0<=x+dx<128 and 0<=y+dy<128 else CL
                e+=60000 if not q[3] else sum((q[i]-c[i])**2 for i in range(3))
            if best is None or e<best[0]: best=(e,dx,dy)
    return best[1:]
def lay(who,f,pts,d):
    p=f.load(); dx,dy=d; top=WHO[who][3]
    if top:                       # crown or antennae: the old ones go first
        for y in range(0,top[2]+dy):
            for x in range(top[0]+dx,top[1]+dx):
                if 0<=x<128: p[x,y]=CL
    for x,y,c in pts:
        if 0<=x+dx<128 and 0<=y+dy<128: p[x+dx,y+dy]=c
def run(who):
    name,part,_,_=WHO[who]; F=sorted(glob.glob(f'frames/{name}-*{part}-[1-8].png')); assert len(F)==8
    subprocess.run(['python3','-W','ignore',T+'walk-palette.py',f'start-{who}.png',*F],check=True,capture_output=True)
    R=[Image.open(f[:-4]+'-clean.png').convert('RGBA') for f in F]; s,pts=head(who); mid=[q for q in pts if q[1]>=20]
    D=[place(who,f,pts,mid) for f in R]; print(who,'head',D)
    for f,d in zip(R,D): lay(who,f,pts,d)
    print('specks',wc.specks(R),'colours',wc.sheet(R,f's0-{who}.png'))
    subprocess.run(['python3','-I',T+'walk-outline.py',f's0-{who}.png',f's1-{who}.png'],check=True,capture_output=True)
    subprocess.run(['python3','-I',T+'walk-dark-outline.py',f's1-{who}.png',f'out-{who}.png','--dark-edges'],check=True,capture_output=True)
    im=Image.open(f'out-{who}.png').convert('RGBA'); R=[im.crop((128*k,0,128*k+128,128)) for k in range(8)]
    for k,(f,d) in enumerate(zip(R,D)): lay(who,f,pts,d); f.save(f'f-{who}-{k+1}.png')
    print('boxes',[f.getbbox() for f in R]); open(f'place-{who}.txt','w').write(repr(D))
if __name__=='__main__':
    for w in sys.argv[1:]: run(w)
