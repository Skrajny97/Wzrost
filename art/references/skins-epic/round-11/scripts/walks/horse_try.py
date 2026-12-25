# horse_try.py <out> <rider …>: riders on the game's horse in four of its pictures
import json,sys
from PIL import Image
import film10 as f
M=f.G['mounts']['horse']; sh=Image.open(f.S+'skins/walk/horse.png').convert('RGBA'); w,h=M['width'],M['height']; z=4; R=sys.argv[2:]; W=Image.new('RGB',(4*(170*z//1+6),len(R)*(150*z+6)),(90,90,90))
for j,r in enumerate(R):
    rider=Image.open(r).convert('RGBA')
    for i,k in enumerate((0,6,12,18)):
        sx,sy=M['seats'][k]; L=Image.new('RGBA',(250,270),(66,74,52,255)); L.alpha_composite(sh.crop((k*w,0,k*w+w,h)),(40,60)); L.alpha_composite(rider,(40+sx-42,60+sy-67)); W.paste(L.convert('RGB').crop((30,30,200,180)).resize((170*z,150*z),0),(i*(170*z+6),j*(150*z+6)))
W.save(sys.argv[1]); print(W.size)
