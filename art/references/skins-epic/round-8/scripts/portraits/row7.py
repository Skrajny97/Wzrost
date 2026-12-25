# row7.py <out> files…: whole portraits at 3:1, 2:1 and 1:1 in one row
import sys
from PIL import Image
out=sys.argv[1]; F=sys.argv[2:]; z=int(3); W=Image.new('RGB',(len(F)*(96*z+6),128*z+4+256+4+128),(90,90,90))
for k,f in enumerate(F):
    im=Image.open(f).convert('RGBA'); g=Image.new('RGBA',im.size,(26,33,20,255)); g.alpha_composite(im); g=g.convert('RGB'); x=k*(96*z+6)
    W.paste(g.resize((96*z,128*z),0),(x,0)); W.paste(g.resize((192,256),0),(x,128*z+4)); W.paste(g,(x,128*z+264))
W.save(out); print(W.size)
