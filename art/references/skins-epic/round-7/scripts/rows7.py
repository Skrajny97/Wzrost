# rows7.py <out> <zoom> <ids…>: the four versions of each order in one row, a 1:1 copy at the end of each
import sys,glob
from PIL import Image,ImageDraw
out,z=sys.argv[1],int(sys.argv[2]); I=sys.argv[3:]; w,h=96*z+6,128*z+6; W=Image.new('RGB',(4*w+102,len(I)*h),(90,90,90)); d=ImageDraw.Draw(W)
for r,i in enumerate(I):
    for k,f in enumerate(sorted(glob.glob(f'drafts/{i}-2026*.png'))[:4]):
        im=Image.open(f).convert('RGBA'); g=Image.new('RGBA',im.size,(26,33,20,255)); g.alpha_composite(im); g=g.convert('RGB'); W.paste(g.resize((96*z,128*z),0),(k*w,r*h)); d.text((k*w+3,r*h+2),f'{i[6:]} {k}',fill=(255,255,255)); W.paste(g.resize((48,64),0) if z<4 else g.resize((96,128),0),(4*w+(k%2)*50 if z<4 else 4*w,r*h+(k//2)*70 if z<4 else r*h+k*134))
W.save(out); print(W.size)
