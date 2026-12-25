# near.py <who> <z> <out> x0,y0,x1,y1 k,k,k,k [cols]: chosen frames of g-<who>-k.png in one crop, with a coordinate grid every ten pixels
import sys
from PIL import Image,ImageDraw
who,z,out,box,ks=sys.argv[1],int(sys.argv[2]),sys.argv[3],[int(v) for v in sys.argv[4].split(',')],[int(v) for v in sys.argv[5].split(',')]
cols=int(sys.argv[6]) if len(sys.argv)>6 else 4
x0,y0,x1,y1=box; w,h=(x1-x0)*z,(y1-y0)*z; rows=-(-len(ks)//cols)
W=Image.new('RGB',(cols*(w+8),rows*(h+8)),(200,200,200)); d=ImageDraw.Draw(W)
for i,k in enumerate(ks):
    im=Image.open(f'g-{who}-{k}.png').convert('RGBA').crop((x0,y0,x1,y1)); b=Image.new('RGBA',im.size,(58,66,50,255)); b.alpha_composite(im)
    X,Y=(i%cols)*(w+8),(i//cols)*(h+8); W.paste(b.convert('RGB').resize((w,h),0),(X,Y))
    for x in range(x0,x1):
        if x%10==0: d.line([(X+(x-x0)*z,Y),(X+(x-x0)*z,Y+h)],fill=(150,0,150)); d.text((X+(x-x0)*z+1,Y),str(x),fill=(255,255,255))
    for y in range(y0,y1):
        if y%10==0: d.line([(X,Y+(y-y0)*z),(X+w,Y+(y-y0)*z)],fill=(150,0,150)); d.text((X,Y+(y-y0)*z),str(y),fill=(255,255,255))
W.save(out); print(W.size)
