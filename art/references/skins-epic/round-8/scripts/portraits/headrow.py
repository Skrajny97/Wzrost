# headrow.py <out> <z> then rows: x0,y0,x1,y1 file file ... separated by --
import sys
from PIL import Image,ImageDraw
out,z=sys.argv[1],int(sys.argv[2]); rows=[[]]
for a in sys.argv[3:]:
    if a=='--': rows.append([])
    else: rows[-1].append(a)
R=[]
for r in rows:
    b=tuple(map(int,r[0].split(','))); L=r[1:]; w,h=b[2]-b[0],b[3]-b[1]; W=Image.new('RGB',(len(L)*(w*z+6),h*z+6),(90,90,90))
    for k,f in enumerate(L):
        im=Image.open(f).convert('RGBA'); g=Image.new('RGBA',im.size,(26,33,20,255)); g.alpha_composite(im); c=g.convert('RGB').crop(b).resize((w*z,h*z),0); ImageDraw.Draw(c).text((3,2),str(k),fill=(255,255,255)); W.paste(c,(k*(w*z+6),0))
    R.append(W)
T=Image.new('RGB',(max(r.width for r in R),sum(r.height for r in R)),(90,90,90)); y=0
for r in R: T.paste(r,(0,y)); y+=r.height
T.save(out); print(T.size)
