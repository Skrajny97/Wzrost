# film.py: walk and ride on the game's own road at the game's own speeds, every pixel of the game 8 x 8 on the film
import json,os,subprocess,sys
from PIL import Image
R='../../../../'; A=R+'src/client/art/scenes/'; Z=8; WALKER,RIDE=28,18; FPSF=48
G=json.load(open(R+'data/animations.json'))['walk']; ROAD,LAND,FPS=G['pathSpeed'],G['landSpeed'],G['walker']['fps']
big=lambda im,s:im.resize((im.width*s,im.height*s),0)
class Film:
    def __init__(s,W,H):
        s.W,s.H=W,H; land=big(Image.open(A+'lands/windfalls.png').convert('RGB'),2); s.land=big(land.crop((0,max(0,land.height-H),land.width,land.height)),Z); s.path=big(Image.open(A+'path.png').convert('RGBA'),3*Z)
    def scene(s,t):
        b=Image.new('RGB',(s.W*Z,s.H*Z)); x=round(t*LAND*Z)%s.land.width
        for o in (0,s.land.width): b.paste(s.land,(o-x,s.H*Z-s.land.height))
        r=round(t*ROAD*Z)%s.path.width
        for o in range(-r,s.W*Z,s.path.width): b.paste(s.path,(o,s.H*Z-s.path.height),s.path)
        return b
    def walk(s,F,loops=6,slow=1,at=None,rate=1.0):
        F=[big(f,Z) for f in F]; n=round(8/FPS*loops*FPSF); x=(s.W//2-64+6) if at is None else at
        for i in range(n):
            t=i/FPSF*rate; b=s.scene(t); f=F[int(t*FPS+1e-6)%8]; b.paste(f,(x*Z,(s.H-WALKER-128)*Z),f); yield b
    def ride(s,rider,seconds=6,mount='horse',still=False):
        M=G['mounts'][mount]; sh=Image.open(R+'src/client/'+M['file']).convert('RGBA'); w,h=M['width'],M['height']; r=[]
        for k in range(M['frames']):
            sx,sy=M['seats'][k]; L=Image.new('RGBA',(s.W+80,s.H+80),(0,0,0,0)); ox,oy=(s.W-w)//2+40+4,s.H-RIDE-h+40
            L.alpha_composite(sh.crop((k*w,0,k*w+w,h)),(ox,oy)); L.alpha_composite(rider,(ox+sx-42,oy+sy-67)); r.append(big(L.crop((40,40,40+s.W,40+s.H)),Z))
        for i in range(1 if still else round(seconds*FPSF)):
            t=i/FPSF; b=s.scene(t); f=r[int(t*M['fps']+1e-6)%M['frames']]; b.paste(f,(0,0),f); yield b
    def write(s,out,F):
        p=subprocess.Popen(['nice','ffmpeg','-y','-loglevel','error','-threads','2','-f','rawvideo','-pix_fmt','rgb24','-s',f'{s.W*Z}x{s.H*Z}','-r',str(FPSF),'-i','-','-c:v','libx264','-profile:v','high','-pix_fmt','yuv420p','-crf','16','-preset','medium','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-vf','scale=out_color_matrix=bt709','-movflags','+faststart',out],stdin=subprocess.PIPE); n=0
        for f in F: p.stdin.write(f.tobytes()); n+=1
        p.stdin.close(); assert p.wait()==0; print(os.path.basename(out),(s.W*Z,s.H*Z),n/FPSF,'s',os.path.getsize(out)//1024,'kB')
def frames(pre): return [Image.open(f'{pre}{k}.png').convert('RGBA') for k in range(1,9)]
def contact(F,out,f=None,z=4):
    """the eight frames standing on the game's road, for my own eyes"""
    f=f or Film(120,128+WALKER-10); o=Image.new('RGB',(4*(f.W*z+6),2*(f.H*z+6)))
    for k,im in enumerate(F):
        b=f.scene(k/FPS); g=big(im,Z); b.paste(g,((f.W//2-64+6)*Z,(f.H-WALKER-128)*Z),g); o.paste(b.resize((f.W*z,f.H*z),0),((k%4)*(f.W*z+6),(k//4)*(f.H*z+6)))
    o.save(out); return o.size
if __name__=='__main__':
    print(contact(frames(sys.argv[1]),sys.argv[2]))
