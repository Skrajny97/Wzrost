import sys; sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art2']
import numpy as np, bird as b
from PIL import Image
W=Image.new('RGB',(4*(100*6+6),122*6+8+104*4),(60,66,56))
def pic(a): return Image.fromarray(a.astype(np.uint8),'RGBA')
for k,f in enumerate((0,2,5)):
    i=pic(b.LINING[f]); i.alpha_composite(pic(b.STEPS[f][0])); c=i.crop((4,6,104,128)).resize((600,122*6),0); W.paste(c,(k*606,0),c)
i=pic(b.RLINING); i.alpha_composite(pic(b.RIDER[0])); c=i.resize((96*6,104*6),0); W.paste(c,(3*606,0),c)
bd=b.Board(200,100); 
for k in range(4): b.feather(bd,(20+45*k,10),(8+45*k,70),4.5,k/3,sag=4*(k%2*2-1))
c=pic(bd.px).resize((800,400),0); W.paste(c,(0,122*6+8),c)
W.save('view.png'); print(W.size)
