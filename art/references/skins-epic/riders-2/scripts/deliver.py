# deliver.py <duch-gor-on|duch-gor-ona|gniew-niebios-on|gniew-niebios-ona> <look> <rider 1> <rider 2>: the files for the review page: each rider alone and on the game's horse at 1x, and the walk's head beside both choices at x8
import glob,sys
from PIL import Image,ImageDraw,ImageFont
from ride_finish import horse,OUT
name,look,a,b=sys.argv[1:5]; bg=(26,33,20,255); z=8; FONT=next(iter(glob.glob('/usr/share/fonts/**/DejaVuSans.ttf',recursive=True)),None); F=ImageFont.truetype(FONT,22) if FONT else ImageFont.load_default(22)
def on(im,c=bg): g=Image.new('RGBA',im.size,c); g.alpha_composite(im); return g.convert('RGB')
w=Image.open(f'w-{look}.png').convert('RGBA'); R=[Image.open(f).convert('RGBA') for f in (a,b)]
for i,r in enumerate(R):
    r.save(f'{OUT}{name}-{i+1}.png',optimize=True); h=horse(r); h.save(f'{OUT}{name}-{i+1}-na-koniu.png',optimize=True); on(h).resize((h.width*4,h.height*4),0).save(f'{OUT}{name}-{i+1}-na-koniu-x4.png',optimize=True)
cuts=[('chód',w.crop((38,0,90,64)))]
for i,r in enumerate(R): x0,y0,x1,y1=r.getchannel('A').getbbox(); cuts.append((f'jazda {i+1}',r.crop((10,max(0,y0-3),62,max(0,y0-3)+64))))
W=Image.new('RGB',(3*(52*z+10)-10,64*z+36),(12,16,10)); d=ImageDraw.Draw(W)
for i,(t,c) in enumerate(cuts): W.paste(on(c).resize((52*z,64*z),0),(i*(52*z+10),36)); d.text((i*(52*z+10)+8,5),t,font=F,fill=(232,224,196))
W.save(f'{OUT}{name}-twarze-x8.png',optimize=True); print(name,W.size)
