# big.py <out> <z> <who> <k,k,…> [x0,y0,x1,y1]: chosen frames enlarged with a 10-px grid
import sys
from PIL import Image, ImageDraw
out,z,who,ks=sys.argv[1],int(sys.argv[2]),sys.argv[3],[int(k) for k in sys.argv[4].split(',')]; x0,y0,x1,y1=[int(v) for v in sys.argv[5].split(',')] if len(sys.argv)>5 else (4,0,100,128)
W=Image.new('RGB',(len(ks)*((x1-x0)*z+6),(y1-y0)*z),(90,90,90)); d=ImageDraw.Draw(W)
for j,k in enumerate(ks):
    i=Image.open(f'f-{who}-{k}.png').convert('RGBA').crop((x0,y0,x1,y1)); b=Image.new('RGBA',i.size,(26,33,20,255)); b.alpha_composite(i); X=j*((x1-x0)*z+6); W.paste(b.convert('RGB').resize((i.width*z,i.height*z),0),(X,0))
    for v in range((x0+9)//10*10,x1,10): d.line([(X+(v-x0)*z,0),(X+(v-x0)*z,W.height)],fill=(120,0,120)); d.text((X+(v-x0)*z+1,0),str(v),fill=(255,255,255))
    for v in range((y0+9)//10*10,y1,10): d.line([(X,(v-y0)*z),(X+(x1-x0)*z,(v-y0)*z)],fill=(120,0,120)); d.text((X,(v-y0)*z),str(v),fill=(255,255,255))
W.save(out); print(W.size)
