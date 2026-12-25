# the second pattern of the Dragon Slayer: the clawed wings, the body and the boots of draft four, the lowered arm of draft one, the whole bow upright, the arrow to the ground
import sys, math
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art2','/tmp/claude-0/s/948221237035/scratchpad/skins/art3']
from PIL import Image, ImageDraw
import finish as f
from dragon_pattern import bow, flame
hx=f.hx
def cut(im,polys):
    m=Image.new('L',im.size,0); d=ImageDraw.Draw(m)
    for q in polys: d.polygon(q,fill=255)
    o=Image.new('RGBA',im.size,(0,0,0,0)); o.paste(im,(0,0),m); return o
BODY=[[(24,24),(26,14),(36,4),(46,4),(45,20),(41,28),(40,36),(36,44),(27,48),(22,48),(23,40)],[(45,14),(59,13),(60,26),(60,30),(70,32),(71,40),(64,44),(66,56),(64,62),(68,78),(70,84),(68,92),(68,108),(78,115),(78,119),(58,119),(56,96),(56,90),(48,90),(44,100),(40,112),(40,122),(28,122),(29,112),(34,100),(33,88),(37,78),(30,76),(28,66),(27,54),(28,44),(40,38),(40,28),(46,28)]]
def one():
    v4=f.named('epic3-archer-dragon2',3); v1=f.named('epic3-archer-dragon2',0); p=v4.load()
    fire=lambda c: c[3] and c[0]>200 and c[1]>105
    for y in range(56,70):          # the wing under the drawn flame
        for x in range(0,30):
            if fire(p[x,y]) or (c:=p[x,y])[3] and c[0]>150 and c[1]>120: p[x,y]=p[x,y-13]
    for y in range(53,72):          # its outer edge stays one smooth line
        e=2 if y<62 else 3
        for x in range(0,e): p[x,y]=(0,0,0,0)
        for x,c in zip(range(e,e+4),('1a0508','8c2a22','8c2a22','6a1a1a')): p[x,y]=hx(c)
    for y in range(54,72):
        for x in range(4,30):
            c=p[x,y]
            if c[3] and c[0]>140 and c[1]>50: p[x,y]=p[x,y-9]
    wing=cut(v4,[[(0,0),(31,0),(31,4),(26,12),(24,24),(22,40),(22,48),(27,52),(27,66),(30,76),(33,86),(33,98),(0,122)]])
    w=wing.load()
    for y in range(128):            # the horns are not the wing's
        for x in range(24,40):
            c=w[x,y]
            if y>9 and y<30 and c[3] and c[0]<=c[2]+14: w[x,y]=(0,0,0,0)
    o=Image.new('RGBA',(96,128),(0,0,0,0)); flip=wing.transpose(Image.FLIP_LEFT_RIGHT); o.alpha_composite(wing); q=Image.new('RGBA',(96,128),(0,0,0,0)); q.paste(flip,(-1,0)); o.alpha_composite(q)
    d=ImageDraw.Draw(o); d.polygon([(30,40),(66,40),(70,92),(62,100),(56,92),(48,98),(40,92),(31,96)],fill=hx('2c0a10'))      # the inner side of the wings behind the body
    body=cut(v4,BODY); b=body.load(); src=v4.copy().load()
    for y in range(72,90):          # the drawn arrow over the skirt goes
        for x in range(37,71):
            c=b[x,y]
            if c[3] and (fire(c) or (c[0]>150 and c[1]>120)): b[x,y]=src[x,y-6] if not fire(src[x,y-6]) and src[x,y-6][0]<150 else hx('241015')
    o.alpha_composite(body); p=o.load()
    for y in range(64,79):          # the middle plate of the skirt hangs lower, over the dark gap
        for x in range(50,61):
            c=src[x,y]
            if c[3] and c[0]<190 and p[x,y+11][0]<60: p[x,y+11]=c
    arm=cut(v1,[[(62,35),(70,34),(73,42),(75,56),(80,62),(80,74),(73,74),(70,66),(65,56)]]); a=arm.load()
    for y in range(128):
        for x in range(96):
            c=a[x,y]
            if c[3] and c[0]>c[2]+26: a[x,y]=(0,0,0,0)
    o.alpha_composite(arm.crop((0,2,96,128)),(0,0)); bow(o,75,9,121,None); p=o.load()
    for y in range(9,122):          # a thin string of ember light, brightest in the middle
        k=abs(y-65)/56; p[88,y]=hx('fff3b0' if k<.25 else 'ffd23c' if k<.6 else 'ff8a1e')
    for y in range(59,72):          # his hand closes round the grip
        for x in range(70,80):
            e=(x-74.5)**2/16+(y-65)**2/30
            if e<1: p[x,y]=hx('0c0a0e' if e>.62 else '4a4246' if y%3 else '1c181c')
    for k in range(61): t=k/60; x,y=42-19*t,50+58*t; p[round(x),round(y)]=hx('c8b090'); p[round(x)+1,round(y)]=hx('3a2620')
    for k in range(9):
        for z in (-2,-1,1,2):
            x,y=43-3*k/9+z,47+9*k/9
            if abs(z)<=1+k/5: p[round(x),round(y)]=hx('ff8a1e' if abs(z)==1 else 'd8401a')
    for y in range(65,78):
        for x in range(28,41):
            e=(x-34.5)**2/20+(y-71)**2/28
            if e<1: p[x,y]=hx('0c0a0e' if e>.62 else '4a4246' if y%3 else '1c181c')
    flame(p,(18,120),(27,97)); return o
if __name__=='__main__':
    im=one(); im.save('dragon-pattern2.png'); g=Image.new('RGBA',im.size,(26,33,20,255)); g.alpha_composite(im); g.convert('RGB').resize((96*9,128*9),0).save('view.png'); print(im.getbbox())
