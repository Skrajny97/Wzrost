# sheets.py <folder>: obok.png (portrait, walk, both riders, two accepted walks, one scale, one ground) and klatki.png (the eight frames in a row, six times larger)
import os,sys
from PIL import Image,ImageDraw,ImageFont
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../../../../'); N=R+'art/references/skins-epic/round-13/finals/smierc-on-'
BG=(98,104,114); FONT='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
op=lambda f:Image.open(f).convert('RGBA'); WALK=[op(N+'chod-gra.png').crop((128*k,0,128*k+128,128)) for k in range(8)]
def beside(out,Z=5,gap=9):
    W=R+'src/client/art/walkers/skin-'; A=[('portret',op(R+'art/references/skins-epic/round-12/smierc-1.png')),('chód',WALK[0]),('jazda 1',op(N+'jezdziec-1-gra.png')),('jazda 2',op(N+'jezdziec-2-gra.png')),('Gniew Niebios (w grze)',op(W+'wrath-of-heavens-male.png').crop((0,0,128,128))),('Duch Gór (w grze)',op(W+'mountain-spirit-male.png').crop((0,0,128,128)))]
    B=[(n,im.crop(im.getchannel('A').getbbox())) for n,im in A]; h=max(b.height for _,b in B)+8; w=sum(b.width+gap for _,b in B)+gap
    o=Image.new('RGB',(w*Z,(h+14)*Z),BG); d=ImageDraw.Draw(o); f=ImageFont.truetype(FONT,7*Z); x=gap
    d.rectangle((0,(h)*Z,w*Z,(h+14)*Z),fill=(80,85,94))
    for n,b in B:
        g=b.resize((b.width*Z,b.height*Z),0); o.paste(g,(x*Z,(h-b.height)*Z),g); l=d.textlength(n,font=f); d.text((x*Z+(b.width*Z-l)/2,(h+3)*Z),n,font=f,fill=(236,236,236)); x+=b.width+gap
    o.save(out,optimize=True); print(out,o.size)
def frames(out,Z=6):
    F=WALK; x0=min(f.getchannel('A').getbbox()[0] for f in F)-3; x1=max(f.getchannel('A').getbbox()[2] for f in F)+3; y0=min(f.getchannel('A').getbbox()[1] for f in F)-3
    o=Image.new('RGB',(8*(x1-x0)*Z,(126-y0)*Z),BG)
    for k,f in enumerate(F): g=f.crop((x0,y0,x1,126)); g=g.resize((g.width*Z,g.height*Z),0); o.paste(g,(k*(x1-x0)*Z,0),g)
    o.save(out,optimize=True); print(out,o.size)
if __name__=='__main__': beside(sys.argv[1]+'/obok.png'); frames(sys.argv[1]+'/klatki.png')
