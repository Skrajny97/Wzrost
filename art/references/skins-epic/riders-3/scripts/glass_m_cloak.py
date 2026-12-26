# glass_m_cloak.py: the pattern and the mask for the glass king's cloak at the rider's size
from headlib import *
import blades96 as BL
z,M=BL.lay('z-gm.png',out='epic-gm2-cloak.png'); p=z.load()
free=grow(M,1); M=M|{v for v in free if 0<=v[0]<96 and 0<=v[1]<104 and not p[v][3] and v[1]>=52}
store(z,M,'epic-gm2-cloak','mk.png'); print(len(M),grid(['epic-gm2-cloak.png','mk.png'],(0,40,46,96),16,'v3.png',2))
