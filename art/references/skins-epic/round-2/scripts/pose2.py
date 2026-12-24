# the second stance: the accepted flying cloak behind a man who stands calm, turned to the right, his bow upright at his side
import sys; sys.path.insert(0,'/tmp/claude-0/s/948221237035/scratchpad/skins/art2')
from PIL import Image
import finish as f, pose
hx=f.hx
b=Image.open('/tmp/claude-0/s/948221237035/scratchpad/skins/art2/accepted-archer.png').convert('RGBA'); p=b.load()
for y in range(128):
    for x in range(96):
        c=p[x,y]
        if not c[3]: continue
        if y<51 and not (y>44 and x<36 and c[1]>=c[0]): p[x,y]=(0,0,0,0)
        elif x>=69 and y<92 and (c[0]>c[2]+12 or sum(c[:3])>560): p[x,y]=hx('1f6260') if x<88 and y>58 and any(0<=x+d<96 and p[x+d,y][3] and p[x+d,y][1]>p[x+d,y][0]+10 for d in (-2,2)) else (0,0,0,0)
for y in range(51,92):            # his old belt, the string and crumbs of the drawn bow
    for x in range(96):
        c=p[x,y]
        if not c[3]: continue
        if 41<=x<=62 and 66<=y<=75 and (c[0]>c[2]+6 or sum(c[:3])<60): p[x,y]=hx('1f6260')
        if x>=60 and y<74 and (sum(c[:3])<70 or c[0]>c[2]+4): p[x,y]=(0,0,0,0)
        if x>=88: p[x,y]=(0,0,0,0)
one=f.lucznik_cloak(); q=one.load(); pose.mask_left(q,45,18); body=one.copy(); pose.arrow(q,(70,50),(63,102)); one.alpha_composite(body.crop((61,65,72,76)),(61,65))
up=Image.new('RGBA',(96,128),(0,0,0,0)); u=up.load()
for y in range(0,106):
    for x in range(96):
        c=q[x,y]
        if not c[3]: continue
        warm=c[0]>c[2]+10; lightray=min(c[:3])>150 and c[1]>=c[0] or c[1]>c[0]+90
        body_=(35<=x<=70 and 29<=y<=66) or (y<35 and x>=38) or (62<=x<=71 and y<=76)
        bow=x<=41 and y<=92 and (warm or sum(c[:3])<70 and any(0<=x+d<96 and q[x+d,y][3] and q[x+d,y][0]>q[x+d,y][2]+10 for d in (-1,1)))
        if body_ or bow or (60<=x<=74 and y>=48 and lightray): u[x,y]=c
up=up.transpose(Image.FLIP_LEFT_RIGHT); o=b.copy(); o.alpha_composite(up,(4,0)) if False else o.alpha_composite(f.shifted(up,3))
W=Image.new('RGB',(96*14+8,128*7),(90,90,90)); g=Image.new('RGBA',o.size,(26,33,20,255)); g.alpha_composite(one); W.paste(g.convert('RGB').resize((672,896),0),(0,0)); W.paste(pose.save(o,'epic-man-archer-stand-2'),(680,0)); W.save('/tmp/claude-0/s/948221237035/scratchpad/skins/art2/view-pattern.png')
