# inputs7.py: the woman of the Zmierzchnica gets the man's mask: two inputs with their masks (white = drawn anew)
import sys
from PIL import Image
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art3']
from finish3 import inside
S='/tmp/claude-0/s/948221237035/scratchpad/skins/'; O='/tmp/claude-0/s/948221237035/scratchpad/invwt/art/inputs/skins/'
def poly(P): return {(x,y) for y in range(128) for x in range(96) if inside(P,x+.5,y+.5)}
def save(im,M,name):
    m=Image.new('L',(96,128),0); q=m.load()
    for v in M: q[v]=255
    im.save(O+name+'.png'); m.save(O+name+'-mask.png'); print(name,m.getbbox(),len(M))
    g=Image.new('RGBA',im.size,(58,66,50,255)); g.alpha_composite(im); r=Image.new('RGBA',im.size,(255,0,255,255)); r.putalpha(m.point(lambda v:140 if v else 0)); g.alpha_composite(r); return g.convert('RGB')
man=Image.open(S+'ocena2/cien-B-gra.png').convert('RGBA'); C=Image.open(S+'ocena5/cma-kobieta-C-gra.png').convert('RGBA'); D=Image.open(S+'ocena5/cma-kobieta-D-gra.png').convert('RGBA')
if __name__=='__main__':
    c=C.load(); gold=lambda q:q[0]>150 and q[1]>90 and q[2]<140 and q[0]-q[2]>70 and not (q[0]>220 and q[1]<190 and q[2]>90)
    M={v for v in poly([(42,18.4),(53,18.4),(54,21),(54,26),(52.6,28.4),(49,28.9),(45.6,28.9),(43,27.6),(41.4,25),(41.4,21)])}
    M-={(x,y) for x,y in M if y<=20 and gold(c[x,y])}
    a=save(C,M,'epic-moth7-a')
    # the second: the man's hood, mask and fur on the woman's body; below the mask and beside the hood PixelLab draws her mouth, chin, neck and hair
    im=D.copy(); p,m=im.load(),man.load()
    for y in range(0,43):
        for x in range(96): p[x,y]=m[x,y]
    face=poly([(45,27.4),(48.4,25.6),(51.6,24.6),(54.4,25),(54.6,30),(52,33),(51,37),(43.6,37),(43,32),(43.4,28.6)])
    keep={(x,y) for x,y in face if y<=26 and p[x,y][0]>200 and p[x,y][2]>150}
    left=poly([(40.6,28),(43.6,29),(44,37),(44.6,46),(43,53),(39.6,52),(39.6,44),(38.6,36)]); right=poly([(54,30),(57.4,28),(59.4,34),(59.6,43),(58,53),(54,54),(53.4,45),(52,38)])
    b=save(im,(face-keep)|left|right,'epic-moth7-b')
    W=Image.new('RGB',(4*(44*10+6),60*10),(90,90,90))
    for k,g in enumerate((Image.alpha_composite(Image.new('RGBA',C.size,(58,66,50,255)),C).convert('RGB'),a,Image.alpha_composite(Image.new('RGBA',C.size,(58,66,50,255)),im).convert('RGB'),b)): W.paste(g.crop((28,0,72,60)).resize((440,600),0),(k*446,0))
    W.save('v-in.png'); print(W.size)
