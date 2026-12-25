# sheet9.py: one contact sheet per skin: the drawing and its eight tones at x4, the portrait's head, one frame of the walk, the rider's head
import sys
from PIL import Image
T=['','-pale','-light','-tan','-brown','-dark','-golden','-yellow','-grey']; z=4
HEAD={'skin-mountain-spirit-male':(38,8,86,56),'skin-wrath-of-heavens-male':(24,10,72,58),'skin-mountain-spirit-female':(28,6,76,54),'skin-wrath-of-heavens-female':(31,8,79,56)}
def sheet(n,out,walk=True,ground=(26,33,20)):
    rows=[('portraits',HEAD[n])]+([('walkers',(128*1+12,8,128*1+92,126)),('riders',(30,18,62,50))] if walk else []); cw=max(b[2]-b[0] for _,b in rows)*z+8
    W=Image.new('RGB',(9*cw,sum((b[3]-b[1])*z+8 for _,b in rows)),(90,90,90)); Y=0
    for d,b in rows:
        for k,t in enumerate(T):
            c=Image.open(f'src/client/art/{d}/{n}{t}.png').convert('RGBA').crop(b); g=Image.new('RGBA',((cw-8)//z,b[3]-b[1]),(*ground,255)); g.alpha_composite(c,((g.width-c.width)//2,0)); W.paste(g.convert('RGB').resize((g.width*z,g.height*z),0),(k*cw+4,Y+4))
        Y+=(b[3]-b[1])*z+8
    W.save(out,optimize=True); print(out.split('/')[-1],W.size)
if __name__=='__main__':
    O='/tmp/claude-0/s/948221237035/scratchpad/skins/odcienie/'
    for n in ('skin-mountain-spirit-male','skin-wrath-of-heavens-male'): sheet(n,O+'arkusz-'+n+'.png')
    for n in ('skin-mountain-spirit-female','skin-wrath-of-heavens-female'): sheet(n,O+'arkusz-'+n+'.png',False)
