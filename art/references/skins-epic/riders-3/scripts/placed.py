# placed.py <name> [k …]: PixelLab's 97 x 97 drafts (p-<name>-k.png) laid on the game's 96 x 104 canvas (b-<name>-k.png), and all of them beside each other
from headlib import *
n=sys.argv[1]; K_=[int(k) for k in sys.argv[2:]] or [1,2,3,4]; F=[]
for k in K_:
    o,l=place(hard(f'p-{n}-{k}.png')); o.save(f'b-{n}-{k}.png'); F.append(f'b-{n}-{k}.png'); print(k,'lost',l,o.getchannel('A').getbbox())
print(grid(F,(0,6,70,98),10,'v1.png',len(F)))
