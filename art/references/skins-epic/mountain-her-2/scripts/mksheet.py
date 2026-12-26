# mksheet.py <out> <new> <gender m|f> <portrait> <old frame> [z]: the sheet for the go-ahead: portrait, start frame, Gniew A, the old walk at one scale; the start frame enlarged on the right
import sys
from PIL import Image,ImageDraw,ImageFont
import glob
bg=(26,33,20); FONT=next(iter(glob.glob('/usr/share/fonts/**/DejaVuSans.ttf',recursive=True)),None); F=ImageFont.truetype(FONT,20)
def on(im): g=Image.new('RGBA',im.size,bg+(255,)); g.alpha_composite(im); return g.convert('RGB')
def cut(f): im=Image.open(f).convert('RGBA'); return im.crop(im.getchannel('A').getbbox())
def sheet(out,I,big,z=6,Z=12):
    I=[(t,cut(f)) for t,f in I]; h=max(i.height for _,i in I); w=sum(max(i.width+7,34) for _,i in I)*z; B=cut(big); H=max((h+3)*z+34,(B.height+3)*Z+34); W=Image.new('RGB',(w+(B.width+8)*Z,H),bg); d=ImageDraw.Draw(W); X=3*z
    for t,i in I: W.paste(on(i).resize((i.width*z,i.height*z),0),(X,H-(i.height+2)*z)); d.text((X,H-(h+2)*z-28),t,font=F,fill=(232,224,196)); X+=max(i.width+7,34)*z
    W.paste(on(B).resize((B.width*Z,B.height*Z),0),(w+4*Z,H-(B.height+2)*Z)); W.save(out); return W.size
if __name__=='__main__':
    out,new,por,old=sys.argv[1:5]; print(sheet(out,[('portret',por),('nowy',new),('Gniew A','gA-3.png'),('stary',old)],new))
