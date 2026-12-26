# mapnums.py <map.png>…: which pieces a map holds, by part: number, pixels, how far along
import sys
from collections import defaultdict
from PIL import Image
N={}
for l in open('/tmp/claude-0/s/948221237035/scratchpad/ptakwt/art/references/skins-epic/effects/epic_layers.py'):
    if l.startswith('PART = '): exec(l.strip(),N)
names={v:k for k,v in N.get('PART',{}).items()}
for f in sys.argv[1:]:
    im=Image.open(f).convert('RGBA'); p=im.load(); D=defaultdict(list)
    for y in range(im.height):
        for x in range(im.width):
            if p[x,y][3]: D[p[x,y][:2]].append(p[x,y][2])
    print(f.split('/')[-1]); part=None
    for (a,b),L in sorted(D.items()):
        if a!=part: print('\n  ',names.get(a,{255:'skin',254:'line'}.get(a,a)),end=':'); part=a
        print(f' {b}({len(L)}px {min(L)}-{max(L)})',end='')
    print()
