# sheet7.py <out> <columns> <zoom> files…: portraits in a grid with their names
import sys,os
from PIL import Image,ImageDraw
out,n,z=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]); F=sys.argv[4:]; w,h=96*z+6,128*z+16
W=Image.new('RGB',(n*w,((len(F)+n-1)//n)*h),(90,90,90)); d=ImageDraw.Draw(W)
for k,f in enumerate(F):
    im=Image.open(f).convert('RGBA'); g=Image.new('RGBA',im.size,(26,33,20,255)); g.alpha_composite(im); W.paste(g.convert('RGB').resize((96*z,128*z),0),(k%n*w,k//n*h+14)); d.text((k%n*w+2,k//n*h+1),os.path.basename(f)[:-4],fill=(255,255,255))
W.save(out); print(W.size)
