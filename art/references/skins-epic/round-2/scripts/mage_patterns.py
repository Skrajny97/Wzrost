# two patterns of the sorcerer who stands calm: a, lightning in a cloak of storm cloud; b, a silver mask and a cloak of rain
import sys, math, random
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art2','/tmp/claude-0/s/948221237035/scratchpad/skins/art']
import numpy as np
from PIL import Image
import finish as f, pose, storm as s, clouds
hx=f.hx
def picture(sheet): return Image.fromarray(sheet.px.astype(np.uint8),'RGBA').copy()
def bolt(p,a,b,seed,wide=False,tones=(6,3),jag=.16):
    pts=s.trace(s.bolt_path(a,b,seed,jag,3.5))
    up=abs(b[1]-a[1])>=abs(b[0]-a[0])
    for x,y in pts:
        for d in (-1,2 if wide else 1):
            q=(x+d,y) if up else (x,y+d)
            if 0<=q[0]<96 and 0<=q[1]<128: p[q]=(*s.BOLT[tones[1]],255)
    for x,y in pts:
        if 0<=x<96 and 0<=y<128:
            p[x,y]=(*s.BOLT[tones[0]],255)
            if wide and up: p[min(95,x+1),y]=(*s.BOLT[6],255)
    return pts
def cloak():
    sh=s.Sheet(); L=[]
    side=[(34,46,7.5),(29,54,8),(25,64,8.5),(21,75,9),(18,87,9),(18,99,8.5),(31,68,9),(29,82,10),(28,96,10),(30,107,8),(37,103,9),(37,88,10)]
    for k,(x,y,r) in enumerate(side):
        L.append((x,y,r,40+k,.85,0,1.4 if k>8 else .4 if k<6 else 1)); L.append((97-x,y+1,r,70+k,.85,0,1.4 if k>8 else .4 if k<6 else 1))
    L+= [(48,108,9,95,.8,0,2),(44,96,9,96,.8,0,2),(54,97,9,97,.8,0,2)]
    L.sort(key=lambda b:-b[1]); clouds.paint(sh,L)
    s.light(sh,0,[(16,80,15,.8),(82,72,15,.9),(24,104,12,.6),(78,102,12,.6)],0)
    return picture(sh)
def one():
    man=f.named('epic-mage-man-a',3); o=cloak(); p=o.load()
    for a,b,seed in (((25,54),(14,96),5),((18,74),(27,92),8),((73,54),(82,98),11),((80,76),(71,96),14)): bolt(p,a,b,seed,tones=(5,2))
    m=man.load()
    for y in range(128):       # his own small clouds go, the great cloak is there instead
        for x in range(96):
            c=m[x,y]
            if c[3] and c[2]>=c[0]+8 and ((x<28 and 56<y<90) or (x>73 and 47<y<82 and not (x<76 and y<66))): m[x,y]=(0,0,0,0)
    o.alpha_composite(man); p=o.load()
    for a,b,seed in (((43,21),(39,9),2),((47,21),(45,5),4),((51,21),(52,1),7),((55,20),(58,5),9),((58,19),(64,10),12)): bolt(p,a,b,seed,wide=b[1]<4,tones=(6,3),jag=.1)
    for x,y,c in ((49,25,'3a2a20'),(50,26,'ffffff'),(51,26,'fff3b0'),(54,26,'ffffff'),(55,26,'fff3b0'),(50,27,'ffe48e'),(49,28,'ffe48e'),(49,29,'f0c050'),(48,30,'ffe48e'),(47,31,'f0c050'),(47,34,'ffe48e'),(48,35,'f0c050'),(54,27,'ffe48e'),(55,28,'f0c050'),(54,29,'ffe48e'),(50,24,'ffe48e'),(49,23,'ffffff')): p[x,y]=hx(c)
    bolt(p,(77,43),(82,18),31,wide=True); bolt(p,(79,33),(88,25),33,tones=(5,2)); bolt(p,(80,28),(73,20),35,tones=(5,2))
    return o
def rain():
    o=Image.new('RGBA',(96,128),(0,0,0,0)); p=o.load(); r=random.Random(12)
    line=[r.choice([(45,52,77),(45,52,77),(66,73,107),(98,103,143),(136,139,178),(167,176,195),(223,229,240)]) for _ in range(400)]
    for y in range(44,118):
        k=(y-44)/74; a,b=36-31*k**.8,61+31*k**.8
        for x in range(math.floor(a),math.ceil(b)+1):
            u=(x-a)/(b-a); c=line[int(u*92)*3+ (y//23)%2]
            if x in (math.floor(a),math.ceil(b)): c=(16,20,49)
            if y>111 and r.random()<.55: c=r.choice([(223,229,240),(255,255,255),(167,176,195)])
            if 0<=x<96 and (y<116 or r.random()<.5): p[x,y]=(*c,255)
    return o
def two():
    man=f.named('epic-mage-man-a',1); o=rain(); o.alpha_composite(man); p=o.load(); pose.mask_right(p,45,19)
    silver={'ffe9a0':'dfe5f0','fff6cf':'ffffff','e8c060':'a7b0c3','b98a3a':'6d739a','8a6526':'444c74','6b4a1c':'2b2946','3a2410':'10142f','5a3a14':'222046','ffc928':'8fe8ff','fffbe0':'ffffff','8a4a10':'3f8fd8'}
    for y in range(17,31):
        for x in range(42,58):
            c='%02x%02x%02x'%p[x,y][:3]
            if c in silver: p[x,y]=hx(silver[c])
    return o
if __name__=='__main__':
    W=Image.new('RGB',(96*14+8,128*7),(90,90,90)); W.paste(pose.save(one(),'epic-man-mage-bolt'),(0,0)); W.paste(pose.save(two(),'epic-man-mage-rain'),(680,0)); W.save('/tmp/claude-0/s/948221237035/scratchpad/skins/art2/view-pattern.png')
