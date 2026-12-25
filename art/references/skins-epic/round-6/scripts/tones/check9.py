# check9.py: in every tone only skin changes: how many pixels, no change of alpha, and which of the drawing's colours change
import sys
from PIL import Image
T=['pale','light','tan','brown','dark','golden','yellow','grey']; KEEP={'ffdc62','ffe9a0','f0b030','ffe48e','ffeaa2','fff3b0','ffffff','ffd23c','e8a850','f9dc62','a8f0ff','2f7fd0','8fe4ff','6fd0f8','1c4a7a','4fbdf0','2f9fe8','0e3a66','f0b838','dca936','fefcd1','ffae1e','fff6cc','e9d8ad','d4ba94','c83a46','a81e2a','c85a5e','d8505a','b02c3a'}
for n in ('skin-mountain-spirit-male','skin-wrath-of-heavens-male','skin-mountain-spirit-female','skin-wrath-of-heavens-female','skin-moth-male'):
    for d in ('portraits','walkers','riders'):
        D=Image.open(f'src/client/art/{d}/{n}.png').convert('RGBA'); p=D.load(); U=set(); a=0
        for t in T:
            g=Image.open(f'src/client/art/{d}/{n}-{t}.png').convert('RGBA').load()
            for y in range(D.height):
                for x in range(D.width):
                    if p[x,y]!=g[x,y]: U.add((x,y)); a+=p[x,y][3]!=g[x,y][3]
        c={'%02x%02x%02x'%p[q][:3] for q in U}; left={}
        if d!='portraits':
            for y in range(D.height):
                for x in range(D.width):
                    h='%02x%02x%02x'%p[x,y][:3]
                    if p[x,y][3] and h in ('eab087','cb8e71','b27460') and (x,y) not in U: left[(x//128 if d=='walkers' else 0,x%128,y)]=h
        print(f'{d:9} {n:29} changed {len(U):5} alpha {a} kept colours changed {sorted(c&KEEP)} skin colours left {len(left)} {list(left)[:6]}')
