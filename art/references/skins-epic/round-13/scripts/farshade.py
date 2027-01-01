# the far arm's colours: skin and bandage in the shade; the black cloth of the sleeve a step lighter than the trousers behind it, so that it reads as cloth; its white edge only a grey one
from lib import *
import parts as p
CLOTH={'212123':'34343a','1b1a1c':'2a2a2f','121215':'1d1d21','2c2c30':'3e3e45','212122':'34343a'}
def shade(D,trim=.60,skin=.62,band=.74):
    out={}
    for (x,y),c in D.items():
        l=lum(c)
        if l<9: out[x,y]=c
        elif l<30 and c[0]>c[2]+8: out[x,y]=H('1a0708')
        elif p.warm(c): out[x,y]=tuple(int(q*skin) for q in c[:3])+(255,)
        elif l<60: h=HX(c); out[x,y]=H(CLOTH.get(h) or ('34343a' if l>28 else '2a2a2f' if l>21 else '1d1d21'))
        else: out[x,y]=tuple(int(q*(band if x in range(0,999) else trim)) for q in c[:3])+(255,)
    return out
