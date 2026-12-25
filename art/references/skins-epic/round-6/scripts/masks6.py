# masks6.py: what PixelLab draws anew on the two glass heroes: both heads and the two skies of the cloak
import glob
from PIL import Image,ImageDraw
import sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art3']
from finish3 import inside
O='/tmp/claude-0/s/948221237035/scratchpad/invwt/art/inputs/skins/'
def mask(src,name,polys,test=lambda x,y,c:True,grow=0):
    im=Image.open(src).convert('RGBA'); p=im.load(); M={(x,y) for y in range(128) for x in range(96) if any(inside(q,x+.5,y+.5) for q in polys) and test(x,y,p[x,y])}
    for _ in range(grow): M|={(x+a,y+b) for x,y in M for a,b in ((1,0),(-1,0),(0,1),(0,-1)) if any(inside(q,x+a+.5,y+b+.5) for q in polys)}
    m=Image.new('L',(96,128),0); q=m.load()
    for v in M: q[v]=255
    m.save(O+name+'-mask.png'); print(name,m.getbbox(),len(M)); return im
A=glob.glob('drafts/epic6-window-a-*-1853215798-0.png')[0]; B=glob.glob('drafts/epic6-glass-f-*-1.png')[0]
if __name__=='__main__':
    mask(A,'epic-glass-a2-head',[[(47,11),(56.6,11),(59.6,14),(59.6,24),(57.8,27),(56.6,31),(53,33),(49,32.6),(46.6,29),(45,24),(45,14)]]).save(O+'epic-glass-a2.png')
    mask(B,'epic-glass-b-head',[[(46,10),(56,10),(58,13),(58,27),(55,30),(50.6,32),(46,31),(45,26),(43,22),(43,14)]]).save(O+'epic-glass-b.png')
    warm=lambda c:c[3] and c[0]>c[2]+60 and c[0]>90; cool=lambda c:c[3] and (c[2]>c[0]+30 or max(c[:3])-min(c[:3])<40 and min(c[:3])>90)
    L=[(13,36),(20,42),(27,46),(39,42.6),(39.4,58),(36.6,73),(28,78),(20,70.6),(14.6,75),(13,60)]; R=[(60.4,43),(70,45.6),(80,42),(82.6,46),(82.6,68),(77,71),(66,71.6),(61.6,66),(58.6,54)]
    im=Image.open(B).convert('RGBA'); p=im.load(); test=lambda x,y,c:(x<42 and warm(c)) or (x>56 and cool(c) and not (y>69 and c[1]>150))
    mask(B,'epic-glass-b-sky',[L,R],test,1)
    W=Image.new('RGB',(3*(96*6+6),128*6),(90,90,90))
    for k,(s,n) in enumerate(((A,'epic-glass-a2-head'),(B,'epic-glass-b-head'),(B,'epic-glass-b-sky'))):
        a=Image.open(s).convert('RGBA'); g=Image.new('RGBA',a.size,(26,33,20,255)); g.alpha_composite(a); r=Image.new('RGBA',a.size,(255,0,255,255)); r.putalpha(Image.open(O+n+'-mask.png').point(lambda v:150 if v else 0)); g.alpha_composite(r); W.paste(g.convert('RGB').resize((576,768),0),(k*582,0))
    W.save('view.png')
