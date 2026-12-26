# mend2.py: the four masks: A's head and cloak, B's head and train
from PIL import Image
from mend_lib import poly,load,save
from hint import H,CL,seg
import hint2
def head(base,n,dx,dy):
    im=load(base); p=im.load(); hint2.collar(p,poly,dx,dy); hint2.crown(p,dx,dy); hint2.face(p,dx,dy); D=lambda P:[(x+dx,y+dy) for x,y in P]
    save(im,poly(D([(56,-2),(84,-2),(84,26),(78.6,28),(78.6,38),(83,40),(83,50),(74,49),(72,50),(45,50),(45,37),(50,34.6),(62,33.6),(64,29),(62,27.4),(58,25)])),n)
head('a-3.png','a-head',0,0); head('b-1.png','b-head',5,1)
im=load('a-3.png'); p=im.load()
for x,y in seg([(50,55),(49,60),(47,64),(47,69),(44,74),(45,79),(41,85),(41,90),(38,95),(38,101)]): p[x,y]=H('f0c04a'); p[x+1,y]=H('fffdf0')
for S in ([(48,66),(50,70),(50,73)],[(43,81),(40,83)],[(41,91),(43,94),(43,97)]):
    for x,y in seg(S): p[x,y]=H('f6d56a')
save(im,poly([(49,49.6),(55,49.6),(53,62),(52,80),(51.6,101),(54,104),(48,121),(12,121),(12,104),(24,95),(34,92),(40,76),(46,58)]),'a-cloak')
im=load('b-1.png'); p=im.load()
for v in poly([(4,112),(15.6,112),(15.6,124),(4,124)]): p[v]=CL
save(im,poly([(4,106),(22,106),(34,104),(44,107),(48,114),(46,124),(4,124)]),'b-train')
z=8; N=['a-head','a-cloak','b-head','b-train']; W=Image.new('RGB',(4*(100*z+6),126*z),(90,90,90))
for i,n in enumerate(N):
    g=Image.new('RGBA',(128,128),(40,48,34,255)); g.alpha_composite(Image.open(f'epic-wrath-{n}.png').convert('RGBA')); m=Image.open(f'epic-wrath-{n}-mask.png').load(); q=g.load()
    for y in range(128):
        for x in range(128):
            if m[x,y] and (x+y)%4==0: q[x,y]=(255,0,200,255)
    W.paste(g.convert('RGB').crop((4,0,104,126)).resize((100*z,126*z),0),(i*(100*z+6),0))
W.save('v1.png'); print(W.size)
