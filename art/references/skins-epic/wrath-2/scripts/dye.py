# dye.py: the new Gniew Niebios in the portrait's own colours: robe indigo-violet 240-245 degrees with black folds, a clear middle and a cool light; A's cloak a calmer violet; trousers navy; boots brown-grey with a readable cuff
from PIL import Image
from mend_lib import poly
from hint2 import lum
from tint import ramp,CLOAK_A
ROBE=[(0,'04040b'),(.18,'0f0f25'),(.40,'232145'),(.62,'383662'),(.82,'575988'),(1,'888bb2')]
CLOAK=[(0,'08050f'),(.18,'160f2b'),(.40,'292045'),(.62,'3e3264'),(.82,'5a4a84'),(1,'7a69a3')]
NAVY=[(0,'05070f'),(.3,'0e1930'),(.65,'21304a'),(1,'35507a')]
BOOT=[(0,'060505'),(.25,'1d1b1a'),(.5,'33302e'),(.75,'4c433f'),(1,'5e534d')]
lining0=lambda c: c[0]>c[1]+8 and c[2]>c[1]+8
def dye(im,design):
    """`im` in PixelLab's own colours (best-*.png)."""
    p=im.load(); out=im.copy(); q=out.load(); A=design=='A'; dx,dy=(0,0) if A else (5,1); C=poly(CLOAK_A) if A else set()
    boots=poly([(47,99),(80,99),(80,110),(88,116),(88,126),(47,126)]) if A else poly([(48,98),(86,98),(86,106),(104,114),(104,126),(48,126)])
    legs=poly([(66,80),(78,72),(78,102),(62,102)]) if A else poly([(68,84),(76,72),(88,80),(92,102),(64,102)])
    for y in range(47,128):
        for x in range(128):
            c=p[x,y]
            if not c[3]: continue
            r,g,b=c[:3]; L=lum(c)
            if (x,y) in boots and abs(r-b)<16 and L<75 and not lining0(c): t=max(0,min(1,(L-6)/44)); q[x,y]=ramp(BOOT,t)+(255,); continue
            if (x,y) in legs and b>r+6 and g>r+4 and L<70: t=max(0,min(1,(L-8)/42)); q[x,y]=ramp(NAVY,t)+(255,); continue
            if y<(50 if x<73+dx else 47): continue
            lining=not A and L<44 and r>g+8 and b>g+8
            if (b>g and 4<L<84 and b-min(r,g)>=6 and g-r<8) or lining:
                t=max(0,min(1,(L-9)/57))**1.05; R=CLOAK if (x,y) in C else ROBE; n=ramp(R,t*.55 if lining else t)
                f=1
                if A and x<53: f=max(0,min(1,(106-y-(52-x)*.35)/12))
                if not A: f=max(0,min(1,(x-26-(y-104)*.2)/14))
                q[x,y]=tuple(round(c[i]*(1-f)+n[i]*f) for i in range(3))+(255,)
    return out
if __name__=='__main__':
    from row import row
    for d in 'AB': dye(Image.open(f'best-{d}.png').convert('RGBA'),d).save(f'dye-{d}.png')
    P='../../invwt/src/client/art/portraits/skin-wrath-of-heavens-male.png'; pp=Image.open(P).convert('RGBA'); z=Image.new('RGBA',(128,128)); z.paste(pp,(16,0)); z.save('portrait128.png')
    print(row(['portrait128.png','tint-A.png','dye-A.png','dye-B.png'],(4,0,112,126),'v1.png',4,7))
