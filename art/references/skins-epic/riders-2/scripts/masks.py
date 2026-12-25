# masks.py: the inputs of the first order: the composed figures and the masks PixelLab draws in (thigh, knee, forearm, fist; her cloak's lower edge)
import sys
from PIL import Image
from compose import *
KEEP={'dm':[(50,70),(66,70),(66,76),(60.6,85),(50,86.6),(48,85)],'gm':[(44,69),(70,69),(69,78),(64,86),(57,93),(50,101),(40,99)],'gf':[(44,69),(69,69),(68,78),(65,88),(61,99),(48,97),(42,90)]}
LEG={'dm':[(84,76),(91,76),(91,88),(75,88),(75,80),(84,80)],'gm':[(74,74),(92,74),(92,98),(76,98)],'gf':[(74,74),(92,74),(92,97),(78,97)]}
OUT={}
for n,f in (('dm',dm),('gm',gm),('gf',gf)):
    im,M,A,L=f(); p=im.load(); keep=poly(KEEP[n]); B=grow(M,1)|grow(A,2)|{v for v in poly(LEG[n])}
    if n=='gf': B|={v for v in poly([(8,95),(20,98),(26,99.6),(34,97),(40,92),(43,95),(36,104),(26,105),(12,103)])}
    top={'dm':[(40,0),(76,0),(77,56.6),(74.6,57),(74.6,71),(40,71)],'gm':[(40,0),(81,0),(81,52),(74,53),(73,60),(73,69.4),(40,69.4)],'gf':[(40,0),(81,0),(81,52),(74,54),(73,60),(73,70),(40,70)]}[n]
    B={v for v in B if v not in keep and v not in poly(top) and 0<=v[0]<128 and 0<=v[1]<128}; m=Image.new('L',(128,128),0)
    for v in B: m.putpixel(v,255)
    im.save(f'epic-sit-{n}.png'); m.save(f'epic-sit-{n}-mask.png'); OUT[n]=(im,B)
if __name__=='__main__':
    z=9; W=Image.new('RGB',(3*(98*z+8),2*(108*z+8)),(90,90,90))
    for i,n in enumerate(OUT):
        im,B=OUT[n]; g=Image.new('RGBA',im.size,(58,66,50,255)); g.alpha_composite(im); g=g.convert('RGB'); W.paste(g.crop((6,4,104,112)).resize((98*z,108*z),0),(i*(98*z+8),0)); t=g.copy()
        for v in B: t.putpixel(v,(255,0,200))
        W.paste(t.crop((6,4,104,112)).resize((98*z,108*z),0),(i*(98*z+8),108*z+8))
    W.save('v1.png'); print(W.size)
