# sheet.py <out> <z> <label=file[@frame]>…: portraits, start frames and the first frames of accepted walks at one scale, feet on one line
import glob,sys
from PIL import Image,ImageDraw,ImageFont
bg=(26,33,20); z=int(sys.argv[2]); FONT=next(iter(glob.glob('/usr/share/fonts/**/DejaVuSans.ttf',recursive=True)),None); F=ImageFont.truetype(FONT,20) if FONT else ImageFont.load_default(20)
def on(im): g=Image.new('RGBA',im.size,bg+(255,)); g.alpha_composite(im); return g.convert('RGB')
I=[]
for a in sys.argv[3:]:
    t,f=a.split('=',1); f,_,k=f.partition('@'); im=Image.open(f).convert('RGBA')
    if k: im=im.crop((int(k)*128,0,int(k)*128+128,128))
    I.append((t,im.crop(im.getchannel('A').getbbox())))
h=max(i.height for _,i in I); W=Image.new('RGB',(sum(max(i.width+7,44) for _,i in I)*z+4*z,(h+3)*z+34),bg); d=ImageDraw.Draw(W); X=4*z
for t,i in I: W.paste(on(i).resize((i.width*z,i.height*z),0),(X,34+(h+1-i.height)*z)); d.text((X,6),t,font=F,fill=(232,224,196)); X+=max(i.width+7,44)*z
W.save(sys.argv[1]); print(W.size)
