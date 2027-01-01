# start.py: the first frame: PixelLab's figure (epic13-death-male-a, 267349147, version 0) with the skull (head-c 217469390) and the teeth (1932435096) it drew in masks; by script only a few cream points of the skull -> its bone white and grey
from PIL import Image
from where import D
HX=lambda h:tuple(int(h[i:i+2],16) for i in (0,2,4))+(255,)
SWAP={'605248':'4f4d46','8d8373':'8f8b81','575449':'4f4d46','c7bea7':'c2beb1'}
def first():
    im=Image.open(D+'epic14-death-teeth-1932435096-0.png').convert('RGBA'); p=im.load()
    for y in range(12,37):
        for x in range(66,84):
            h='%02x%02x%02x'%p[x,y][:3]
            if p[x,y][3] and h in SWAP: p[x,y]=HX(SWAP[h])
    return im
