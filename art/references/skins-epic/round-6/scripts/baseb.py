# baseb.py: the second glass hero with the joined sky: the lead lines of one version, the light of the other
import glob,sys
from PIL import Image,ImageDraw
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art3']
from finish3 import inside
O='/tmp/claude-0/s/948221237035/scratchpad/invwt/art/inputs/skins/'
A=Image.open(glob.glob('drafts/epic6-glass-sky-*-451296145-0.png')[0]).convert('RGBA'); B=Image.open(glob.glob('drafts/epic6-glass-sky-*-720678417-0.png')[0]).convert('RGBA')
m=Image.open(O+'epic-glass-b-sky-mask.png').load(); a,b=A.load(),B.load(); im=A.copy(); p=im.load(); lum=lambda c:.3*c[0]+.59*c[1]+.11*c[2]; n=0
for y in range(128):
    for x in range(96):
        if not m[x,y]: continue
        c=a[x,y]; warm=x<48
        lead=(warm and c[0]<185 and c[2]<40) or (not warm and lum(c)<26 and max(c[:3])<60)
        p[x,y]=c if lead else b[x,y]; n+=lead
if __name__=='__main__':
    im.save('base-b.png'); print('lead pixels',n)
