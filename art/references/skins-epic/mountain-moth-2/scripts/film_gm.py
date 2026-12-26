# film_gm.py <walk prefix> <name> [out dir]: the film for the author like Gniew's (film12.py): the game's own road at the game's own speeds, seven loops, then one three times slower; 60 pictures a second; and a cover in a frame where both legs show
import sys
# film10.py: art/references/skins-epic/round-11/scripts/walks/film10.py; put its folder on the path
from PIL import Image
import film10 as f
def film(walk,fps,loops=7,slow=3):
    F=[f.big(q,f.Z) for q in walk]; one=8/f.FPS; n=round(one*loops*fps); m=round(one*slow*fps)
    for i in range(n+m):
        t=i/fps if i<n else one*loops+(i-n)/fps/slow; b=f.scene(t); g=F[int(t*f.FPS+1e-6)%8]; b.paste(g,((f.W//2-64+6)*f.Z,(f.H-f.WALKER-128)*f.Z),g); yield b
if __name__=='__main__':
    pre,name=sys.argv[1:3]; k0=int(sys.argv[3]) if len(sys.argv)>3 else 1; O='out/'
    walk=[Image.open(f'{pre}-{k}.png').convert('RGBA') for k in range(1,9)]; f.write(f'{O}{name}-chod.mp4',film(walk,60),60)
    b=f.scene((k0-1)/f.FPS); g=f.big(walk[k0-1],f.Z); b.paste(g,((f.W//2-64+6)*f.Z,(f.H-f.WALKER-128)*f.Z),g); b.save(f'{O}{name}-plakat.png',optimize=True); print('cover, frame',k0)
