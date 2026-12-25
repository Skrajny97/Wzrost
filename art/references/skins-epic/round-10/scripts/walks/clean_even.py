# clean_even.py: the picked even walks in the colours of their start frames, outlines cleaned with the project's tools, and where the head lies in every frame
import glob,subprocess,sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/walk','/tmp/claude-0/s/948221237035/scratchpad/skins/art3','/tmp/claude-0/s/948221237035/scratchpad/skins/art2']
from PIL import Image
import walk_clean as wc, clean9 as c9
from bodies import HX,lum,CL
PICK={'bird':('skin-epic-bird-male-even','1117685547'),'glass':('skin-epic-glass-male-even','616788269')}
def place(fr,pts):
    a=fr.load(); best=None
    for dy in range(-6,7):
        for dx in range(-7,8):
            e=0
            for x,y,c in pts:
                q=a[x+dx,y+dy] if 0<=x+dx<128 and 0<=y+dy<128 else CL
                e+=60000 if q[3]<128 else sum((q[i]-c[i])**2 for i in range(3))
            if best is None or e<best[0]: best=(e,dx,dy)
    return best[1:]
def run(who,start=None,head=None,pick=None):
    n,seed=pick or PICK[who]; F=sorted(glob.glob(f'frames/{n}-2026*-{seed}-[1-8].png')); assert len(F)==8; start=start or f'body-{who}.png'
    subprocess.run(['python3','-W','ignore',wc.T+'walk-palette.py',start,*F],check=True,capture_output=True)
    R=[Image.open(f[:-4]+'-clean.png').convert('RGBA') for f in F]; s=Image.open(start).convert('RGBA').load(); P=head or c9.WHO[who][2]; from finish3 import inside
    pts=[(x,y,s[x,y]) for y in range(18 if who=='bird' else 10,128) for x in range(128) if s[x,y][3] and inside(P,x+.5,y+.5)]; D=[place(f,pts) for f in R]
    wc.sheet(R,f's0-{who}.png'); subprocess.run(['python3','-I',wc.T+'walk-outline.py',f's0-{who}.png',f's1-{who}.png'],check=True,capture_output=True)
    subprocess.run(['python3','-I',wc.T+'walk-dark-outline.py',f's1-{who}.png',f's2-{who}.png','--dark-edges'],check=True,capture_output=True)
    im=Image.open(f's2-{who}.png').convert('RGBA')
    for k in range(8): im.crop((128*k,0,128*k+128,128)).save(f'e-{who}-{k+1}.png')
    open(f'place-{who}.txt','w').write(repr(D)); print(who,'head at',D)
if __name__=='__main__':
    for w in sys.argv[1:]: run(w)
