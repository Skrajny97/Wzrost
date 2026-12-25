# grid7.py <out> <zoom> files…: enlarged portraits with a pixel grid scale on their edges
import sys
from PIL import Image,ImageDraw
out,z=sys.argv[1],int(sys.argv[2]); F=sys.argv[3:]; W=Image.new('RGB',(len(F)*(96*z+6),128*z),(90,90,90))
for k,f in enumerate(F):
    im=Image.open(f).convert('RGBA'); g=Image.new('RGBA',im.size,(26,33,20,255)); g.alpha_composite(im); c=g.convert('RGB').resize((96*z,128*z),0); d=ImageDraw.Draw(c)
    for x in range(0,96,10): d.text((x*z+1,0),str(x),fill=(255,255,255)); d.line([(x*z,0),(x*z,8)],fill=(255,0,255))
    for y in range(0,128,10): d.text((0,y*z),str(y),fill=(255,255,255)); d.line([(0,y*z),(8,y*z)],fill=(255,0,255))
    W.paste(c,(k*(96*z+6),0))
W.save(out); print(W.size)
