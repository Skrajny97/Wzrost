# the pattern of the Fallen Angel: the best drawing with wings down to the ground, every feather's edge glowing like coal
import sys, math
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art2']
from PIL import Image, ImageDraw
import finish as f
hx=f.hx
COAL=['3a1410','6a1e12','a8341a','e0601e','ff9a34','ffd266']
def one(k=2):
    im=f.named('epic3-cleric-angel',k); m=Image.new('L',im.size,0); d=ImageDraw.Draw(m)
    # what is not wing: the body with its cloak, the mace, the arm that holds it, the halo and the head
    for poly in ([(38,4),(64,4),(66,28),(72,34),(72,52),(73,60),(72,74),(74,90),(82,104),(82,118),(30,118),(31,96),(35,76),(38,60),(38,30)],[(9,8),(28,8),(28,28),(24,36),(25,46),(38,46),(38,58),(25,58),(26,78),(33,118),(26,118),(21,60),(18,54),(18,46),(20,38)]): d.polygon(poly,fill=255)
    body=Image.new('RGBA',im.size,(0,0,0,0)); body.paste(im,(0,0),m)
    wing=im.copy(); wing.paste((0,0,0,0),(0,0,96,128),m); w=wing.load()
    out=Image.new('RGBA',im.size,(0,0,0,0)); o=out.load()
    # behind the body the wings go on: fill the hole they had with their own dark
    for y in range(128):
        for x in range(96):
            yy=y if y<54 else 54+(y-54)*50/66
            if yy>105: continue
            xx=x if y<54 else 48+(x-48)*(1-(y-54)*.0016)
            c=w[min(95,round(xx)),min(127,round(yy))]
            if c[3]: o[x,y]=c
    for y in range(20,121):         # the coal: along the feathers' dark seams and their tips, hotter lower down
        for x in range(1,95):
            c=o[x,y]
            if not c[3]: continue
            warm=c[0]>c[2]+22; seam=sum(c[:3])<60 and o[x-1,y][3] and o[x+1,y][3] and sum(o[x-1,y][:3])>105
            rim=sum(c[:3])<60 and not (o[x-1,y][3] and o[x+1,y][3] and o[x,y+1][3])
            h=(y-30)/90
            if warm: o[x,y]=hx(COAL[min(5,max(2,round(2.2+h*3+(c[0]-120)/90)))])
            elif seam and h>.12: o[x,y]=hx(COAL[min(4,max(0,round(h*4.2-.4+((x*7+y*3)%5)*.18)))])
            elif rim and h>.55: o[x,y]=hx(COAL[min(4,round(h*4))])
    out.alpha_composite(body); return out
if __name__=='__main__':
    im=one(); im.save('angel-pattern.png'); g=Image.new('RGBA',im.size,(26,33,20,255)); g.alpha_composite(im); g.convert('RGB').resize((96*9,128*9),0).save('view-angel-pattern.png'); print(im.getbbox())
