# zoom.py <name> <x0,y0,x1,y1> <z> …: crops of finished portraits with a 5-pixel grid, side by side
import sys
from PIL import Image, ImageDraw
O='/tmp/claude-0/s/948221237035/scratchpad/skins/ocena/'; a=sys.argv[1:]; L=[]
for k in range(0,len(a),3):
    box=tuple(map(int,a[k+1].split(','))); z=int(a[k+2]); i=Image.open(f'{O}{a[k]}-gra.png'); b=Image.new('RGBA',i.size,(26,33,20,255)); b.alpha_composite(i)
    c=b.crop(box).convert('RGB').resize(((box[2]-box[0])*z,(box[3]-box[1])*z),0); d=ImageDraw.Draw(c)
    for x in range(box[0],box[2]):
        if x%5==0: d.line([((x-box[0])*z,0),((x-box[0])*z,c.height)],fill=(255,0,255) if x%10==0 else (110,0,110)); d.text(((x-box[0])*z+2,0),str(x),fill=(255,255,255))
    for y in range(box[1],box[3]):
        if y%5==0: d.line([(0,(y-box[1])*z),(c.width,(y-box[1])*z)],fill=(255,0,255) if y%10==0 else (110,0,110)); d.text((0,(y-box[1])*z+1),str(y),fill=(255,255,255))
    L.append(c)
W=Image.new('RGB',(sum(c.width+10 for c in L),max(c.height for c in L)),(255,255,255)); x=0
for c in L: W.paste(c,(x,0)); x+=c.width+10
W.save('view.png'); print(W.size)
