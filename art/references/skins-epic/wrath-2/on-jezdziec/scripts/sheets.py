# sheets.py <rider.png>: everything for the verdict: beside the walk ×8, on the horse ×1 and ×5, beside an accepted rider, the heads ×12, and the ride as a film on the game's road
import glob,sys
S='/tmp/claude-0/s/948221237035/scratchpad/skins/'; sys.path[:0]=[S+'ride3',S+'ride2',S+'wrath2',S+'even']
from PIL import Image,ImageDraw,ImageFont
from ride_finish import horse
import film10 as f
O=S+'jezdzcy3/'; N='gniew-niebios-on'; bg=(26,33,20); FONT=next(iter(glob.glob('/usr/share/fonts/**/DejaVuSans.ttf',recursive=True)),None); F=ImageFont.truetype(FONT,22) if FONT else ImageFont.load_default(22)
def on(im,c=bg): g=Image.new('RGBA',im.size,c+(255,)); g.alpha_composite(im); return g.convert('RGB')
def line(I,z,out,text=True):
    I=[(t,i.crop(i.getchannel('A').getbbox())) for t,i in I]; h=max(i.height for _,i in I); W=Image.new('RGB',(sum(i.width+8 for _,i in I)*z,(h+4)*z+36),bg); d=ImageDraw.Draw(W); X=4*z
    for t,i in I: W.paste(on(i).resize((i.width*z,i.height*z),0),(X,36+(h+2-i.height)*z)); d.text((X,5),t,font=F,fill=(232,224,196)); X+=(i.width+8)*z
    W.save(out,optimize=True); return W.size
r=Image.open(sys.argv[1]).convert('RGBA'); r.save(O+N+'.png',optimize=True); w=Image.open(S+'wrath2/w-A-1.png').convert('RGBA'); w5=Image.open(S+'wrath2/w-A-5.png').convert('RGBA'); dg=Image.open(S+'jezdzcy2/duch-gor-on-2.png').convert('RGBA')
h=horse(r); h.save(O+N+'-na-koniu.png',optimize=True); print(line([('chód (przyjęte A)',w),('jazda',r)],8,O+N+'-obok-chodu-x8.png'),line([('na koniu',h),('Duch Gór, przyjęty',horse(dg))],5,O+N+'-na-koniu-x5.png'))
def headbox(im,b): c=Image.new('RGBA',im.size,(0,0,0,0)); c.paste(im.crop(b),b[:2]); return c
print(line([('chód',headbox(w,(54,0,84,50))),('jazda',headbox(r,(32,4,56,48)))],12,O+N+'-twarz-x12.png'))
if 'film' in sys.argv: 
    F_=[]; 
    def ride():
        it=f.film([w]*8,r,60,(0,4)); yield from it
    f.write(O+N+'-jazda.mp4',ride(),60)
