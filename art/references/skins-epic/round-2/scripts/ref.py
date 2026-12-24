# ref.py <draft part> <name> [left top]: a draft on a wider sheet (138 × 184) as a pattern, so the next drawing comes out smaller and whole
import sys,glob
from PIL import Image
S='/tmp/claude-0/s/948221237035/scratchpad/'
src=sys.argv[1] if sys.argv[1].endswith('.png') else glob.glob(f'{S}invasions/art/drafts/*{sys.argv[1]}.png')[0]
i=Image.open(src).convert('RGBA'); o=Image.new('RGBA',(138,184),(0,0,0,0)); o.paste(i,(21,30),i)
o.save(f'{S}invwt/art/references/skins/{sys.argv[2]}.png'); print(src.split('/')[-1],'->',sys.argv[2])
