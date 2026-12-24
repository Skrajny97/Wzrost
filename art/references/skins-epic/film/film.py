# film.py <out.mp4> [first last]: the portrait above, the march and then the ride below, 780 px wide, 24 pictures a second
import subprocess, sys
import numpy as np
from PIL import Image
import storm as s, portrait, scene, march, ride
Z, WIDE = 6, 780
BACK = (13, 17, 11)
HIGH = 12 + 128 * Z + 12 + 192 * scene.K
ground = portrait.ground_of('bg-tower')
wide, road = scene.strips('windfalls')
LENGTH = 2 * s.N

def picture(n):
    out = np.zeros((HIGH, WIDE, 3), np.uint8); out[:] = BACK
    p = portrait.picture(n % s.N, ground); x = (WIDE - 96 * Z) // 2
    out[12 - 3:12 + 128 * Z + 3, x - 3:x + 96 * Z + 3] = (74, 66, 44)
    out[12:12 + 128 * Z, x:x + 96 * Z] = np.repeat(np.repeat(p, Z, 0), Z, 1)
    out[24 + 128 * Z:] = scene.picture(n, wide, road, march.layer if n % LENGTH < s.N else ride.whole)
    return out

if __name__ == '__main__':
    out = sys.argv[1]; a, b = (int(sys.argv[2]), int(sys.argv[3])) if len(sys.argv) > 3 else (0, LENGTH)
    enc = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{WIDE}x{HIGH}', '-r', '24', '-i', '-', '-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-crf', '20', '-preset', 'slow', '-movflags', '+faststart', out], stdin=subprocess.PIPE)
    for n in range(a, b): enc.stdin.write(picture(n).tobytes())
    enc.stdin.close(); enc.wait(); print(out, WIDE, HIGH, b - a)
