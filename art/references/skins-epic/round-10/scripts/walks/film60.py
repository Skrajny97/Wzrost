# film60.py <who> …: the same films at 60 pictures a second, as a phone shows the game itself
import sys
from PIL import Image
import film10 as f
for who in sys.argv[1:]:
    name,r=f.MEN[who]; walk=[Image.open(f'g-{who}-{k}.png').convert('RGBA') for k in range(1,9)]; f.write(f'{f.S}skins/ruch/{name}-chod-i-jazda-60.mp4',f.film(walk,Image.open(r).convert('RGBA'),60),60)
