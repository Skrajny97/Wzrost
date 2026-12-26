# film13.py: her walk as a film in the same form as his (film12.py), the poster, the game's sheet and the eight frames enlarged
from film12 import film,f
from PIL import Image
O='/tmp/claude-0/s/948221237035/scratchpad/skins/gniew-ona/'
walk=[Image.open(f'w-W-{k}.png').convert('RGBA') for k in range(1,9)]
S=Image.new('RGBA',(1024,128),(0,0,0,0))
for k,q in enumerate(walk): S.paste(q,(128*k,0))
S.save(O+'ona-chod-gra.png',optimize=True); print('half-clear',sum(S.getchannel('A').histogram()[1:255]),S.size)
from row import row
print(row([f'w-W-{k}.png' for k in range(1,9)],(0,2,96,126),O+'ona-klatki-x6.png',4,6))
next(film(walk,60)).save(O+'gniew-niebios-ona-plakat.png',optimize=True); f.write(O+'gniew-niebios-ona-chod.mp4',film(walk,60),60)
