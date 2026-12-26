# deliver.py <name> <rider.png> <walk sheet.png> <accepted rider.png>: the three files for the verdict (and two more for me): the sheet with the walk beside the ride at 8x, labels in the top 36 px; the film with its poster; the game's picture
import glob,sys
from sitlib import *
sys.path[:0]=[S+'ride3',S+'ride2',S+'wrath2',S+'even']
from PIL import ImageDraw,ImageFont
from ride_finish import horse
import film10 as f
O=S+'jezdzcy3/'; N,R,WK=sys.argv[1:4]; bg=(26,33,20); FT=next(iter(glob.glob('/usr/share/fonts/**/DejaVuSans.ttf',recursive=True)),None); F=ImageFont.truetype(FT,22) if FT else ImageFont.load_default(22)
def on(im): g=Image.new('RGBA',im.size,bg+(255,)); g.alpha_composite(im); return g.convert('RGB')
def line(I,z,out):
    I=[(t,i.crop(i.getchannel('A').getbbox())) for t,i in I]; h=max(i.height for _,i in I); W=Image.new('RGB',(sum(i.width+8 for _,i in I)*z,(h+4)*z+36),bg); d=ImageDraw.Draw(W); X=4*z
    for t,i in I: W.paste(on(i).resize((i.width*z,i.height*z),0),(X,36+(h+2-i.height)*z)); d.text((X,5),t,font=F,fill=(232,224,196)); X+=(i.width+8)*z
    W.save(out,optimize=True); return W.size
r=Image.open(R).convert('RGBA'); w=Image.open(WK).convert('RGBA').crop((0,0,128,128)); assert r.size==(96,104) and sum(r.getchannel('A').histogram()[1:255])==0
r.save(O+N+'.png',optimize=True); print(line([('chód',w),('jazda',r)],8,O+N+'-obok-chodu-x8.png')); h=horse(r); print(line([('na koniu',h)]+[(sys.argv[5] if len(sys.argv)>5 else 'przyjęty',horse(Image.open(a).convert('RGBA'))) for a in sys.argv[4:5]],5,O+N+'-na-koniu-x5.png'))
if 'nofilm' not in sys.argv: next(f.film([w]*8,r,60,(0,1))).save(O+N+'-jazda-plakat.png',optimize=True); f.write(O+N+'-jazda.mp4',f.film([w]*8,r,60,(0,4)),60)
