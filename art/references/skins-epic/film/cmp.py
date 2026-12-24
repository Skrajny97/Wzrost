# cmp.py <scale> <draft…>: drafts side by side on the portrait's own forest, and small as in the game
import sys
from PIL import Image
D='/tmp/claude-0/s/948221237035/scratchpad/invasions/art/drafts/'; z=int(sys.argv[1]); fs=sys.argv[2:]
import glob
ims=[Image.open(glob.glob(f'{D}*{f}.png')[0]).convert('RGBA') for f in fs]
o=Image.new('RGB',(len(ims)*(96*z+8),128*z+140),(26,33,20)); 
for k,i in enumerate(ims):
    b=i.resize((i.width*z,i.height*z),0); o.paste(b,(k*(96*z+8),0),b); o.paste(i,(k*(96*z+8)+20,128*z+6),i)
    a=i.getbbox(); print(fs[k],'box',a,'colours',len(set(p for p in i.getdata() if p[3])),'half-clear',sum(1 for p in i.getdata() if 0<p[3]<255))
o.save('/tmp/claude-0/s/948221237035/scratchpad/invasions/art/view.png'); print(o.size)
