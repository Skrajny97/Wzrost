# look.py <out> <winter 0|1> <pictures…>: each candidate at x3 raw and as the board mutes it, then on the board at x3 (piece round the gate) and the whole board at x1
import sys
from PIL import Image
from board import board,tone
out,win=sys.argv[1],sys.argv[2]=='1'; F=sys.argv[3:]; BG=(214,234,250,255) if win else (44,112,38,255)
def cut(f): im=Image.open(f).convert('RGBA'); return im.crop(im.getchannel('A').getbbox())
P=[cut(f) for f in F]; z=3; w=132*z; W=Image.new('RGB',(len(P)*(w+6),2*(124*z+6)),(90,90,90))
for i,im in enumerate(P):
    for j,(q,bg) in enumerate(((im,BG),(tone(im,'day',True),tone(Image.new('RGBA',(1,1),BG),'day',False).getpixel((0,0))))):
        g=Image.new('RGBA',(132,124),bg); g.alpha_composite(q,(max(0,(132-im.width)//2),max(0,(124-im.height)//2))); W.paste(g.convert('RGB').resize((w,124*z),0),(i*(w+6),j*(124*z+6)))
W.save(out+'-a.png'); print([im.size for im in P],[len(im.getcolors(9999)) for im in P])
b=(60,0,384,300); W=Image.new('RGB',(len(P)*((b[2]-b[0])*2+6),2*((b[3]-b[1])*2+6)),(90,90,90))
for i,im in enumerate(P):
    for j,part in enumerate(('day','night')): W.paste(board(win,part,im).crop(b).resize(((b[2]-b[0])*2,(b[3]-b[1])*2),0),(i*((b[2]-b[0])*2+6),j*((b[3]-b[1])*2+6)))
W.save(out+'-b.png')
W=Image.new('RGB',(len(P)*390,768),(90,90,90))
for i,im in enumerate(P): W.paste(board(win,'day',im),(i*390,0))
W.save(out+'-c.png')
