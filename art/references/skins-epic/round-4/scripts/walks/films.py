# films.py: the walks (game's tempo, then one slow loop) and the riders in the saddle of the game's horse, as MP4 for the author; pixels are equal squares
import json,subprocess,sys
from PIL import Image, ImageDraw
S='/tmp/claude-0/s/948221237035/scratchpad/'; OUT=S+'skins/ruch/'; BG=(26,33,20)
FF=subprocess.run("python3 -c 'import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())' 2>/dev/null || command -v ffmpeg",shell=True,capture_output=True,text=True).stdout.strip().split('\n')[-1]
def write(name,frames,fps):
    w,h=frames[0].size; p=subprocess.Popen([FF,'-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{w}x{h}','-r',str(fps),'-i','-','-c:v','libx264','-profile:v','high','-pix_fmt','yuv420p','-crf','14','-preset','slow','-movflags','+faststart',OUT+name],stdin=subprocess.PIPE)
    for f in frames: p.stdin.write(f.tobytes())
    p.stdin.close(); assert p.wait()==0; print(name,(w,h),len(frames)/fps,'s')
def ground(im,y,shift,step=24):
    d=ImageDraw.Draw(im); d.line([(0,y),(im.width,y)],fill=(58,66,44))
    for x in range(-step+int(-shift)%step,im.width,step): d.line([(x,y+2),(x+5,y+2)],fill=(74,82,56))
def walk(who,name,z=4,fps=24,loops=7):
    F=[Image.open(f'{S}skins/walk/g-{who}-{k}.png').convert('RGBA') for k in range(1,9)]; out=[]
    def pic(k,t):
        b=Image.new('RGBA',(128,132),(*BG,255)); ground(b,123,t); b.alpha_composite(F[k]); return b.convert('RGB').resize((128*z,132*z),0)
    for n in range(loops*24): out.append(pic((n//3)%8,n*2.35))          # 8 pictures a second; the road at the speed of the standing foot
    for n in range(8*9): out.append(pic((n//9)%8,loops*24*2.35+n*2.35/3))    # one loop three times slower
    write(name,out,fps)
def ride(which,name,z=4,loops=6):
    M=json.loads(subprocess.run(['git','-C',S+'invwt','show','origin/ccr-4b1a11f5-e89xyi:data/animations.json'],capture_output=True,text=True).stdout)['walk']['mounts']['horse']
    sh=Image.open(S+'skins/walk/horse.png').convert('RGBA'); w,h=M['width'],M['height']; r=Image.open(f'{S}skins/walk/rider-{which}.png').convert('RGBA'); out=[]; W,H=w+20,h+42; oy=36
    P=[]
    for k in range(M['frames']):
        sx,sy=M['seats'][k]; layer=Image.new('RGBA',(W,H),(0,0,0,0)); layer.alpha_composite(sh.crop((k*w,0,k*w+w,h)),(10,oy)); layer.alpha_composite(r,(10+sx-42,oy+sy-67)) if oy+sy-67>=0 else None; P.append(layer)
    for n in range(loops*M['frames']):
        b=Image.new('RGBA',(W,H),(*BG,255)); ground(b,oy+114,n*94/24); b.alpha_composite(P[n%M['frames']]); out.append(b.convert('RGB').resize((W*z,H*z),0))
    P[4].save(f'{S}skins/walk/ride-{which}.png'); write(name,out,M['fps'])
if __name__=='__main__':
    walk('warrior','wojownik-chod.mp4'); walk('mage','mag-chod.mp4')
    for a,b in (('warrior1','wojownik-jazda-1'),('warrior2','wojownik-jazda-2'),('mage1','mag-jazda-1'),('mage2','mag-jazda-2')): ride(a,b+'.mp4')
