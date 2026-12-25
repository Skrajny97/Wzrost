# crown3.py: the walk's own crown (its four rays fan out) at the head's scale on the finished riders, as a pattern, and the mask of the crown alone
from PIL import Image
from heads3 import layer,soft_at,poly,grow,CL,H
from fin import finish,gold,lum
J={'gm':('gniew-niebios-on-1','../ride2/w-gm-4.png',[(50,4),(80,4),(80,20),(75.4,25),(57,25),(57,22)],(66,25),(41,27),(30,9,53,27)),
   'gf':('gniew-niebios-ona-1','../ride2/w-gf-4.png',[(50,4),(80,4),(80,21),(76.4,26),(58,26),(58,23)],(67,26),(40,28),(29,8,52,28))}
z=12; W=Image.new('RGB',(4*(30*z+4),34*z),(90,90,90)); i=0
for n,(r,f,P,a,b,box) in J.items():
    im=finish(r); p=im.load(); L=soft_at(layer(f,P,(128,128)),.85,a,b); q=L.load()
    for y in range(8,box[3]):
        for x in range(box[0],box[2]): p[x,y]=q[x,y] if q[x,y][3] else CL
    M={(x,y) for x in range(box[0],box[2]) for y in range(box[1],box[3])}; m=Image.new('L',im.size,0)
    for v in M: m.putpixel(v,255)
    im.save(f'epic-crown-{n}.png'); m.save(f'epic-crown-{n}-mask.png')
    for t in (0,1):
        g=Image.new('RGBA',im.size,(58,66,50,255)); g.alpha_composite(im); g=g.convert('RGB')
        if t: [g.putpixel(v,(255,0,200)) for v in M]
        W.paste(g.crop((26,8,56,42)).resize((30*z,34*z),0),(i*(30*z+4),0)); i+=1
W.save('v1.png'); print(W.size)
