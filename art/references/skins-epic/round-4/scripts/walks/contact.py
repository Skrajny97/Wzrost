# contact.py <z> <out> <frame files…>: a walk's frames in two rows of four with a line at the ground and the head's height
import sys
from PIL import Image, ImageDraw
z=int(sys.argv[1]); F=sys.argv[3:]; x0,x1=16,96
W=Image.new('RGB',(4*((x1-x0)*z+6),2*(128*z+6)),(90,90,90)); d=ImageDraw.Draw(W)
for k,f in enumerate(F[:8]):
    i=Image.open(f).convert('RGBA').crop((x0,0,x1,128)); b=Image.new('RGBA',i.size,(26,33,20,255)); b.alpha_composite(i); X,Y=(k%4)*((x1-x0)*z+6),(k//4)*(128*z+6)
    W.paste(b.convert('RGB').resize((i.width*z,i.height*z),0),(X,Y)); d.text((X+4,Y+4),str(k+1),fill=(255,255,255))
W.save(sys.argv[2]); print(W.size)
