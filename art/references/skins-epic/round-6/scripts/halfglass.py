# halfglass.py: a trial: the white plates of the second hero as glass, warm on the side of the day, cool on the side of the night, their golden rims as dark lead
from PIL import Image
im=Image.open('base-b.png').convert('RGBA'); p=im.load(); lum=lambda c:.3*c[0]+.59*c[1]+.11*c[2]
rgb=lambda h:tuple(int(h[i:i+2],16) for i in (0,2,4))
DAY=[(60,'5a2408'),(100,'a04a10'),(130,'d88020'),(165,'f4b03a'),(200,'ffd766'),(225,'ffeb9c'),(256,'fffbe2')]
NIGHT=[(60,'101c50'),(100,'20409a'),(130,'3a6cc8'),(165,'62a0e8'),(200,'94ccf8'),(225,'c4e8ff'),(256,'f2fcff')]
LEAD=[(90,'1c1814'),(130,'2c2620'),(170,'443c32'),(215,'5e5446'),(256,'7c705e')]
pick=lambda R,l:rgb(next(h for t,h in R if l<t)); n=[0,0]
for y in range(26,95):
    for x in range(18,80):
        c=p[x,y]
        if not c[3] or lum(c)<58: continue
        if y<36 and (x<20 or x>76): continue
        sat=max(c[:3])-min(c[:3]); skin=c[0]>c[2]+45 and y<33 and 44<=x<=52
        if skin: continue
        white=sat<=26 and lum(c)>=120; beige=c[0]>c[2]+26 and c[1]>c[2]+14 and c[0]-c[1]<62 and lum(c)>=62 and not (c[0]>240 and c[2]<90)
        blue=c[2]>c[0]+8 and lum(c)>130 and sat<60 and x<64
        if white or blue: p[x,y]=(*pick(DAY if x<=46 else NIGHT,lum(c)),255); n[0]+=1
        elif beige: p[x,y]=(*pick(LEAD,lum(c)),255); n[1]+=1
im.save('trial-half.png'); print(n)
