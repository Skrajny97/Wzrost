# maplook.py <picture> <map> <out> <zoom> <frame width> <frames, by commas>: the finished map beside the picture: a colour for every piece, darker along it
import sys,colorsys
from PIL import Image
P=Image.open(sys.argv[1]).convert('RGBA'); M=Image.open(sys.argv[2]).convert('RGBA'); z=int(sys.argv[4]); w=int(sys.argv[5]); T=[]
for k in map(int,sys.argv[6].split(',')):
    a=P.crop((k*w,0,k*w+w,P.height)); m=M.crop((k*w,0,k*w+w,P.height)); g=Image.new('RGBA',a.size,(74,80,76,255)); g.alpha_composite(a); b=g.copy(); q=m.load(); t=b.load(); f=b.point(lambda v:v//3).load(); t2=b.load()
    for y in range(a.height):
        for x in range(a.width):
            r,gr,bl,al=q[x,y]
            if not al: t2[x,y]=tuple(v//3 for v in t[x,y][:3])+(255,); continue
            if r==255: t2[x,y]=(255,0,255,255); continue
            if r==254: t2[x,y]=(0,230,255,255); continue
            h=(r*.137+gr*.381)%1; c=colorsys.hsv_to_rgb(h,.85,1-(bl%12)/18); t2[x,y]=tuple(int(v*255) for v in c)+(255,)
    T+=[g,b]
W=Image.new('RGB',(sum(t.width*z+6 for t in T),P.height*z)); x=0
for t in T: W.paste(t.convert('RGB').resize((t.width*z,t.height*z),0),(x,0)); x+=t.width*z+6
W.save(sys.argv[3]); print(W.size)
