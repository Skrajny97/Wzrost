# mwguide2.py: a second, calmer pattern for the mountain woman: only parts that PixelLab drew itself, in her colours: the bird woman's body and hair, his combed-back crown of the head, Gniew's woman's profile with a blue eye. No moss, no fur, no braid of mine: those come from the words and the portrait
from mwguide import *
import birdwlayers as bl
P=bl.parts(); p={}
def steel(c,l): return ramp(STEEL,l/235)
A3=load('bf-a3.png').load()
for y in range(36,128):
    for x in range(44,94):
        c=A3[x,y]
        if not c[3] or red(c) and y<72: continue
        h,s,b=hue(c); l=lum(c)
        if l<14: p[x,y]=K
        elif y>=70 and h<34 and s>.2 or y>=68 and x>78 and c[0]>c[2]+14: p[x,y]=ramp(STEEL,l/300)
        elif y>=113: p[x,y]=ramp(BROWN,l/120)
        elif 78<=y<=93 and x>=66 or 83<=y<=93: p[x,y]=ramp(OLIVE,l/165)
        elif 62<=y<=66 and h<75 and 58<=x<=71: p[x,y]=ramp(BROWN,l/190)
        elif 100<h<205 and s>.3: p[x,y]=ramp(STEEL,(l/150)**.95)
        elif h<75 and s>.2: p[x,y]=ramp(STEEL,min(1,.50+l/480))
        else: p[x,y]=ramp(OLIVE if y>84 else STEEL,l/150)
for v,c in bl.dic(0).items() if hasattr(bl,'dic') else (): pass
WHITE=[(0,'2a3d52'),(.14,'556b7c'),(.34,'8f9da5'),(.55,'c4cfd2'),(.76,'eef6f8'),(1,'ffffff')]
for v,c in P['hair'].items():
    if v not in p: p[v]=ramp(WHITE,min(1,(lum(c)-14)/112))
for v,c in {**P['lock2'],**P['lock']}.items(): p[v]=ramp(WHITE,min(1,(lum(c)-14)/112))
for y in range(18,36):
    for x in range(48,70):
        c=M[x,y]
        if c[3] and max(c[:3])-min(c[:3])<44 and lum(c)>88 and not (y>=29 and x>57) and not (x<52 and y<24): p[x+4,y]=c
for x,y in FACE:
    c=G[x,y]
    if c[3] and c[0]>c[2] and lum(c)>12 and y>=27: p[x-3,y-2]=H('eab087') if c[2]<110 and c[0]>200 and c[1]>140 else c
for x in range(65,72): p[x,24]=H('eab087')
for v,h in {(66,28):'2b2320',(67,28):'2b2320',(68,28):'2b2320',(69,28):'2b2320',(70,28):'2b2320',(67,29):'ffffff',(68,29):'3f8fe8',(69,29):'2a6fd0',(66,26):'8f9a9e',(67,26):'8f9a9e',(68,26):'8f9a9e',(69,26):'8f9a9e',(70,33):'a3503f',(71,33):'a3503f',(70,34):'b5624c',(71,34):'b5624c',(65,30):'eab087',(65,31):'eab087',(66,31):'eab087',(66,32):'eab087',(65,32):'eab087',(64,33):'dd9c74',(65,33):'eab087'}.items(): p[v]=H(h)
for v in [v for v in p if v[1]<17 or v[0]>=75 and v[1]<44 and lum(p[v])<60]: p.pop(v)
im2=Image.new('RGBA',(128,128),CL); q=im2.load()
for v,c in p.items():
    if 0<=v[0]<128 and 0<=v[1]<128: q[v]=c
for x in range(1,127):
    for y in range(1,127):
        if q[x,y][3] and lum(q[x,y])>30:
            for a,b in N4:
                if not q[x+a,y+b][3]: q[x+a,y+b]=K
for x in range(8,62):
    for y in range(20,72):
        if q[x,y][3] and lum(q[x,y])<12 and sum(1 for a,b in N8 if q[x+a,y+b][3] and lum(q[x+a,y+b])>120)>=5: q[x,y]=H('c4cfd2')
specks(im2,12)
if __name__=='__main__':
    im2.save('in/skin2-mountain-female-guide-2.png'); print(im2.getbbox(),row([im2,'w-bf-3.png'],(0,8,96,126),'v1.png',2,10))
