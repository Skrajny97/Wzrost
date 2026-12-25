# beside.py <name> <look> <n>…: the walk's first frame and the riders whole, at one scale, feet on one line, ×8: jezdzcy2/<name>-obok-chodu-x8.png
import glob,sys
from PIL import Image,ImageDraw,ImageFont
O='/tmp/claude-0/s/948221237035/scratchpad/skins/jezdzcy2/'; bg=(26,33,20); z=8; name,look=sys.argv[1:3]; N=sys.argv[3:]
FONT=next(iter(glob.glob('/usr/share/fonts/**/DejaVuSans.ttf',recursive=True)),None); F=ImageFont.truetype(FONT,22) if FONT else ImageFont.load_default(22)
def on(im): g=Image.new('RGBA',im.size,bg+(255,)); g.alpha_composite(im); return g.convert('RGB')
I=[('chód',Image.open(f'/tmp/claude-0/s/948221237035/scratchpad/skins/ride2/w-{look}.png').convert('RGBA'))]+[(f'jazda {n}',Image.open(f'{O}{name}-{n}.png').convert('RGBA')) for n in N]; I=[(t,i.crop(i.getchannel('A').getbbox())) for t,i in I]; h=max(i.height for _,i in I)
W=Image.new('RGB',(sum(i.width+8 for _,i in I)*z,(h+4)*z+36),bg); d=ImageDraw.Draw(W); X=4*z
for t,i in I: W.paste(on(i).resize((i.width*z,i.height*z),0),(X,36+(h+2-i.height)*z)); d.text((X,5),t,font=F,fill=(232,224,196)); X+=(i.width+8)*z
W.save(f'{O}{name}-obok-chodu-x8.png',optimize=True); print(name,W.size)
