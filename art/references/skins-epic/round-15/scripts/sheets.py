# sheets.py <folder>: obok.png (her portrait, her walk, his accepted walk and the accepted women walking, one scale, one ground) and klatki.png (the eight frames in two rows, large)
import sys
from PIL import Image,ImageDraw,ImageFont
from where import N,R
BG=(98,104,114); FONT='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'; S=R+'art/references/skins-epic/'
op=lambda f:Image.open(f).convert('RGBA')
def beside(out,Z=6,gap=10):
    W=R+'src/client/art/walkers/skin-'; one=lambda f:op(f).crop((0,0,128,128))
    A=[('portret',op(S+'round-12/bogini-2.png')),('chód',one(N+'finals/smierc-ona-chod-gra.png')),('on (przyjęty)',one(S+'round-14/finals/smierc-on-chod-gra.png')),('Gniew Niebios',one(W+'wrath-of-heavens-female.png')),('Duch Gór',one(W+'mountain-spirit-female.png')),('Ptak z Wyraju',one(W+'bird-of-vyraj-female.png')),('Żywy Witraż',one(W+'living-glass-female.png')),('Zmierzchnica',one(W+'moth-female.png'))]
    B=[(n,im.crop(im.getchannel('A').getbbox())) for n,im in A]; h=max(b.height for _,b in B)+8; w=sum(b.width+gap for _,b in B)+gap
    o=Image.new('RGB',(w*Z,(h+14)*Z),BG); d=ImageDraw.Draw(o); f=ImageFont.truetype(FONT,7*Z); x=gap
    d.rectangle((0,h*Z,w*Z,(h+14)*Z),fill=(80,85,94))
    for n,b in B:
        g=b.resize((b.width*Z,b.height*Z),0); o.paste(g,(x*Z,(h-b.height)*Z),g); l=d.textlength(n,font=f); d.text((x*Z+(b.width*Z-l)/2,(h+3)*Z),n,font=f,fill=(236,236,236)); x+=b.width+gap
    o.save(out,optimize=True); print(out,o.size)
def frames(out,Z=8):
    s=op(N+'finals/smierc-ona-chod-gra.png'); F=[s.crop((128*k,0,128*k+128,128)) for k in range(8)]; X=[f.getchannel('A').getbbox() for f in F]; x0,x1,y0=min(b[0] for b in X)-3,max(b[2] for b in X)+3,min(b[1] for b in X)-3
    w,h=(x1-x0)*Z,(126-y0)*Z; o=Image.new('RGB',(4*w,2*h),BG); d=ImageDraw.Draw(o); t=ImageFont.truetype(FONT,5*Z)
    for k,f in enumerate(F): g=f.crop((x0,y0,x1,126)); g=g.resize((g.width*Z,g.height*Z),0); o.paste(g,((k%4)*w,(k//4)*h),g); d.text(((k%4)*w+2*Z,(k//4)*h+Z),str(k+1),font=t,fill=(236,236,236))
    o.save(out,optimize=True); print(out,o.size)
if __name__=='__main__': beside(sys.argv[1]+'/obok.png'); frames(sys.argv[1]+'/klatki.png')
