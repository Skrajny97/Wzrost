# wear7.py: the accepted man's mask, to the pixel, worn by the woman under her diadem
import sys
from PIL import Image
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art3']
from finish3 import inside
S='/tmp/claude-0/s/948221237035/scratchpad/skins/'
rgb=lambda h:(*(int(h[i:i+2],16) for i in (0,2,4)),255)
man=Image.open(S+'ocena2/cien-B-gra.png').convert('RGBA').load()
SKIN={'eab087','cb8e71','97653f','8a4a3a'}
hx=lambda c:'%02x%02x%02x'%c[:3]
def mask_pixels():
    """The bone of his mask with its sockets and eyes; the hood, its shadow and his chin stay behind."""
    L={17:(44,50),18:(43,51),19:(43,52),20:(43,53),21:(43,53),22:(42,53),23:(42,52),24:(43,52),25:(43,51),26:(45,48),27:(44,47)}; M={}
    for y,(a,b) in L.items():
        for x in range(a,b+1):
            c=man[x,y]
            if hx(c) in SKIN: continue
            M[x,y]=c
    return M
def wear(im,dx=0,dy=1,top=20):
    p=im.load(); n=0
    for (x,y),c in mask_pixels().items():
        X,Y=x+dx,y+dy
        if Y<top: continue
        q=p[X,Y]
        if Y<=20 and q[0]>150 and q[1]>90 and q[2]<140 and q[0]-q[2]>70 and not (q[0]>220 and q[1]<190 and q[2]>90): continue   # the diadem lies over the mask
        p[X,Y]=c; n+=1
    return n
if __name__=='__main__':
    C=Image.open(S+'ocena5/cma-kobieta-C-gra.png').convert('RGBA'); out=[]
    for k,(dx,dy) in enumerate(((0,1),(0,2),(1,1))):
        im=C.copy(); print(k,wear(im,dx,dy)); im.save(f'try-{k}.png')
