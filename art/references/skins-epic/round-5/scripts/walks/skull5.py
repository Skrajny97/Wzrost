# skull5.py: where the skull of the shoulder guard lies in each cleaned frame of the hunter; one drawing of it for all of them
import sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/walk']
from PIL import Image
from start5 import skull
SK={(x-13,y+3):c for (x,y),c in skull().items() if y<=48}
def bone(c): return c[3] and c[0]>105 and 18<=c[0]-c[2]<=85 and c[0]-c[1]<=45
B=[(x,y,c) for (x,y),c in SK.items() if bone(c)]; E=[(x,y,c) for (x,y),c in SK.items() if c[0]>200 and c[0]-c[2]>120]
def place(im,base):
    a=im.load(); best=None
    for dy in range(base[1]-4,base[1]+5):
        for dx in range(base[0]-3,base[0]+12):
            e=0
            for x,y,c in B+E*3:
                q=a[x+dx,y+dy] if 0<=x+dx<128 and 0<=y+dy<128 else (0,0,0,0)
                e+=40000 if not q[3] else sum((q[i]-c[i])**2 for i in range(3))
            if best is None or e<best[0]: best=(e,dx,dy)
    return best[1:],round(best[0]/len(B+E*3))
if __name__=='__main__':
    D=eval(open('place-hunter.txt').read()); print('head',D)
    print('skull',[place(Image.open(f'f-hunter-{k}.png').convert('RGBA'),D[k-1]) for k in range(1,9)])
