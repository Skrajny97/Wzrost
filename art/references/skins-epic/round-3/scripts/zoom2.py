# zoom2.py <z> <file or draft part> [x0,y0,x1,y1]…: any pictures with a 10-pixel grid
import sys,glob
from PIL import Image,ImageDraw
S='/tmp/claude-0/s/948221237035/scratchpad/'; z=int(sys.argv[1]); L=[]; a=sys.argv[2:]; k=0
while k<len(a):
    src=a[k] if a[k].endswith('.png') else glob.glob(f'{S}invasions/art/drafts/*{a[k]}.png')[0]; i=Image.open(src).convert('RGBA'); box=(0,0,*i.size); k+=1
    if k<len(a) and a[k].count(',')==3: box=tuple(map(int,a[k].split(','))); k+=1
    b=Image.new('RGBA',i.size,(26,33,20,255)); b.alpha_composite(i); c=b.crop(box).convert('RGB').resize(((box[2]-box[0])*z,(box[3]-box[1])*z),0); d=ImageDraw.Draw(c)
    for x in range(box[0],box[2]):
        if x%10==0: d.line([((x-box[0])*z,0),((x-box[0])*z,c.height)],fill=(150,0,150)); d.text(((x-box[0])*z+2,0),str(x),fill=(255,255,255))
    for y in range(box[1],box[3]):
        if y%10==0: d.line([(0,(y-box[1])*z),(c.width,(y-box[1])*z)],fill=(150,0,150)); d.text((0,(y-box[1])*z+1),str(y),fill=(255,255,255))
    L.append(c)
W=Image.new('RGB',(sum(c.width+8 for c in L),max(c.height for c in L)),(255,255,255)); x=0
for c in L: W.paste(c,(x,0)); x+=c.width+8
W.save('/tmp/claude-0/s/948221237035/scratchpad/skins/art3/view.png'); print(W.size)
