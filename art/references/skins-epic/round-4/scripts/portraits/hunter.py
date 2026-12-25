# hunter.py: the face of Łowca Smoków B painted again, by hand; everything outside the face stays to the pixel
import sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art2']
from PIL import Image
from finish import hx, put
S='/tmp/claude-0/s/948221237035/scratchpad/skins/'
K='1a0f0d'; D='2c1b16'; B='3d2820'         # the brow, the beard in shade and in light
L,M,N,O,P='eab087','cb8e71','b27460','97653f','6d4939'
F={
'a':{18:(47,f'{O} {M} {L} {L} {L} {M} .'),
     19:(46,f'{N} {L} {L} {L} {L} {L} {L} {N}'),
     20:(46,f'{M} {L} {L} {L} {L} {L} {L} {M}'),
     21:(45,f'{D} {K} {K} {M} {L} {M} {K} {K} {K} {D}'),
     22:(45,f'{D} {P} 4a2015 {K} {M} {K} 4a2015 4a2015 {P} {D}'),
     23:(45,f'{D} fff6cc ff6a08 {P} {L} {P} fff6cc ff6a08 {P} {D}'),
     24:(45,f'{D} ee8a44 {M} {M} {L} {N} f29a55 ee8a44 {M} {P}'),
     25:(45,f'{D} {M} {L} {L} {L} {N} {L} {L} {M} {P}'),
     26:(45,f'{D} {N} {M} {O} {N} {O} {M} {M} {N} {D}'),
     27:(45,f'{K} {B} {B} {B} {B} {B} {B} {N} {B} {D}'),
     28:(45,f'{K} {D} {B} 9c5244 9c5244 {B} {B} {B} {D} {K}'),
     29:(46,f'{K} {D} {B} {B} {B} {B} {D} {K}'),
     30:(47,f'{K} {D} {D} {D} {D} {K}')},
'b':{18:(47,f'{O} {M} {L} {L} {L} {M} .'),
     19:(46,f'{N} {L} {L} {L} {L} {L} {L} {N}'),
     20:(46,f'{M} {L} {L} {L} {L} {L} {L} {M}'),
     21:(45,f'{D} {K} {K} {L} {L} {L} {K} {K} {K} {D}'),
     22:(45,f'{D} fff6cc ff6a08 {K} {L} {K} fff6cc ff6a08 {K} {D}'),
     23:(45,f'{D} ffb050 c83a08 {P} {L} {P} ffb050 c83a08 {P} {D}'),
     24:(45,f'{D} {M} {M} {M} {L} {N} {L} {M} {M} {P}'),
     25:(45,f'{D} {L} {L} {L} {L} {N} {L} {L} {M} {P}'),
     26:(45,f'{D} {M} {L} {O} {M} {O} {L} {M} {N} {D}'),
     27:(45,f'{K} {N} {M} {M} {M} {M} {M} {N} {O} {D}'),
     28:(46,f'{O} {N} 8a4234 8a4234 8a4234 {N} {O} {D}'),
     29:(46,f'{K} {O} {N} {M} {N} {O} {D} {K}'),
     30:(47,f'{K} {O} {O} {O} {K} {K}')},
'c':{18:(47,f'{O} {M} {L} {L} {L} {M} .'),
     19:(46,f'{N} {L} {L} {L} {L} {L} {L} {N}'),
     20:(46,f'{M} {L} {L} {L} {L} {L} {L} {M}'),
     21:(45,f'{D} {K} {K} {K} {L} {K} {K} {K} {K} {D}'),
     22:(45,f'{D} fff6cc ff6a08 {P} {L} {P} fff6cc ff6a08 {P} {D}'),
     23:(45,f'{D} f29a55 e06020 {M} {L} {N} f29a55 e06020 {N} {P}'),
     24:(45,f'{D} {M} {L} {L} {L} {N} {L} {L} {M} {P}'),
     25:(45,f'{D} {L} {L} {L} {L} {N} {L} {L} {M} {P}'),
     26:(45,f'{D} {N} {M} {O} {N} {O} {M} {M} {N} {D}'),
     27:(45,f'{K} {O} {B} {B} {B} {B} {B} {N} {O} {D}'),
     28:(45,f'{K} {D} {N} 9c5244 9c5244 {N} {B} {B} {D} {K}'),
     29:(46,f'{K} {B} {B} {N} {B} {B} {D} {K}'),
     30:(47,f'{K} {D} {B} {D} {K} {K}')}}
R='8a3a1c'; R2='5e2614'                     # the embers of his armour light the edge of his beard from below
F['d']={**F['a'],24:(45,f'{D} f29a55 {M} {M} {L} {N} {L} f29a55 {M} {P}'),
     26:(45,f'{D} {N} {M} {O} {N} {O} {M} {L} {N} {D}'),
     27:(45,f'{K} {O} {B} {B} {B} {B} {B} {M} {O} {D}'),
     28:(45,f'{K} {D} {B} 9c5244 9c5244 {B} {B} {O} {B} {K}'),
     29:(46,f'{R2} {D} {B} 5a3c30 {B} {B} {D} {K}'),
     30:(47,f'{R2} {R} {R} {R2} {D} {K}')}
F['e']={**F['d'],21:(45,f'{D} {K} {K} {M} {L} {M} {K} {K} {K} {K}'),
     22:(45,f'{D} 4a2015 {K} {K} {M} {K} {K} 4a2015 4a2015 {D}'),
     23:(45,f'{D} fff6cc ff5a00 {P} {L} {P} fff6cc ff5a00 ffc050 {D}'),
     24:(45,f'{D} ff9a4a {M} {M} {L} {N} {M} ff9a4a {M} {P}')}
def make(v):
    im=Image.open(S+'ocena3/smoczy-B-gra.png').convert('RGBA'); p=im.load(); put(p,F[v]); return im
if __name__=='__main__':
    A=[make(v) for v in 'ade']+[Image.open(S+'ocena3/smoczy-B-gra.png').convert('RGBA'),Image.open(S+'ocena2/wojownik-A-gra.png').convert('RGBA'),Image.open(S+'ocena2/mag-A-gra.png').convert('RGBA')]
    box=[(36,8,72,44)]*4+[(42,16,78,52),(32,14,68,50)]
    z=9; W=Image.new('RGB',(6*(36*z+6),36*z+6+128*2+6+130),(90,90,90))
    def g(i,z): b=Image.new('RGBA',i.size,(26,33,20,255)); b.alpha_composite(i); return b.convert('RGB').resize((i.width*z,i.height*z),0)
    for k,(i,b) in enumerate(zip(A,box)):
        X=k*(36*z+6); W.paste(g(i.crop(b),z),(X,0)); W.paste(g(i,2),(X,36*z+6)); W.paste(g(i,1),(X+20,36*z+6+256+4))
    W.save('view.png'); print(W.size)
