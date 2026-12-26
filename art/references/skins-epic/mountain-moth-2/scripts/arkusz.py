# arkusz.py <out> <portrait> <new start frame> <old walk sheet@frame> [more label=file …]: portrait, new, Gniew A, old at one scale with their feet on one line, and the new one enlarged on the right
import glob,sys
from PIL import Image,ImageDraw,ImageFont
bg=(26,33,20); FONT=next(iter(glob.glob('/usr/share/fonts/**/DejaVuSans.ttf',recursive=True)),None); FT=ImageFont.truetype(FONT,22) if FONT else ImageFont.load_default(22)
def on(im): g=Image.new('RGBA',im.size,bg+(255,)); g.alpha_composite(im); return g.convert('RGB')
def get(f):
    f,_,k=f.partition('@'); im=Image.open(f).convert('RGBA')
    if k: im=im.crop((int(k)*128,0,int(k)*128+128,128))
    return im.crop(im.getchannel('A').getbbox())
def sheet(out,items,big,z=6,Z=11):
    I=[(t,get(f)) for t,f in items]; b=get(big); h=max(max(i.height for _,i in I)*z+60,b.height*Z+24); w=sum(i.width*z+34 for _,i in I)+b.width*Z+40
    W=Image.new('RGB',(w,h),bg); d=ImageDraw.Draw(W); x=16
    for t,i in I: W.paste(on(i).resize((i.width*z,i.height*z),0),(x,h-12-i.height*z)); d.text((x,h-12-max(q.height for _,q in I)*z-36),t,font=FT,fill=(232,224,196)); x+=i.width*z+34
    W.paste(on(b).resize((b.width*Z,b.height*Z),0),(x+8,h-12-b.height*Z)); W.save(out); return W.size
if __name__=='__main__':
    out,por,new,old=sys.argv[1:5]; extra=[tuple(a.split('=',1)) for a in sys.argv[5:]]
    print(sheet(out,[('portret',por),('nowy',new),*extra,('Gniew A','src/gniew-A-walk.png@2'),('stary',old)],new))
