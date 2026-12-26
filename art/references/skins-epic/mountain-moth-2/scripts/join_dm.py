# join_dm.py: Duch Gór, him, from his masked parts, every part only inside its own mask
from lib import *
def part(p,f,m):
    q=load(f).load(); k=Image.open(m).load()
    for y in range(128):
        for x in range(128):
            if k[x,y]: p[x,y]=q[x,y]
def join(g=1,t=3):
    im=load('dm-d2.png'); p=im.load(); part(p,f'dm-t{t}.png','out/skin2-mountain-male-bare-mask.png'); part(p,f'dm-g{g}.png','out/skin2-mountain-male-ridge-mask.png'); return im
def full(h=3,r=1,g=1,t=3):
    im=join(g,t); p=im.load(); part(p,f'dm-h{h}.png','out/skin2-mountain-male-head-mask.png'); part(p,f'dm-r{r}.png','out/skin2-mountain-male-arm-mask.png'); return im
if __name__=='__main__':
    import subprocess
    full(3,1).save('dm-c1full.png'); full(1,2).save('dm-c2full.png'); subprocess.run(['python3','view.py','out/v2.png','9','dm-c1full.png:10,0,94,126','dm-c2full.png:10,0,94,126','src/gniew-A-start.png:8,0,92,126'])
