# film10.py <who> …: walk, then ride, on the game's own road at the game's own speeds, 1360 x 1520 (170 x 190 pixels of the game, each 8 x 8 on the screen).
# The scene is drawn already enlarged and slides by screen pixels: the road 94 and the land 30 pixels of the game a second, so 31.33 and 10 screen pixels in every picture of a 24 a second film, never 16, 16, 24.
import json,os,subprocess,sys
from PIL import Image
S='/tmp/claude-0/s/948221237035/scratchpad/'; A=S+'invwt/src/client/art/scenes/'; W,H,Z=170,190,8; WALKER,RIDE=28,18      # styles.css: the walker's picture stands 28, the horse's 18 pixels over the bottom of the scene
FF=subprocess.run("python3 -c 'import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())' 2>/dev/null || command -v ffmpeg",shell=True,capture_output=True,text=True).stdout.strip().split('\n')[-1]
G=json.loads(subprocess.run(['git','-C',S+'invwt','show','origin/ccr-4b1a11f5-e89xyi:data/animations.json'],capture_output=True,text=True).stdout)['walk']; ROAD,LAND,FPS=G['pathSpeed'],G['landSpeed'],G['walker']['fps']
big=lambda im,s:im.resize((im.width*s,im.height*s),0)
land=big(Image.open(A+'lands/windfalls.png').convert('RGB'),2); land=big(land.crop((0,max(0,land.height-H),land.width,land.height)),Z)      # scenes.js: the land at twice, the road at three times its size
path=big(Image.open(A+'path.png').convert('RGBA'),3*Z)
def scene(t):
    b=Image.new('RGB',(W*Z,H*Z)); x=round(t*LAND*Z)%land.width
    for o in (0,land.width): b.paste(land,(o-x,H*Z-land.height))
    r=round(t*ROAD*Z)%path.width
    for o in range(-r,W*Z,path.width): b.paste(path,(o,H*Z-path.height),path)
    return b
def film(walk,rider,fps=24,seconds=(4,4),slow=1):
    """walk: eight pictures; rider: 96 x 104 on the game's horse."""
    F=[big(f,Z) for f in walk]; n=0
    for i in range(int(seconds[0]*fps*slow)):
        t=i/fps/slow; b=scene(t); f=F[int(t*FPS+1e-6)%8]; b.paste(f,((W//2-64+6)*Z,(H-WALKER-128)*Z),f); yield b
    if rider is None: return
    M=G['mounts']['horse']; sh=Image.open(S+'skins/walk/horse.png').convert('RGBA'); w,h=M['width'],M['height']; R=[]
    for k in range(M['frames']):
        sx,sy=M['seats'][k]; L=Image.new('RGBA',(W+80,H+80),(0,0,0,0)); ox,oy=(W-w)//2+40+4,H-RIDE-h+40
        L.alpha_composite(sh.crop((k*w,0,k*w+w,h)),(ox,oy)); L.alpha_composite(rider,(ox+sx-42,oy+sy-67)); R.append(big(L.crop((40,40,40+W,40+H)),Z))
    for i in range(int(seconds[1]*fps*slow)):
        t=i/fps/slow; b=scene(seconds[0]+t); f=R[int(t*M['fps']+1e-6)%M['frames']]; b.paste(f,(0,0),f); yield b
def write(out,F,fps=24):
    p=subprocess.Popen(['nice',FF,'-y','-loglevel','error','-threads','2','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W*Z}x{H*Z}','-r',str(fps),'-i','-','-c:v','libx264','-profile:v','high','-pix_fmt','yuv420p','-crf','16','-preset','medium','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-vf','scale=out_color_matrix=bt709','-movflags','+faststart',out],stdin=subprocess.PIPE); n=0
    for f in F: p.stdin.write(f.tobytes()); n+=1
    p.stdin.close(); assert p.wait()==0; print(out.split('/')[-1],(W*Z,H*Z),n/fps,'s',os.path.getsize(out)//1024,'kB')
MEN={'bird':('ptak-z-wyraju-mezczyzna','../walk/rider-bird2.png'),'glass':('zywy-witraz-mezczyzna','../walk/rider-glass2.png')}
if __name__=='__main__':
    print('road',ROAD,'land',LAND,'walk',FPS,'a second; road per film picture',ROAD*Z/24,'land',LAND*Z/24)
    for who in sys.argv[1:]:
        name,r=MEN[who]; walk=[Image.open(f'g-{who}-{k}.png').convert('RGBA') for k in range(1,9)]; rider=Image.open(r).convert('RGBA'); out=f'{S}skins/ruch/{name}-chod-i-jazda'
        write(out+'.mp4',film(walk,rider))
        next(film(walk,None)).save(out+'.png',optimize=True)
