# film.py: the walk and the ride on the game's own road at the game's own speeds (data/animations.json), every pixel of the drawing Z x Z pixels of the film; road and land slide by whole pixels of the film, never of the drawing (DECISIONS, Epickie skórki, 15)
import itertools,json,os,subprocess,sys
from PIL import Image
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../../../../'); A=R+'src/client/art/scenes/'; WALKER,RIDE=28,18       # styles.css: the walker's picture stands 28, the horse's 18 pixels over the bottom of the scene
G=json.load(open(R+'data/animations.json'))['walk']; ROAD,LAND,FPS=G['pathSpeed'],G['landSpeed'],G['walker']['fps']
big=lambda im,s:im.resize((im.width*s,im.height*s),0)
class Film:
    def __init__(s,W,H,Z=10,fps=60,land='windfalls'):
        s.W,s.H,s.Z,s.fps=W,H,Z,fps; l=big(Image.open(f'{A}lands/{land}.png').convert('RGB'),2); s.land=big(l.crop((0,max(0,l.height-H),l.width,l.height)),Z); s.path=big(Image.open(A+'path.png').convert('RGBA'),3*Z)
    def scene(s,t):
        W,H,Z=s.W,s.H,s.Z; b=Image.new('RGB',(W*Z,H*Z)); x=round(t*LAND*Z)%s.land.width
        for o in range(-x,W*Z,s.land.width): b.paste(s.land,(o,H*Z-s.land.height))
        r=round(t*ROAD*Z)%s.path.width
        for o in range(-r,W*Z,s.path.width): b.paste(s.path,(o,H*Z-s.path.height),s.path)
        return b
    def walk(s,F,loops=7,rate=1.0,at=None,t0=0.0):
        F=[big(f,s.Z) for f in F]; x=(s.W//2-64+4) if at is None else at; n=round(8/FPS*loops*s.fps/rate)
        for i in range(n):
            t=t0+i/s.fps*rate; b=s.scene(t); f=F[int(t*FPS+1e-6)%8]; b.paste(f,(x*s.Z,(s.H-WALKER-128)*s.Z),f); yield b
    def ride(s,rider,seconds=6,mount='horse',at=4):
        M=G['mounts'][mount]; sh=Image.open(R+'src/client/'+M['file']).convert('RGBA'); w,h=M['width'],M['height']; r=[]
        for k in range(M['frames']):
            sx,sy=M['seats'][k]; L=Image.new('RGBA',(s.W+80,s.H+80),(0,0,0,0)); ox,oy=(s.W-w)//2+40+at,s.H-RIDE-h+40
            L.alpha_composite(sh.crop((k*w,0,k*w+w,h)),(ox,oy)); L.alpha_composite(rider,(ox+sx-42,oy+sy-67)); r.append(big(L.crop((40,40,40+s.W,40+s.H)),s.Z))
        for i in range(round(seconds*s.fps)):
            t=i/s.fps; b=s.scene(t); f=r[int(t*M['fps']+1e-6)%M['frames']]; b.paste(f,(0,0),f); yield b
    def write(s,out,F,crf=16):
        p=subprocess.Popen(['nice','-n','10','ffmpeg','-y','-loglevel','error','-threads','2','-f','rawvideo','-pix_fmt','rgb24','-s',f'{s.W*s.Z}x{s.H*s.Z}','-r',str(s.fps),'-i','-','-c:v','libx264','-profile:v','high','-pix_fmt','yuv420p','-crf',str(crf),'-preset','medium','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-vf','scale=out_color_matrix=bt709','-movflags','+faststart',out],stdin=subprocess.PIPE); n=0
        for f in F: p.stdin.write(f.tobytes()); n+=1
        p.stdin.close(); assert p.wait()==0; print(os.path.basename(out),(s.W*s.Z,s.H*s.Z),round(n/s.fps,2),'s',os.path.getsize(out)//1024,'kB')
def frames(sheet): o=Image.open(sheet).convert('RGBA'); return [o.crop((128*k,0,128*k+128,128)) for k in range(8)]
def walkfilm(sheet,out,W=136,H=172,Z=8,loops=7,slow=3):
    """seven loops at the pace of the game, then one three times slower, as the accepted films"""
    f=Film(W,H,Z,60); F=frames(sheet); f.write(out,itertools.chain(f.walk(F,loops),f.walk(F,1,rate=1/slow,t0=loops*8/FPS)))
def ridefilm(rider,out,W=136,H=150,Z=8,seconds=8):
    f=Film(W,H,Z,60); f.write(out,f.ride(Image.open(rider).convert('RGBA'),seconds,at=5))
if __name__=='__main__': (walkfilm if sys.argv[1]=='walk' else ridefilm)(*sys.argv[2:4])      # film.py walk <walk.png> <film.mp4>, film.py ride <rider.png> <film.mp4>
