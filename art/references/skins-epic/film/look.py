# look.py <frames…>: single frames of the portrait on a ground, ×5, side by side
import sys,time
import numpy as np
from PIL import Image
import storm as s
fs=list(map(int,sys.argv[1:])); z=5; bg=Image.open('/tmp/claude-0/s/948221237035/scratchpad/invwt/src/client/art/cosmetics/bg-grove.png').convert('RGBA')
W=Image.new('RGB',(len(fs)*(96*z+6),128*z),(200,0,200)); t0=time.time()
for k,n in enumerate(fs):
    sh=s.Sheet(); s.rain(sh,n,False); s.figure(sh,n,strikes=(44,118)); s.rain(sh,n,True)
    im=bg.copy(); im.alpha_composite(Image.fromarray(sh.px.astype(np.uint8),'RGBA')); W.paste(im.convert('RGB').resize((96*z,128*z),0),(k*(96*z+6),0))
W.save('view.png'); print(W.size,round((time.time()-t0)/len(fs),2),'s a frame')
