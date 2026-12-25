# place.py: a rider at 0.758 of the walk (97 of 128 px) set on the game's 96 × 104 canvas: eye row ≈ 32, hip row 67, boot over the stirrup
import sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/ride2']
from PIL import Image
from ride_finish import horse
OFF={'dm':(-11,10),'gm':(-9,9),'gf':(-10,9)}
def place(im,n,d=(0,0)):
    o=Image.new('RGBA',(96,104),(0,0,0,0)); ox,oy=OFF[n]; ox+=d[0]; oy+=d[1]; p=im.load(); q=o.load(); lost=0
    for y in range(im.height):
        for x in range(im.width):
            if p[x,y][3]>=128:
                v=(x+ox,y+oy)
                if 0<=v[0]<96 and 0<=v[1]<104: q[v]=p[x,y][:3]+(255,)
                else: lost+=1
    return o,lost
if __name__=='__main__':
    from soft import soft
    z=4; H=[]
    for n in ('dm','gm','gf'):
        o,l=place(soft(Image.open(f'epic-sit-{n}.png'),97),n); print(n,o.getchannel('A').getbbox(),'lost',l); H.append(horse(o))
    w=max(h.width for h in H); hh=max(h.height for h in H); W=Image.new('RGB',(3*(w*z+6),hh*z),(26,33,20))
    for i,h in enumerate(H): g=Image.new('RGBA',(w,hh),(26,33,20,255)); g.alpha_composite(h,(0,hh-h.height)); W.paste(g.convert('RGB').resize((w*z,hh*z),0),(i*(w*z+6),0))
    W.save('v2.png'); print(W.size)
