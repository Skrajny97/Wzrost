# film.py <frames prefix> <out name> [poster frame]: seven loops at the game's speed, then one three times slower, on the game's own road, 1360 x 1520, 60 pictures a second; the poster; the sheet of eight frames
import sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/even']
from PIL import Image
import film10 as f
O='/tmp/claude-0/s/948221237035/scratchpad/skins/reszta-bw/out/'
def film(walk,fps,loops=7,slow=3):
    F=[f.big(q,f.Z) for q in walk]; one=8/f.FPS; n=round(one*loops*fps); m=round(one*slow*fps)
    for i in range(n+m):
        t=i/fps if i<n else one*loops+(i-n)/fps/slow; b=f.scene(t); g=F[int(t*f.FPS+1e-6)%8]; b.paste(g,((f.W//2-64+6)*f.Z,(f.H-f.WALKER-128)*f.Z),g); yield b
def poster(walk,k):
    b=f.scene(k/f.FPS); g=f.big(walk[k],f.Z); b.paste(g,((f.W//2-64+6)*f.Z,(f.H-f.WALKER-128)*f.Z),g); return b
if __name__=='__main__':
    pre,name=sys.argv[1:3]; k=int(sys.argv[3]) if len(sys.argv)>3 else 4; walk=[Image.open(f'{pre}{i}.png').convert('RGBA') for i in range(1,9)]
    s=Image.new('RGBA',(1024,128),(0,0,0,0))
    for i,w in enumerate(walk): s.paste(w,(128*i,0))
    s.save(f'{O}{name}-chod-gra.png',optimize=True); poster(walk,k).save(f'{O}{name}-plakat.png',optimize=True)
    if '--still' not in sys.argv: f.write(f'{O}{name}-chod.mp4',film(walk,60),60)
