# join_mm.py: Zmierzchnica, him, from his masked parts, every part only inside its own mask
from lib import *
def part(p,f,m):
    q=load(f).load(); k=Image.open(m).load()
    for y in range(128):
        for x in range(128):
            if k[x,y]: p[x,y]=q[x,y]
def join(h=2,w=3,t=1):
    im=load('mm-a3.png'); p=im.load()
    part(p,f'mm-w{w}.png','out/skin2-moth-male-wings-mask.png'); part(p,f'mm-t{t}.png','out/skin2-moth-male-bare-mask.png'); part(p,f'mm-h{h}.png','out/skin2-moth-male-head-mask.png')
    return im
if __name__=='__main__':
    import subprocess
    for i,a in enumerate(((2,3,1),(4,2,1),(1,3,2),(3,4,4))): join(*a).save(f'out/j{i+1}.png')
    subprocess.run(['python3','view.py','out/v1.png','8']+[f'out/j{i}.png:4,0,88,126' for i in (1,2,3,4)])
