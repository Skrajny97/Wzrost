# sheets9.py <look> …: the contact sheet of nine tones with both riders
import os,sys
import sheet9 as s
from PIL import Image
O='/tmp/claude-0/s/948221237035/scratchpad/skins/odcienie/'
s.HEAD.update({'skin-bird-of-vyraj-male':(24,4,88,52),'skin-living-glass-male':(26,4,82,52),'skin-bird-of-vyraj-female':(24,4,88,52),'skin-living-glass-female':(26,2,82,50)})
for n in sys.argv[1:]:
    s.sheet(n,O+f'arkusz-{n}.png'); A=Image.open(O+f'arkusz-{n}.png'); z=4; b=(20,10,66,64); cw=A.width//9
    rows=[r for r in ('','-2') if os.path.exists(f'src/client/art/riders/{n}{r}.png')]; keep=A.height-((50-18)*z+8); B=Image.new('RGB',(A.width,keep+len(rows)*((b[3]-b[1])*z+8)),(90,90,90)); B.paste(A.crop((0,0,A.width,keep)),(0,0))
    for j,r in enumerate(rows):
        for k,t in enumerate(s.T):
            c=Image.open(f'src/client/art/riders/{n}{r}{t}.png').convert('RGBA').crop(b); g=Image.new('RGBA',((cw-8)//z,b[3]-b[1]),(26,33,20,255)); g.alpha_composite(c,((g.width-c.width)//2,0)); B.paste(g.convert('RGB').resize((g.width*z,g.height*z),0),(k*cw+4,keep+j*((b[3]-b[1])*z+8)+4))
    B.save(O+f'arkusz-{n}.png',optimize=True); print(n,B.size)
