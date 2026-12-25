# guide.py: seven plain vertical planks with grain, a few knots and cracks, as PixelLab's reference for the ground of the notice board
import math,random
from PIL import Image
random.seed(7); W=H=168; WID=[25,23,24,22,26,24,24]; im=Image.new('RGB',(W,H)); p=im.load(); x0=0; KNOTS={0:[(11,118,4)],2:[(13,40,5)],3:[(9,140,3)],5:[(12,84,5)]}; CRACK={1:[(14,20,46)],4:[(8,96,52),(18,10,30)],6:[(15,60,40)]}
for i,w in enumerate(WID):
    tone=random.choice((-6,-3,0,3,5)); lines=[(random.uniform(2,w-3),random.uniform(-14,12),random.uniform(0,6),random.uniform(.6,1.8)) for _ in range(w//3)]
    for y in range(H):
        for x in range(w):
            u=x; push=0
            for kx,ky,r in KNOTS.get(i,()):
                d=math.hypot((x-kx),(y-ky)/2.2)
                push+=(x-kx)/(abs(x-kx)+.5)*3.2*math.exp(-(d/(r*1.6))**2)
            v=0
            for lx,a,ph,s in lines: d=abs(u-push-(lx+1.3*math.sin(y/27+ph)+.6*math.sin(y/9+ph*2))); v+=a*max(0,1-d/s)
            for kx,ky,r in KNOTS.get(i,()):
                d=math.hypot(x-kx,(y-ky)/1.35)
                if d<r: v=-16 if d<r*.5 or r-1.2<d else -6
            for cx,cy,l in CRACK.get(i,()):
                if cy<=y<cy+l and abs(x-(cx+.8*math.sin(y/11)))<.6: v=-26
            b=66+tone+v
            if x==0: b=18
            elif x==1: b=30
            elif x==w-1: b=44
            p[x0+x,y]=(int(max(12,b)),int(max(8,b*.66)),int(max(5,b*.42)))
    x0+=w
im.save('planks-guide.png'); im.resize((840,840),0).save('v1.png')
