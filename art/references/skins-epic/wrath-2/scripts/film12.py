# film12.py: the two new walks as films for the review page, on the game's own road at the game's own speeds: seven loops as in the game, then one three times slower; 60 pictures a second; and the first picture as the poster
import sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/even']
from PIL import Image
import film10 as f
O='/tmp/claude-0/s/948221237035/scratchpad/skins/gniew-nowy/'
def film(walk,fps,loops=7,slow=3):
    F=[f.big(q,f.Z) for q in walk]; one=8/f.FPS; n=round(one*loops*fps); m=round(one*slow*fps)
    for i in range(n+m):
        t=i/fps if i<n else one*loops+(i-n)/fps/slow; b=f.scene(t); g=F[int(t*f.FPS+1e-6)%8]; b.paste(g,((f.W//2-64+6)*f.Z,(f.H-f.WALKER-128)*f.Z),g); yield b
if __name__=='__main__':
    for d in sys.argv[1:]:
        walk=[Image.open(f'w-{d}-{k}.png').convert('RGBA') for k in range(1,9)]; f.write(f'{O}gniew-niebios-on-{d}-chod.mp4',film(walk,60),60); next(film(walk,60)).save(f'{O}gniew-niebios-on-{d}-plakat.png',optimize=True)
