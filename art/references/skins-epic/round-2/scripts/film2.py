# film2.py <out.mp4> [first last]: „Ptak z Wyraju”: the portrait above, the march and then the ride below, 780 px wide, 24 pictures a second
import subprocess, sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art2','/tmp/claude-0/s/948221237035/scratchpad/skins/art']
import numpy as np
from PIL import Image
import bird as b, icon, flight, scene
Z,WIDE,BACK=6,780,(13,17,11); HIGH=12+128*Z+12+192*scene.K
ground=np.array(Image.open(f'{b.A}cosmetics/bg-grove.png').convert('RGB')).astype(np.int32); wide,road=scene.strips('sky-boughs'); LENGTH=2*b.N
def picture(n):
    out=np.zeros((HIGH,WIDE,3),np.uint8); out[:]=BACK; x=(WIDE-96*Z)//2
    out[9:12+128*Z+3,x-3:x+96*Z+3]=(74,66,44); out[12:12+128*Z,x:x+96*Z]=np.repeat(np.repeat(icon.picture(n%b.N,ground),Z,0),Z,1)
    low=scene.picture(n,wide,road,flight.afoot if n%LENGTH<b.N else flight.riding)
    near=min(n%b.N,b.N-1-n%b.N)      # the march turns into the ride in a short dusk
    if near<6: low=(low*(.12+.88*(near/6))).astype(np.uint8)
    out[24+128*Z:]=low; return out
if __name__=='__main__':
    out=sys.argv[1]; a,z=(int(sys.argv[2]),int(sys.argv[3])) if len(sys.argv)>3 else (0,LENGTH)
    enc=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{WIDE}x{HIGH}','-r','24','-i','-','-c:v','libx264','-profile:v','high','-pix_fmt','yuv420p','-crf','20','-preset','slow','-movflags','+faststart',out],stdin=subprocess.PIPE)
    for n in range(a,z): enc.stdin.write(picture(n).tobytes())
    enc.stdin.close(); enc.wait(); print(out,WIDE,HIGH,z-a)
