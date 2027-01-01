# shorter.py: the chosen drawing (a-0) brought to the height of the accepted women: five whole rows taken out where the drawing repeats itself (one under the beads, one over the belt, three in the trousers), no pixel changed; the sole on row 122
from PIL import Image
from where import D
SRC=D+'epic15-death-her-a-1730376040-0.png'
def cost(p,y):
    """how much is lost when row y goes: the change between the rows above and below it against the changes that were there"""
    d=lambda a,b:sum(abs(a[i]-b[i]) for i in range(3)) if a[3] and b[3] else 0 if a[3]==b[3] else 260
    return sum(min(d(p[x,y],p[x,y-1]),d(p[x,y],p[x,y+1])) for x in range(128))
def drop(im,rows,down):
    """rows out, the picture closed up from above and moved so that its sole stands on row 122"""
    p=im.load(); keep=[y for y in range(128) if y not in rows]; o=Image.new('RGBA',(128,128),(0,0,0,0)); q=o.load()
    for i,y in enumerate(keep):
        Y=i+down
        if 0<=Y<128:
            for x in range(128): q[x,Y]=p[x,y]
    return o
