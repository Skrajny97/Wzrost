# film10w.py <birdw|glassw> …: the women's films, made with film10.py: the walk, then one of her two riders; the first poster shows the walk, the second the ride
import sys
from PIL import Image
import film10 as f
WOMEN={'birdw':'ptak-z-wyraju-kobieta','glassw':'zywy-witraz-kobieta'}
for arg in sys.argv[1:]:                        # birdw, or birdw:2 for the second film alone
    who,only=(arg.split(':')+[''])[:2]
    walk=[Image.open(f'g-{who}-{k}.png').convert('RGBA') for k in range(1,9)]
    for n in ((int(only),) if only else (1,2)):
        rider=Image.open(f'../walk/rider-{who}{n}.png').convert('RGBA'); out=f'{f.S}skins/ruch/{WOMEN[who]}-chod-i-jazda-{n}'; f.write(out+'.mp4',f.film(walk,rider))
        next(f.film(walk,None) if n==1 else f.film(walk,rider,seconds=(0,1))).save(out+'.png',optimize=True)
