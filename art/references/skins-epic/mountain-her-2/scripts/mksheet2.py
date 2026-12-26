# mksheet2.py <out>: her second sheet: frames 5 and 1 large; below portrait, him and her, Gniew Niebios, her, at one scale
import sys
from PIL import Image,ImageDraw
from mksheet import F,bg,on,cut
B='/tmp/claude-0/s/948221237035/scratchpad/bwwt/src/client/art/portraits/skin-mountain-spirit-female.png'
def ofsheet(f,k): return Image.open(f).convert('RGBA').crop((128*k,0,128*k+128,128))
def c(im): return im.crop(im.getchannel('A').getbbox())
big=[c(Image.open('w-wf-5.png').convert('RGBA')),c(Image.open('w-wf-1.png').convert('RGBA'))]
row=[('portret',cut(B)),('on',cut('../reszta-gm/w-dm-5.png')),('ona',big[0]),('Gniew, ona',c(ofsheet('../gniew-ona/ona-chod-gra.png',4)))]
Z,z=11,6; w=max(sum(b.width+6 for b in big)*Z,sum(i.width+9 for _,i in row)*z); H1=max(b.height for b in big)*Z+30; H2=max(i.height for _,i in row)*z+60
W=Image.new('RGB',(w,H1+H2),bg); d=ImageDraw.Draw(W); X=2*Z
for b in big: W.paste(on(b).resize((b.width*Z,b.height*Z),0),(X,H1-b.height*Z-6)); X+=(b.width+5)*Z
X=3*z
for t,i in row: W.paste(on(i).resize((i.width*z,i.height*z),0),(X,H1+H2-i.height*z-8)); d.text((X,H1+H2-i.height*z-36),t,font=F,fill=(232,224,196)); X+=(i.width+9)*z
W.save(sys.argv[1]); print(W.size)
