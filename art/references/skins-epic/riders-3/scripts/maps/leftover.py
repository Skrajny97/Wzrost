# leftover.py <name> <walk|ride>: pixels of the colour of skin that the grey tone leaves as they are, by colour, with where they are
import sys
from collections import Counter,defaultdict
from PIL import Image
name,kind=sys.argv[1:3]; R='/tmp/claude-0/s/948221237035/scratchpad/ptakwt/src/client/art/'+dict(walk='walkers/',ride='riders/')[kind]
a=Image.open(R+name+'.png').convert('RGBA'); g=Image.open(R+name+'-grey.png').convert('RGBA'); p,q=a.load(),g.load(); C=Counter(); at=defaultdict(list); skin=Counter()
for y in range(a.height):
    for x in range(a.width):
        c=p[x,y]
        if not c[3]: continue
        if p[x,y]!=q[x,y]: skin[c[:3]]+=1
        elif c[0]>c[2]+14 and c[0]>c[1]+8 and c[1]>=c[0]*.5 and c[2]>=c[1]*.55 and .3*c[0]+.59*c[1]+.11*c[2]>58: C[c[:3]]+=1; at[c[:3]].append((x//128 if a.width>200 else 0,x%128 if a.width>200 else x,y))
print(name,kind,'left as they are:',sum(C.values()),'painted:',sum(skin.values()))
for c,n in C.most_common(24): print('  %02x%02x%02x'%c,n,at[c][:9])
