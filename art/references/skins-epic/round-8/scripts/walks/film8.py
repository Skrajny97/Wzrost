# film8.py: the moth woman walking and riding on the game's own road, 1360 x 1520 (170 x 190 pixels of the game, each 8 x 8 on the screen), four seconds each
import json,subprocess,sys
from PIL import Image
S='/tmp/claude-0/s/948221237035/scratchpad/'; A=S+'invwt/src/client/art/scenes/'; W,H,Z=170,190,8; GROUND=153
FF=subprocess.run("python3 -c 'import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())' 2>/dev/null || command -v ffmpeg",shell=True,capture_output=True,text=True).stdout.strip().split('\n')[-1]
land=Image.open(A+'lands/windfalls.png').convert('RGB'); land=land.resize((768,192),0); path=Image.open(A+'path.png').convert('RGBA').resize((192,48),0)
def scene(far,near):
    """The land behind goes past slowly, the road under the feet at their own speed."""
    b=Image.new('RGB',(W,H)); w=land.width; x=int(far)%w; y=land.height-H if land.height>H else 0
    for o in (0,w): b.paste(land,(o-x,-y))
    r=int(near)%path.width; top=H-path.height
    for o in range(-r,W,path.width): b.paste(path,(o,top),path)
    return b
def frames(figures,horse):
    out=[]; M=json.loads(subprocess.run(['git','-C',S+'invwt','show','origin/ccr-4b1a11f5-e89xyi:data/animations.json'],capture_output=True,text=True).stdout)['walk']['mounts']['horse']
    for n in range(96):                          # the walk: eight pictures a second
        b=scene(n*2.35/3,n*2.35).convert('RGBA'); f=figures[(n//3)%8]; b.alpha_composite(f,(W//2-64+6,GROUND-123)); out.append(b.convert('RGB'))
    if horse is not None:
        sh=Image.open(S+'skins/walk/horse.png').convert('RGBA'); w,h=M['width'],M['height']; step=24/M['fps']
        for n in range(96):
            k=int(n/step)%M['frames']; sx,sy=M['seats'][k]; b=scene(96*2.35/3+n*94/24/3,96*2.35+n*94/24).convert('RGBA'); layer=Image.new('RGBA',(W+80,H+80),(0,0,0,0)); ox,oy=(W-w)//2+40+4,GROUND-114+40
            layer.alpha_composite(sh.crop((k*w,0,k*w+w,h)),(ox,oy)); layer.alpha_composite(horse,(ox+sx-42,oy+sy-67)); b.alpha_composite(layer.crop((40,40,40+W,40+H))); out.append(b.convert('RGB'))
    return out
def write(path_,F,fps=24):
    p=subprocess.Popen([FF,'-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W*Z}x{H*Z}','-r',str(fps),'-i','-','-c:v','libx264','-profile:v','high','-pix_fmt','yuv420p','-crf','16','-preset','slow','-movflags','+faststart',path_],stdin=subprocess.PIPE)
    for f in F: p.stdin.write(f.resize((W*Z,H*Z),0).tobytes())
    p.stdin.close(); assert p.wait()==0; print(path_.split('/')[-1],(W*Z,H*Z),len(F)/fps,'s')
if __name__=='__main__':
    G=[Image.open(f'h-moth-{k}.png').convert('RGBA') for k in range(1,9)]
    for n in (1,2):
        F=frames(G,Image.open(f'rider-moth{n}.png').convert('RGBA')); write(f'{S}skins/ruch/cma-kobieta-chod-i-jazda-{n}.mp4',F)
        if n==1: V=[F[k] for k in (0,9,18)]
        V+=[F[k] for k in (100,110)]
    s=Image.new('RGB',(len(V)*(W*3+6),H*3))
    for i,v in enumerate(V): s.paste(v.resize((W*3,H*3),0),(i*(W*3+6),0))
    s.save('v8film.png'); print(s.size)
